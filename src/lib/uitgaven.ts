import { FunctionsHttpError } from '@supabase/supabase-js';
import type { Bon, Tip } from '../../supabase/functions/_shared/uitgaven';
import { isPdf, MAX_PDF_BYTES, toBase64, toJpegBase64 } from '../import/aiPhoto';
import { getLang, t } from '../i18n';
import { gebruik } from './analytics';
import { supabase } from './supabase';

export async function leesBonnen(householdId: string): Promise<Bon[]> {
  const { data, error } = await supabase.from('receipts').select('id,winkel,datum,totaal,regels')
    .eq('household_id', householdId).order('datum', { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []).map((b) => ({ ...b, totaal: Number(b.totaal) })) as Bon[];
}

export async function bewaarBon(householdId: string, bon: Bon) {
  gebruik('Bon opgeslagen');
  const { winkel, datum, totaal, regels } = bon;
  const { error } = await supabase.from('receipts').insert({ household_id: householdId, winkel, datum, totaal, regels });
  if (error) throw new Error(error.message);
}

export async function verwijderBon(id: string) {
  const { error } = await supabase.from('receipts').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

async function vraag<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('bonnetjes', { body: { ...body, lang: getLang() } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const res = (await error.context.json().catch(() => null)) as { error?: string } | null;
      throw new Error(res?.error ?? t('Chefke gaf een fout.'));
    }
    throw new Error(t('Chefke is niet bereikbaar. Controleer je internetverbinding.'));
  }
  return data as T;
}

/** Een bon laten lezen: een PDF, of tot 3 foto's van dezelfde (lange) bon. */
export async function scanBon(files: File[]): Promise<Bon> {
  gebruik('Bon gescand');
  const pdf = files.find(isPdf);
  if (pdf && pdf.size > MAX_PDF_BYTES) throw new Error(t('Deze PDF is te groot (hooguit 8 MB).'));
  const body = pdf
    ? { pdf: await toBase64(pdf) }
    // Groter dan bij recepten: de letters op een lange bon zijn klein
    : { images: await Promise.all(files.slice(0, 3).map(async (f) => ({ media_type: 'image/jpeg', data: await toJpegBase64(f, 2400) }))) };
  return (await vraag<{ bon: Bon }>(body)).bon;
}

export async function bespaarTips(): Promise<{ tips: Tip[]; bonnen: number; dagen: number }> {
  gebruik('Bespaartips gevraagd');
  return vraag({ advies: true });
}
