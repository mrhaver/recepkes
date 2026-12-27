// Supabase Edge Function: aanbiedingen (bron: PrijsProfeet, gratis laag) voor wat op de lijst staat en
// wat het huishouden vaak koopt. Alleen productnamen gaan naar buiten. Antwoorden worden 12 uur bewaard
// in aanbieding_cache (de voorwaarden staan hooguit 24 uur toe). Bronvermelding in de app is verplicht.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { taalVan, vertaalAntwoord } from '../_shared/taal.ts';
import { kiesAanbiedingen } from '../_shared/aanbiedingen.ts';
import { raadCategorie } from '../_shared/categorie.ts';
import { laadCatalogus } from '../_shared/catalogus.ts';

const API = 'https://www.prijsprofeet.nl/api/v1/search';
const MAX_TERMEN = 30;
const VERS_MS = 12 * 3600e3;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Term = { naam: string; afdeling: string | null; opLijst: boolean; vaak: number };

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Alleen POST' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const authHeader = req.headers.get('Authorization') ?? '';
  const userDb = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await userDb.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));
  if (!user) return json({ error: 'Niet ingelogd' }, 401);
  const { data: member } = await userDb.from('household_members').select('household_id').eq('user_id', user.id).maybeSingle();
  if (!member) return json({ error: 'Je hoort nog niet bij een huishouden' }, 403);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const sinds = new Date(Date.now() - 180 * 864e5).toISOString();
  const [{ data: lijst }, { data: historie }, { data: ingredienten }, catalogus] = await Promise.all([
    userDb.from('shopping_items').select('name,category').eq('checked', false),
    userDb.from('household_stats').select('naam').eq('household_id', member.household_id)
      .in('soort', ['boodschap_toegevoegd', 'boodschap_gekocht']).gte('created_at', sinds)
      .order('created_at', { ascending: false }).limit(1000),
    userDb.from('ingredients').select('name,category'),
    laadCatalogus(admin),
  ]);
  const afdeling = new Map((ingredienten ?? []).map((i: { name: string; category: string }) => [i.name.toLowerCase(), i.category]));
  const termen = new Map<string, Term>();
  const zet = (naam: string, categorie: string | null) => {
    const sleutel = naam.trim().toLowerCase().slice(0, 60);
    if (sleutel.length < 2) return null;
    let t = termen.get(sleutel);
    if (!t) {
      const c = categorie && categorie !== 'Overig' ? categorie : afdeling.get(sleutel) ?? raadCategorie(sleutel, catalogus.categories);
      termen.set(sleutel, (t = { naam: sleutel, afdeling: c ?? null, opLijst: false, vaak: 0 }));
    }
    return t;
  };
  for (const i of (lijst ?? []) as { name: string; category: string }[]) {
    const t = zet(i.name, i.category);
    if (t) t.opLijst = true;
  }
  for (const h of (historie ?? []) as { naam: string | null }[]) {
    const t = h.naam ? zet(h.naam, null) : null;
    if (t) t.vaak++;
  }
  // Eerst wat nu op de lijst staat, dan wat minstens 3 keer voorkwam (toegevoegd en gekocht tellen allebei)
  const kies = [...termen.values()].filter((t) => t.opLijst || t.vaak >= 3)
    .sort((a, b) => Number(b.opLijst) - Number(a.opLijst) || b.vaak - a.vaak).slice(0, MAX_TERMEN);

  const vandaag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  const grens = new Date(Date.now() - VERS_MS).toISOString();
  const { data: bewaard } = await admin.from('aanbieding_cache').select('term,antwoord').in('term', kies.map((t) => t.naam)).gte('opgehaald', grens);
  const cache = new Map((bewaard ?? []).map((r: { term: string; antwoord: unknown }) => [r.term, r.antwoord]));

  let mislukt = false;
  const missend = kies.filter((t) => !cache.has(t.naam));
  for (let i = 0; i < missend.length && !mislukt; i += 4) {
    await Promise.all(missend.slice(i, i + 4).map(async (t) => {
      try {
        const res = await fetch(`${API}?${new URLSearchParams({ q: t.naam, promotion_status: 'active', page_size: '60' })}`, {
          headers: { 'User-Agent': 'Recepkes/1.0' },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`PrijsProfeet ${res.status}`);
        const antwoord = await res.json();
        cache.set(t.naam, antwoord);
        await admin.from('aanbieding_cache').upsert({ term: t.naam, antwoord, opgehaald: new Date().toISOString() });
      } catch (e) {
        console.error(e);
        mislukt = true;
      }
    }));
  }
  // Niets langer dan 24 uur bewaren
  await admin.from('aanbieding_cache').delete().lt('opgehaald', new Date(Date.now() - 24 * 3600e3).toISOString());

  const items = kies
    .map((t) => ({ term: t.naam, opLijst: t.opLijst, aanbiedingen: kiesAanbiedingen(cache.get(t.naam), t.naam, t.afdeling, vandaag) }))
    .filter((i) => i.aanbiedingen.length);
  if (!items.length && mislukt) return json({ error: 'De aanbiedingen zijn nu niet te laden.' }, 502);
  return json({ items });
}

Deno.serve(async (req) => {
  const lang = await taalVan(req);
  return vertaalAntwoord(await handle(req), lang);
});
