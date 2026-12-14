// Zoeken, filteren en sorteren in het receptenoverzicht.
import type { Recipe } from './types';

export type Sortering = 'naam' | 'nieuw' | 'cijfer' | 'tijd';
export type CijferFilter = null | 6 | 7 | 8 | 'geen';

export interface Filters {
  zoek: string;
  labels: string[];
  cijfer: CijferFilter;
  maxMinuten: number | null;
}

export const GEEN_FILTERS: Filters = { zoek: '', labels: [], cijfer: null, maxMinuten: null };

/** Aantal actieve filters (zonder zoeken), voor het bolletje op de knop. */
export const aantalFilters = (f: Filters) => f.labels.length + (f.cijfer != null ? 1 : 0) + (f.maxMinuten != null ? 1 : 0);

function haystack(r: Recipe): string {
  return [r.title, r.description ?? '', ...r.tags, ...(r.recipe_ingredients ?? []).map((ri) => ri.ingredient?.name ?? '')]
    .join(' ')
    .toLowerCase();
}

export function filterRecepten(recepten: Recipe[], f: Filters): Recipe[] {
  // Alle zoekwoorden moeten voorkomen, bv. "kip paprika" = recepten met kip én paprika
  const woorden = f.zoek.toLowerCase().split(/[\s,]+/).filter(Boolean);
  return recepten.filter((r) => {
    if (f.labels.some((l) => !r.tags.includes(l))) return false;
    if (f.cijfer === 'geen' && r.cijfer != null) return false;
    if (typeof f.cijfer === 'number' && (r.cijfer == null || r.cijfer < f.cijfer)) return false;
    if (f.maxMinuten != null && (r.prep_minutes == null || r.prep_minutes > f.maxMinuten)) return false;
    if (!woorden.length) return true;
    const h = haystack(r);
    return woorden.every((w) => h.includes(w));
  });
}

const opNaam = (a: Recipe, b: Recipe) => a.title.localeCompare(b.title, 'nl', { sensitivity: 'base' });
/** Lege waarden (geen cijfer, geen tijd) altijd achteraan. */
const leegAchter = (a: number | null | undefined, b: number | null | undefined, richting: 1 | -1) =>
  a == null && b == null ? 0 : a == null ? 1 : b == null ? -1 : (a - b) * richting;

export function sorteerRecepten(recepten: Recipe[], s: Sortering): Recipe[] {
  const lijst = [...recepten];
  lijst.sort((a, b) => {
    // Recepten op slot onderaan
    if (Boolean(a.op_slot) !== Boolean(b.op_slot)) return a.op_slot ? 1 : -1;
    switch (s) {
      case 'nieuw':
        return (b.created_at ?? '').localeCompare(a.created_at ?? '') || opNaam(a, b);
      case 'cijfer':
        return leegAchter(a.cijfer, b.cijfer, -1) || opNaam(a, b);
      case 'tijd':
        return leegAchter(a.prep_minutes, b.prep_minutes, 1) || opNaam(a, b);
      default:
        return opNaam(a, b);
    }
  });
  return lijst;
}

/** Labels met hoe vaak ze voorkomen, meest gebruikt eerst. */
export function labelTelling(recepten: Recipe[]): { label: string; aantal: number }[] {
  const tel = new Map<string, number>();
  for (const r of recepten) for (const l of new Set(r.tags)) tel.set(l, (tel.get(l) ?? 0) + 1);
  return [...tel].map(([label, aantal]) => ({ label, aantal }))
    .sort((a, b) => b.aantal - a.aantal || a.label.localeCompare(b.label, 'nl'));
}
