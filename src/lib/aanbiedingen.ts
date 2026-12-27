import { supabase } from './supabase';
import { getLang } from '../i18n';
import { gebruik } from './analytics';
import type { Aanbieding } from '../../supabase/functions/_shared/aanbiedingen';

export type { Aanbieding };
export interface AanbiedingItem {
  term: string;
  opLijst: boolean;
  aanbiedingen: Aanbieding[];
}

export interface AanbiedingInstellingen {
  aan: boolean;
  /** Leeg = alle winkels */
  winkels: string[];
}

export async function leesAanbiedingInstellingen(householdId: string): Promise<AanbiedingInstellingen> {
  const { data, error } = await supabase.from('offer_settings').select('aan,winkels').eq('household_id', householdId).maybeSingle();
  if (error) throw new Error(error.message);
  return { aan: data?.aan ?? true, winkels: data?.winkels ?? [] };
}

export async function bewaarAanbiedingInstellingen(householdId: string, inst: AanbiedingInstellingen) {
  gebruik('Aanbiedingen ingesteld');
  const { error } = await supabase.from('offer_settings').upsert({ household_id: householdId, ...inst, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  try {
    sessionStorage.removeItem('recepkes-aanbiedingen');
  } catch {
    /* geen opslag */
  }
}

/** Aanbiedingen ophalen; een uur onthouden zolang de lijst hetzelfde is. Mislukt het, dan tonen we niets. */
export async function laadAanbiedingen(sleutel: string): Promise<AanbiedingItem[]> {
  try {
    const c = JSON.parse(sessionStorage.getItem('recepkes-aanbiedingen') ?? 'null');
    if (c?.sleutel === sleutel && Date.now() - c.tijd < 3600e3) return c.items;
  } catch {
    /* geen opslag */
  }
  const { data, error } = await supabase.functions.invoke<{ items: AanbiedingItem[] }>('aanbiedingen', { body: { lang: getLang() } });
  if (error || !Array.isArray(data?.items)) return [];
  try {
    sessionStorage.setItem('recepkes-aanbiedingen', JSON.stringify({ sleutel, tijd: Date.now(), items: data.items }));
  } catch {
    /* geen opslag */
  }
  return data.items;
}
