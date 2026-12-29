// Supabase Edge Function: pushmeldingen.
//   { action: 'sleutel' }    → { key } publieke VAPID-sleutel voor de app (null = meldingen staan nog niet aan)
//   { action: 'instellen' }  → zet het adres van deze functie in de database (voor pg_cron); bij elke uitrol
//   { action: 'test' }       → proefmelding naar je eigen toestellen (ingelogd)
//   { action: 'wachtrij' }   → gebundelde gebeurtenissen versturen (pg_cron, elke minuut, met x-recepkes-geheim)
//   { action: 'dagelijks' }  → herinneringen en "vandaag op het menu" (pg_cron, dagelijks)
// Zie de migratie 20261216100000_pushmeldingen.sql en supabase/meldingen-instellen.sh (VAPID-sleutels).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { kiesTaal, melding, type Lang } from '../_shared/taal.ts';
import { maakMelding, type Item, type Melding, type Soort } from '../_shared/meldingteksten.ts';
import { teMelden } from '../_shared/nieuws.ts';
import { seintjeVanaf, uitgavenSeintjes } from '../_shared/uitgaven.ts';
import { verstuur, type Vapid } from '../_shared/webpush.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Doel = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; lang: string };

function vapid(): Vapid | null {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  return publicKey && privateKey ? { publicKey, privateKey, subject: 'mailto:noreply@recepkes.nl' } : null;
}

const vandaag = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());

// deno-lint-ignore no-explicit-any
type Db = any;

/** Stuurt per toestel de melding in de taal van dat toestel; afgemelde toestellen gaan uit de database. */
async function stuur(admin: Db, v: Vapid, doelen: Doel[], maak: (lang: Lang) => Melding, soort: Soort): Promise<number> {
  const weg: string[] = [];
  let gelukt = 0;
  await Promise.all(
    doelen.map(async (d) => {
      try {
        const status = await verstuur(d, maak(kiesTaal(d.lang)), v, { topic: soort, urgency: soort === 'herinnering' ? 'low' : 'normal' });
        if (status === 404 || status === 410) weg.push(d.id);
        else if (status < 300) gelukt++;
        else console.warn(`pushdienst gaf ${status} (${new URL(d.endpoint).host})`);
      } catch (e) {
        console.warn('versturen mislukt', e instanceof Error ? e.message : e);
      }
    }),
  );
  if (weg.length) await admin.rpc('push_forget', { p_ids: weg });
  return gelukt;
}

async function wachtrij(admin: Db, v: Vapid) {
  const { data: groepen, error } = await admin.rpc('push_claim');
  if (error) throw error;
  let n = 0;
  for (const g of (groepen ?? []) as { household_id: string; actor: string | null; kind: Soort; actor_name: string | null; household_name: string | null; items: Item[] }[]) {
    const { data: doelen } = await admin.rpc('push_targets', { p_household: g.household_id, p_actor: g.actor, p_kind: g.kind });
    if (!doelen?.length) continue;
    const dag = vandaag();
    n += await stuur(admin, v, doelen, (lang) => maakMelding(g.kind, lang, { naam: g.actor_name, huishouden: g.household_name, items: g.items, vandaag: dag }), g.kind);
  }
  return n;
}

