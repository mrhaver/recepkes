import type { RecipeDraft } from '../import';
// Chef(ke): gesprek bewaren op het toestel en berichten naar de Edge Function sturen.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { AiQuota } from './api';
import { getLang, t } from '../i18n';
import { gebruik } from './analytics';

export type ChatPage = 'recept_link' | 'recept_foto' | 'recept_zelf' | 'recepten' | 'recept' | 'weekmenu' | 'boodschappen' | 'ingredienten' | 'aanbiedingen';

export interface ChatRecipe {
  title: string;
  description: string | null;
  servings: number;
  prep_minutes: number | null;
  tags: string[];
  ingredients: { name: string; quantity: number | null; unit: string; note: string | null; category: string }[];
  steps: string[];
}

export type ChatAction =
  | { type: 'open_page'; page: ChatPage; label: string; recipe_id: string | null; url: string | null }
  | { type: 'week_menu'; days: { date: string; recipe_id: string; title: string; servings: number }[] }
  | { type: 'recipe'; recipe: ChatRecipe }
  | { type: 'shopping'; items: { name: string; quantity: number | null; unit: string; category: string }[] }
  /** Foto's van Pexels bij een bestaand recept */
  | { type: 'recipe_image'; recipe_id: string; title: string; photos: ChatPhoto[] }
  /** Eigen recepten die (deels) kunnen met wat je in huis hebt */
  | { type: 'recipe_matches'; have: string[]; matches: { recipe_id: string; title: string; matched: string[]; missing: { name: string; category: string }[] }[] }
  /** Aanbiedingen (PrijsProfeet) bij een vraag aan Chefke; na 24 uur niet meer tonen */
  | { type: 'offers'; items: import('./aanbiedingen').AanbiedingItem[]; opgehaald: number }
  /** Alleen in de app: recept ingelezen van een foto of link die je in de chat stuurde */
  | { type: 'draft'; draft: RecipeDraft };

export interface ChatPhoto {
  url: string;
  thumb: string;
  photographer: string;
  photographer_url: string;
  link: string;
  alt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: ChatAction[];
  /** Acties die de gebruiker al heeft uitgevoerd (index in actions) */
  done?: number[];
  error?: boolean;
  /** Doorgegeven aan de beheerder (door Chef zelf of via de knop) */
  reported?: boolean;
}

const MAX_STORED = 40;
const key = (householdId: string) => `recepkes-chat-${householdId}`;

export function loadChat(householdId: string): ChatMessage[] {
  try {
    const list = JSON.parse(localStorage.getItem(key(householdId)) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveChat(householdId: string, messages: ChatMessage[]) {
  try {
    localStorage.setItem(key(householdId), JSON.stringify(messages.slice(-MAX_STORED)));
  } catch {
    /* vol of niet beschikbaar: dan alleen in het geheugen */
  }
}

export class ChatError extends Error {
  constructor(message: string, public code: string) {
    super(message);
  }
}

const forServer = (history: ChatMessage[]) =>
  history.filter((m) => !m.error).map((m) => ({ role: m.role, text: m.text || (m.actions?.length ? '(voorstel getoond)' : '') }));

export async function sendChat(history: ChatMessage[], images?: { media_type: string; data: string }[]): Promise<{ reply: string; actions: ChatAction[]; quota: AiQuota | null; reported: boolean }> {
  gebruik('Chatbericht aan Chefke');
  const messages = forServer(history);
  const { data, error } = await supabase.functions.invoke('chef-chat', { body: { messages, lang: getLang(), images } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      if (error.context.status === 404) throw new ChatError(t('De chat is nog niet ingesteld in Supabase.'), 'unavailable');
      const res = (await error.context.json().catch(() => null)) as Record<string, unknown> | null;
      throw new ChatError(typeof res?.error === 'string' ? res.error : t('Chefke gaf een fout.'), typeof res?.code === 'string' ? res.code : 'ai_error');
    }
    throw new ChatError(t('Chefke is niet bereikbaar. Controleer je internetverbinding.'), 'unavailable');
  }
  return { reply: data?.reply ?? '', actions: Array.isArray(data?.actions) ? data.actions : [], quota: data?.quota ?? null, reported: data?.reported === true };
}

/** "Hier kwam ik niet uit": het gesprek tot en met dit bericht doorgeven aan de beheerder. */
export async function reportChat(history: ChatMessage[], reason: string) {
  const { error } = await supabase.rpc('report_chat', { p_messages: forServer(history).slice(-16), p_reason: reason.trim() || null });
  if (error) throw new Error(error.message);
}

/** Waar een open_page-actie naartoe gaat */
export function pagePath(a: Extract<ChatAction, { type: 'open_page' }>): string {
  switch (a.page) {
    case 'recept_link': return `/recepten/nieuw?via=link${a.url ? `&url=${encodeURIComponent(a.url)}` : ''}`;
    case 'recept_foto': return '/recepten/nieuw?via=foto';
    case 'recept_zelf': return '/recepten/nieuw?via=zelf';
    case 'recept': return a.recipe_id ? `/recepten/${a.recipe_id}` : '/recepten';
    case 'recepten': return '/recepten';
    case 'weekmenu': return '/weekmenu';
    case 'boodschappen': return '/boodschappen';
    case 'ingredienten': return '/ingredienten';
    case 'aanbiedingen': return '/aanbiedingen';
  }
}
