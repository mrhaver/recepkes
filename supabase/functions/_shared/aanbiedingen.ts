// Aanbiedingen (PrijsProfeet) passend maken bij de boodschappen van een huishouden.
import { stam } from './watkanik.ts';

export interface Aanbieding {
  naam: string;
  winkel: string;
  prijs: number;
  oud: number | null;
  actie: string | null;
  tot: string | null;
  url: string | null;
}

export const WINKELS: Record<string, string> = {
  albert_heijn: 'Albert Heijn', aldi: 'Aldi', amazing_oriental: 'Amazing Oriental', boni: 'Boni', boons_markt: "Boon's Markt",
  coop: 'Coop', dagwinkel: 'Dagwinkel', dekamarkt: 'DekaMarkt', dirk: 'Dirk', ekoplaza: 'Ekoplaza', gewoon_coop: 'Gewoon Coop',
  hoogvliet: 'Hoogvliet', jumbo: 'Jumbo', lidl: 'Lidl', mcd: 'MCD', nettorama: 'Nettorama', plus: 'PLUS', poiesz: 'Poiesz',
  spar: 'SPAR', vomar: 'Vomar',
};

// Onze afdeling → categorieën bij PrijsProfeet, zodat "ui" geen uiensoep oplevert
const CATEGORIE: Record<string, string[]> = {
  'Groente & fruit': ['groente-fruit'],
  'Vlees & vis': ['vlees', 'vis', 'kaas', 'vega'],
  'Zuivel & eieren': ['zuivel-eieren', 'kaas', 'vega'],
  'Brood & bakkerij': ['brood-bakkerij'],
  'Droge waren': ['pasta-rijst-wereldkeuken', 'ontbijt', 'soepen-conserven-sauzen'],
  'Kruiden & specerijen': ['kruiden-specerijen', 'soepen-conserven-sauzen'],
  'Conserven & sauzen': ['soepen-conserven-sauzen', 'ontbijt'],
  'Diepvries': ['diepvries'],
  'Dranken': ['frisdrank', 'koffie-thee', 'bier', 'wijn', 'sterke-drank', 'bier-wijn-sterke-drank'],
};

const woorden = (s: string) => s.split(/[^\p{L}\d'’-]+/u).filter(Boolean).map(stam);
// Staat het woord na "met", "&" of "en", dan is het een smaak of toevoeging, niet het product
const TOEVOEGING = /(\bmet\b|\ben\b|&|\+|,)/i;

// Bereide producten tellen niet als het ingrediënt zelf (tenzij je ze zo opschreef)
const BEREID = /(salade|soep|saus|schotel|rauwkost|gevuld|chips|maaltijd|pizza|kruidenmix)/i;

/** Is dit aanbod echt het product uit de lijst? Liever een aanbieding missen dan onzin tonen. */
export function past(term: string, productNaam: string, productCategorie: string | null, afdeling: string | null): boolean {
  const toegestaan = afdeling ? CATEGORIE[afdeling] : undefined;
  if (toegestaan && productCategorie && !toegestaan.includes(productCategorie)) return false;
  const zoek = woorden(term);
  if (!zoek.length) return false;
  if (BEREID.test(productNaam) && !BEREID.test(term)) return false;
  const kop = productNaam.split(TOEVOEGING)[0];
  const naam = woorden(TOEVOEGING.test(term) ? productNaam : kop);
  // lange woorden mogen ook het eind van een samenstelling zijn ("koffie" in "filterkoffie")
  return zoek.every((z) => naam.some((n) => n === z || (z.length >= 5 && n.endsWith(z))));
}

/** Antwoord van /search omzetten: alleen wat past, de grootste korting eerst, hooguit één per winkel. */
export function kiesAanbiedingen(raw: unknown, term: string, afdeling: string | null, vandaag: string): Aanbieding[] {
  const lijst = Array.isArray((raw as { results?: unknown })?.results) ? (raw as { results: Record<string, unknown>[] }).results : [];
  const korting = (a: Aanbieding) => (a.oud ? (a.oud - a.prijs) / a.oud : 0);
  const goed = lijst
    .filter((r) =>
      r.promotion_status === 'active' && typeof r.name === 'string' && typeof r.price === 'number' && r.price > 0 &&
      !(typeof r.valid_until === 'string' && r.valid_until < vandaag) &&
      past(term, r.name, typeof r.unified_category === 'string' ? r.unified_category : null, afdeling))
    .map((r): Aanbieding => ({
      naam: String(r.name).slice(0, 120),
      winkel: WINKELS[String(r.retailer)] ?? String(r.retailer),
      prijs: r.price as number,
      oud: typeof r.original_price === 'number' && r.original_price > (r.price as number) ? r.original_price : null,
      actie: Array.isArray(r.promotional_keywords) && r.promotional_keywords[0] ? String(r.promotional_keywords[0]).slice(0, 40) : null,
      tot: typeof r.valid_until === 'string' ? r.valid_until : null,
      url: typeof r.product_url === 'string' && /^https:\/\//.test(r.product_url) ? r.product_url : null,
    }))
    // zonder lagere prijs en zonder actie is het geen aanbieding
    .filter((a) => a.oud || a.actie)
    .sort((a, b) => korting(b) - korting(a));
  const winkels = new Set<string>();
  return goed.filter((a) => !winkels.has(a.winkel) && winkels.add(a.winkel)).slice(0, 4);
}

/**
 * Vanaf hoe vaak iets op de lijst zetten het "vaak gekocht" is: minstens 3 keer (5 als het lijstje veel gebruikt
 * wordt) én minstens twee keer zo vaak als een gemiddeld product. `aantallen` = per product hoe vaak toegevoegd.
 */
export function vaakDrempel(aantallen: number[]): number {
  const totaal = aantallen.reduce((n, a) => n + a, 0);
  const minimum = totaal >= 200 ? 5 : 3;
  return Math.max(minimum, Math.ceil((2 * totaal) / Math.max(1, aantallen.length)));
}
