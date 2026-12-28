// Systeembrede lijsten (categorieën, eenheden) uit de database, beheerbaar via Meer → Beheer.
// Tot ze geladen zijn gebruiken we de laatst bekende lijst (localStorage) of de standaardlijst.
import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { CATEGORIES, UNITS } from './types';
import { GEEN_INDELING, namenVan, toonAfdeling, type Indeling } from '../../supabase/functions/_shared/afdelingen';
import { gebruik } from './analytics';

export interface Catalog {
  /** De afdelingen van dit huishouden, in volgorde */
  categories: string[];
  /** De Recepkes-lijst (beheer, en het raden van een afdeling) */
  standaard: string[];
  indeling: Indeling;
  /** Onder welke afdeling een bewaarde categorie nu valt */
  toon: (opgeslagen: string) => string;
  /** Begint altijd met '' (= geen eenheid) */
  units: string[];
  isAdmin: boolean;
  /** Na de eerste keer laden uit de database */
  loaded: boolean;
}

const CACHE_KEY = 'recepkes-catalogus';

function maak(standaard: string[], indeling: Indeling, units: string[], isAdmin: boolean, loaded: boolean): Catalog {
  return {
    standaard, indeling, units, isAdmin, loaded,
    categories: namenVan(indeling, standaard),
    toon: (opgeslagen) => toonAfdeling(indeling, standaard, opgeslagen),
  };
}

function initial(): Catalog {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    if (Array.isArray(c?.standaard) && Array.isArray(c?.units) && c.standaard.length) {
      return maak(c.standaard, c.indeling ?? GEEN_INDELING, ['', ...c.units.filter(Boolean)], false, false);
    }
  } catch {
    /* standaardlijst */
  }
  return maak([...CATEGORIES], GEEN_INDELING, [...UNITS], false, false);
}

let state: Catalog = typeof localStorage === 'undefined' ? maak([...CATEGORIES], GEEN_INDELING, [...UNITS], false, false) : initial();
const listeners = new Set<() => void>();

function set(next: Catalog) {
  state = next;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ standaard: next.standaard, indeling: next.indeling, units: next.units }));
  } catch {
    /* geen opslag, niet erg */
  }
  listeners.forEach((l) => l());
}

export const catalog = (): Catalog => state;

export async function loadCatalog(): Promise<void> {
  const [c, u, a, h] = await Promise.all([
    supabase.from('categories').select('name').order('position').order('name'),
    supabase.from('units').select('name').order('position').order('name'),
    supabase.rpc('is_admin'),
    supabase.from('household_categories').select('eigen,lijst').maybeSingle(),
  ]);
  set(maak(
    !c.error && c.data?.length ? c.data.map((r) => r.name as string) : state.standaard,
    h.error ? state.indeling : ((h.data as Indeling | null) ?? GEEN_INDELING),
    !u.error && u.data?.length ? ['', ...u.data.map((r) => r.name as string)] : state.units,
    a.data === true,
    true,
  ));
}

export async function bewaarIndeling(indeling: Indeling, hernoem?: [string, string]): Promise<void> {
  gebruik('Afdelingen aangepast');
  const { error } = await supabase.rpc('set_household_categories', {
    p_eigen: indeling.eigen, p_lijst: indeling.lijst, p_oud: hernoem?.[0] ?? null, p_nieuw: hernoem?.[1] ?? null,
  });
  if (error) throw new Error(error.message);
  await loadCatalog();
}

export function useCatalog(): Catalog {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Sorteervolgorde van een categorie; onbekende categorieën achteraan. */
export function categoryOrder(categories: string[], name: string): number {
  const i = categories.indexOf(name);
  return i === -1 ? categories.length : i;
}
