// Koppelcodes waarmee bv. Siri (iPhone-opdracht) iets op de boodschappenlijst zet.
import { supabase } from './supabase';
import { getLang } from '../i18n';
import { dbMelding } from './api';
import { gebruik } from './analytics';

export interface LinkToken {
  id: string;
  name: string;
  lang: string;
  created_at: string;
  last_used_at: string | null;
}

export const BOODSCHAP_URL = `${(import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? ''}/functions/v1/boodschap`;
/** Recept bewaren vanuit het deelmenu (opdracht met koppelcode), zie recipe-from-url */
export const RECEPT_URL = `${(import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? ''}/functions/v1/recipe-from-url`;

export async function listLinkTokens(): Promise<LinkToken[]> {
  const { data, error } = await supabase
    .from('link_tokens')
    .select('id,name,lang,created_at,last_used_at')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Maakt een nieuwe koppelcode. De code zelf krijg je maar één keer te zien. */
export async function createLinkToken(name: string): Promise<string> {
  gebruik('Koppelcode gemaakt');
  const { data, error } = await supabase.rpc('create_link_token', { p_name: name, p_lang: getLang() });
  if (error) throw new Error(dbMelding(error.message));
  return data as string;
}

export async function revokeLinkToken(id: string): Promise<void> {
  const { error } = await supabase.from('link_tokens').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
