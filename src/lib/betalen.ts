// Betalen met Stripe via de Edge Function 'stripe'. Staat uit zolang de Stripe-sleutel niet is gekoppeld.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { appRoot } from './links';
import { getLang, t } from '../i18n';
import { gebruik } from './analytics';

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  position: number;
  quota_period?: 'dag' | 'week';
  max_recipes?: number | null;
  daily_ai_imports?: number | null;
  daily_ai_chats?: number | null;
  daily_ai_shopping?: number | null;
  meldingen?: boolean;
  max_cards?: number | null;
  siri?: boolean;
}

export async function listPlans(): Promise<Plan[]> {
  const { data, error } = await supabase.from('plans').select('id,name,description,price_cents,position,quota_period,max_recipes,daily_ai_imports,daily_ai_chats,daily_ai_shopping,meldingen,max_cards,siri').order('position');
  if (error) throw new Error(error.message);
  return data as Plan[];
}

async function call(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke('stripe', { body: { ...body, return_url: appRoot(), lang: getLang() } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      if (error.context.status === 404) return { enabled: false };
      const res = (await error.context.json().catch(() => null)) as Record<string, unknown> | null;
      throw new Error(typeof res?.error === 'string' ? res.error : t('Stripe gaf een fout. Probeer het later nog eens.'));
    }
    throw new Error(t('Betalen is nu niet bereikbaar. Controleer je internetverbinding.'));
  }
  return (data ?? {}) as Record<string, unknown>;
}

/** Staat betalen aan (Stripe gekoppeld)? Bij twijfel: nee. */
export async function paymentsEnabled(): Promise<boolean> {
  try {
    return (await call({ action: 'status' })).enabled === true;
  } catch {
    return false;
  }
}

async function go(body: Record<string, unknown>) {
  const res = await call(body);
  if (typeof res.url !== 'string') throw new Error(t('Stripe gaf een fout. Probeer het later nog eens.'));
  location.assign(res.url);
}

/** Naar Stripe Checkout voor een maandabonnement. */
export const startCheckout = (plan: string) => { gebruik(`Abonnement afsluiten: ${plan}`); return go({ action: 'checkout', plan }); };
/** Naar Stripe's klantportaal: wisselen, opzeggen, betaalmethode, facturen. */
export const openPortal = () => go({ action: 'portal' });