async function dagelijks(admin: Db, v: Vapid) {
  let n = 0;
  const { data: menu } = await admin.rpc('push_today');
  for (const m of (menu ?? []) as { household_id: string; titles: string[] }[]) {
    const { data: doelen } = await admin.rpc('push_targets', { p_household: m.household_id, p_actor: null, p_kind: 'vandaag' });
    if (doelen?.length) n += await stuur(admin, v, doelen, (lang) => maakMelding('vandaag', lang, { titels: m.titles }), 'vandaag');
  }
  const { data: herinneringen } = await admin.rpc('push_claim_reminders');
  for (const h of (herinneringen ?? []) as { user_id: string; household_id: string; suggestion: string | null; focus: string | null }[]) {
    const { data: doelen } = await admin.rpc('push_targets', { p_household: h.household_id, p_actor: null, p_kind: 'herinnering' });
    const eigen = ((doelen ?? []) as Doel[]).filter((d) => d.user_id === h.user_id);
    if (eigen.length) n += await stuur(admin, v, eigen, (lang) => maakMelding('herinnering', lang, { suggestie: h.suggestion, focus: h.focus }), 'herinnering');
  }
  // Zondag en de laatste dag van de maand: wat er volgens de gescande bonnen is uitgegeven
  const dag = vandaag();
  const { data: bonnen } = await admin.from('receipts').select('household_id,datum,totaal').gte('datum', seintjeVanaf(dag)).lte('datum', dag).limit(10000);
  for (const u of uitgavenSeintjes(bonnen ?? [], dag)) {
    const { data: doelen } = await admin.rpc('push_targets', { p_household: u.household_id, p_actor: null, p_kind: 'uitgaven' });
    if (doelen?.length) n += await stuur(admin, v, doelen, (lang) => maakMelding('uitgaven', lang, { week: u.week, maand: u.maand }), 'uitgaven');
  }
  return n + (await nieuws(admin, v));
}

/** Aankondiging van een nieuwe functie: aan iedereen met meldingen, per aankondiging één keer. */
async function nieuws(admin: Db, v: Vapid): Promise<number> {
  let n = 0;
  for (const item of teMelden(vandaag())) {
    // Eerst vastleggen: bij een dubbele aanroep of storing liever niet dan twee keer
    const { error } = await admin.from('news_sent').insert({ id: item.id });
    if (error) continue;
    const { data: subs } = await admin.from('push_subscriptions').select('user_id').limit(10000);
    const { data: leden } = await admin.from('household_members').select('household_id')
      .in('user_id', [...new Set((subs ?? []).map((s: { user_id: string }) => s.user_id))]);
    for (const household of new Set((leden ?? []).map((l: { household_id: string }) => l.household_id))) {
      const { data: doelen } = await admin.rpc('push_targets', { p_household: household, p_actor: null, p_kind: 'nieuw' });
      if (doelen?.length) n += await stuur(admin, v, doelen, (lang) => maakMelding('nieuw', lang, { tekst: item.melding[lang] }), 'nieuw');
    }
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Ongeldige aanvraag' }, 405);
  const body = await req.json().catch(() => ({}));
  const lang = kiesTaal(body?.lang);
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const v = vapid();

  switch (body?.action) {
    case 'sleutel':
    case 'instellen':
    {
      const { error } = await admin.rpc('push_set_url', { p_url: `${url}/functions/v1/meldingen` });
      if (error && body.action === 'instellen') return json({ error: error.message, enabled: false }, 500);
      return json({ key: v?.publicKey ?? null, enabled: !!v });
    }

    case 'test': {
      const authHeader = req.headers.get('Authorization') ?? '';
      const userDb = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
      const { data: { user } } = await userDb.auth.getUser();
      if (!user) return json({ error: melding('Niet ingelogd', lang) }, 401);
      if (!v) return json({ error: melding('Meldingen zijn nog niet ingesteld.', lang) }, 503);
      const { data: doelen } = await admin.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth,lang').eq('user_id', user.id);
      const n = await stuur(admin, v, doelen ?? [], (l) => maakMelding('test', l, {}), 'test');
      return json({ sent: n });
    }

    case 'wachtrij':
    case 'dagelijks': {
      const { data: geheim } = await admin.rpc('push_secret');
      if (!geheim || req.headers.get('x-recepkes-geheim') !== geheim) return json({ error: 'Ongeldige aanvraag' }, 403);
      if (!v) {
        // Nog geen sleutels: de wachtrij leeg maken, anders blijft pg_cron elke minuut bellen
        if (body.action === 'wachtrij') await admin.rpc('push_claim');
        return json({ sent: 0, enabled: false });
      }
      try {
        const sent = body.action === 'wachtrij' ? await wachtrij(admin, v) : await dagelijks(admin, v);
        return json({ sent });
      } catch (e) {
        console.error(e);
        return json({ error: 'Versturen mislukt' }, 500);
      }
    }
  }
  return json({ error: 'Ongeldige aanvraag' }, 400);
});
