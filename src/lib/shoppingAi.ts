// Boodschappen uit lange tekst of een foto laten lezen door de AI (Edge Function 'shopping-from-input').
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { AiQuota } from './api';
import { toJpegBase64 } from '../import/aiPhoto';
import { getLang, t } from '../i18n';
import { gebruik } from './analytics';

export interface AiShoppingItem {
  name: string;
  quantity: number | null;
  unit: string | null;
  category: string;
  ingredient_id: string | null;
}

export async function readShopping(text: string, files: File[]): Promise<{ items: AiShoppingItem[]; quota: AiQuota | null }> {
  gebruik(files.length ? 'Boodschappen uit foto' : 'Boodschappen uit tekst');
  const images = await Promise.all(files.slice(0, 2).map(async (f) => ({ media_type: 'image/jpeg', data: await toJpegBase64(f) })));
  const { data, error } = await supabase.functions.invoke('shopping-from-input', { body: { text, images, lang: getLang() } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      if (error.context.status === 404) throw new Error(t('Chefke is hiervoor nog niet ingesteld in Supabase.'));
      const res = (await error.context.json().catch(() => null)) as Record<string, unknown> | null;
      throw new Error(typeof res?.error === 'string' ? res.error : t('Chefke gaf een fout.'));
    }
    throw new Error(t('Chefke is niet bereikbaar. Controleer je internetverbinding.'));
  }
  return { items: Array.isArray(data?.items) ? data.items : [], quota: data?.quota ?? null };
}
