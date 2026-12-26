import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { AiQuota } from '../lib/api';
import type { RecipeDraft } from './types';
import { getLang, t } from '../i18n';

export type AiErrorCode = 'limit' | 'no_recipe' | 'too_large' | 'unavailable' | 'ai_error' | 'invalid_url' | 'blocked' | 'fetch_failed' | 'not_html' | 'no_content';

/** Fout van een AI-functie, met code en eventuele extra gegevens uit het antwoord. */
export class AiImportError extends Error {
  constructor(message: string, public code: AiErrorCode, public body: Record<string, unknown> = {}) {
    super(message);
  }
}

export interface AiRecipe {
  title: string;
  description: string | null;
  servings: number | null;
  prep_minutes: number | null;
  tags: string[];
  ingredients: {
    existing_ingredient_id: string | null;
    name: string;
    quantity: number | null;
    unit: string;
    note: string | null;
    category: string;
  }[];
  steps: string[];
  image_url?: string | null;
  image_credit?: string | null;
  image_options?: { url: string; thumb: string; photographer: string }[];
  source?: string;
  /** Andere recepten in hetzelfde document (niet ingelezen) */
  other_recipes?: string[];
}

export interface AiResponse {
  recipe: AiRecipe;
  quota: AiQuota | null;
}

/** Edge Function aanroepen, met voortgang die langzaam oploopt terwijl we wachten. */
export async function invokeAi(
  fn: string,
  body: Record<string, unknown>,
  label: string,
  onProgress?: (fraction: number, label: string) => void,
): Promise<AiResponse> {
  let fake = 0.3;
  onProgress?.(fake, label);
  const timer = setInterval(() => onProgress?.((fake = Math.min(0.92, fake + (0.95 - fake) * 0.08)), label), 400);
  try {
    const { data, error } = await supabase.functions.invoke<AiResponse>(fn, { body: { ...body, lang: getLang() } });
    if (error) {
      if (error instanceof FunctionsHttpError) {
        const res = (await error.context.json().catch(() => null)) as Record<string, unknown> | null;
        if (error.context.status === 404) { // onze functies geven zelf nooit 404
          throw new AiImportError(t('Chefke is hiervoor nog niet ingesteld in Supabase.'), 'unavailable');
        }
        const code = (typeof res?.code === 'string' ? res.code : 'ai_error') as AiErrorCode;
        throw new AiImportError(typeof res?.error === 'string' ? res.error : t('Chefke gaf een fout.'), code, res ?? {});
      }
      throw new AiImportError(t('Chefke is niet bereikbaar. Controleer je internetverbinding.'), 'unavailable');
    }
    if (!data?.recipe) throw new AiImportError(t('Chefke gaf geen antwoord.'), 'ai_error');
    onProgress?.(1, 'Klaar');
    return data;
  } finally {
    clearInterval(timer);
  }
}

export function aiRecipeToDraft(r: AiRecipe): RecipeDraft {
  return {
    title: r.title,
    description: r.description ?? undefined,
    servings: r.servings ?? undefined,
    prep_minutes: r.prep_minutes,
    tags: r.tags,
    steps: r.steps,
    source: r.source,
    image_url: r.image_url ?? undefined,
    image_credit: r.image_credit ?? null,
    image_options: Array.isArray(r.image_options) ? r.image_options : undefined,
    ingredients: r.ingredients.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      note: i.note,
      category: i.category,
      existing: Boolean(i.existing_ingredient_id) || undefined,
    })),
  };
}
