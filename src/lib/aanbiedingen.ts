import { supabase } from './supabase';
import { getLang } from '../i18n';
import type { Aanbieding } from '../../supabase/functions/_shared/aanbiedingen';

export type { Aanbieding };
export interface AanbiedingItem {
  term: string;
  opLijst: boolean;
  aanbiedingen: Aanbieding[];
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
