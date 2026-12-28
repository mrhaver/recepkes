// Ophalen bij PrijsProfeet (gratis laag, geen key), gebruikt door "aanbiedingen" en "chef-chat".
// Alleen productnamen gaan naar buiten. Antwoorden 12 uur bewaard in aanbieding_cache (hooguit 24 uur toegestaan).
// deno-lint-ignore-file no-explicit-any
import { kiesAanbiedingen, vaakDrempel, WINKELS, type Aanbieding } from './aanbiedingen.ts';
import { raadCategorie } from './categorie.ts';
import { bronAfdeling, GEEN_INDELING } from './afdelingen.ts';

const API = 'https://www.prijsprofeet.nl/api/v1/search';
const MAX_TERMEN = 30;
const VERS_MS = 12 * 3600e3;

export interface Instellingen { aan: boolean; winkels: string[] }
export interface Term { naam: string; afdeling: string | null; opLijst: boolean; vaak: number }
export interface AanbiedingItem { term: string; opLijst: boolean; aanbiedingen: Aanbieding[] }

export async function leesInstellingen(userDb: any, householdId: string): Promise<Instellingen> {
  const { data } = await userDb.from('offer_settings').select('aan,winkels').eq('household_id', householdId).maybeSingle();
  return { aan: data?.aan ?? true, winkels: (data?.winkels ?? []).filter((w: string) => w in WINKELS) };
}

/** Wat op de lijst staat en wat vaak gekocht wordt. Met `alleen` zoeken we precies die producten. */
export async function zoekTermen(userDb: any, householdId: string, categorieen: string[], alleen: string[] = []): Promise<Term[]> {
  const sinds = new Date(Date.now() - 180 * 864e5).toISOString();
  const [{ data: lijst }, { data: historie }, { data: ingredienten }] = await Promise.all([
    userDb.from('shopping_items').select('name,category').eq('checked', false),
    userDb.from('household_stats').select('naam').eq('household_id', householdId)
      .eq('soort', 'boodschap_toegevoegd').gte('created_at', sinds)
      .order('created_at', { ascending: false }).limit(2000),
    userDb.from('ingredients').select('name,category'),
  ]);
  // Eigen afdelingsnamen terug naar die van Recepkes: daarop filteren we de producten van PrijsProfeet
  const { data: indeling } = await userDb.from('household_categories').select('eigen,lijst').eq('household_id', householdId).maybeSingle();
  const afdeling = new Map<string, string>((ingredienten ?? []).map((i: any) => [i.name.toLowerCase(), i.category]));
  const termen = new Map<string, Term>();
  const zet = (naam: string, categorie: string | null) => {
    const sleutel = naam.trim().toLowerCase().slice(0, 60);
    if (sleutel.length < 2) return null;
    let t = termen.get(sleutel);
    if (!t) {
      const c = categorie && categorie !== 'Overig' ? categorie : afdeling.get(sleutel) ?? raadCategorie(sleutel, categorieen);
      termen.set(sleutel, (t = { naam: sleutel, afdeling: c ? bronAfdeling(indeling ?? GEEN_INDELING, c) : null, opLijst: false, vaak: 0 }));
    }
    return t;
  };
  for (const i of lijst ?? []) {
    const t = zet(i.name, i.category);
    if (t) t.opLijst = true;
  }
  for (const h of historie ?? []) {
    const t = h.naam ? zet(h.naam, null) : null;
    if (t) t.vaak++;
  }
  if (alleen.length) {
    return alleen.slice(0, 10).map((n) => zet(n, null)).filter((t): t is Term => !!t);
  }
  // Eerst wat nu op de lijst staat, dan wat echt vaker dan de rest op de lijst is gezet
  const drempel = vaakDrempel([...termen.values()].map((t) => t.vaak).filter((n) => n > 0));
  return [...termen.values()].filter((t) => t.opLijst || t.vaak >= drempel)
    .sort((a, b) => Number(b.opLijst) - Number(a.opLijst) || b.vaak - a.vaak).slice(0, MAX_TERMEN);
}

export async function haalAanbiedingen(admin: any, termen: Term[], winkels: string[]): Promise<{ items: AanbiedingItem[]; mislukt: boolean }> {
  const filter = [...winkels].sort().join(',');
  const sleutel = (naam: string) => (filter ? `${naam}|${filter}` : naam);
  const vandaag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  const grens = new Date(Date.now() - VERS_MS).toISOString();
  const { data: bewaard } = await admin.from('aanbieding_cache').select('term,antwoord').in('term', termen.map((t) => sleutel(t.naam))).gte('opgehaald', grens);
  const cache = new Map<string, unknown>((bewaard ?? []).map((r: any) => [r.term, r.antwoord]));

  let mislukt = false;
  const missend = termen.filter((t) => !cache.has(sleutel(t.naam)));
  for (let i = 0; i < missend.length && !mislukt; i += 4) {
    await Promise.all(missend.slice(i, i + 4).map(async (t) => {
      try {
        const vraag = new URLSearchParams({ q: t.naam, promotion_status: 'active', page_size: '60' });
        if (filter) vraag.set('retailer', filter);
        const res = await fetch(`${API}?${vraag}`, { headers: { 'User-Agent': 'Recepkes/1.0' }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`PrijsProfeet ${res.status}`);
        const antwoord = await res.json();
        cache.set(sleutel(t.naam), antwoord);
        await admin.from('aanbieding_cache').upsert({ term: sleutel(t.naam), antwoord, opgehaald: new Date().toISOString() });
      } catch (e) {
        console.error(e);
        mislukt = true;
      }
    }));
  }
  // Niets langer dan 24 uur bewaren
  await admin.from('aanbieding_cache').delete().lt('opgehaald', new Date(Date.now() - 24 * 3600e3).toISOString());

  const items = termen
    .map((t) => ({ term: t.naam, opLijst: t.opLijst, aanbiedingen: kiesAanbiedingen(cache.get(sleutel(t.naam)), t.naam, t.afdeling, vandaag) }))
    .filter((i) => i.aanbiedingen.length);
  return { items, mislukt };
}
