// Wat zit er in welk abonnement: teksten afgeleid van de rij in `plans`, zodat de app altijd klopt met de database.
import { t } from '../i18n';
import type { Plan } from './betalen';

/** Deel van elk abonnement dat naar goede doelen gaat. */
export const GOED_DOEL_PROCENT = 30;

export const euro = (cents: number) =>
  (cents / 100).toLocaleString('nl-NL', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

export function prijsTekst(p: Pick<Plan, 'price_cents'>): string {
  return p.price_cents === 0 ? t('Gratis') : t('€{bedrag} per maand', { bedrag: euro(p.price_cents) });
}

/** Korte lijst met wat je krijgt, bv. "Tot 100 recepten", "3 AI-imports per dag", "Meldingen". */
export function kenmerken(p: Plan): string[] {
  const week = p.quota_period === 'week';
  const per = (n: number) => (week ? t('{n} per week', { n }) : t('{n} per dag', { n }));
  const uit: string[] = [];
  uit.push(p.max_recipes == null ? t('Onbeperkt recepten') : t('Tot {n} recepten', { n: p.max_recipes }));
  if (p.daily_ai_imports !== undefined)
    uit.push(p.daily_ai_imports == null ? t('Chefke leest onbeperkt recepten voor je in') : t('Chefke leest recepten voor je in (foto of link): {aantal}', { aantal: per(p.daily_ai_imports) }));
  if (p.daily_ai_chats !== undefined && p.daily_ai_chats !== 0)
    uit.push(p.daily_ai_chats == null ? t('Onbeperkt chatten met Chefke') : (week ? t('Chatten met Chefke: {n} berichten per week', { n: p.daily_ai_chats }) : t('Chatten met Chefke: {n} berichten per dag', { n: p.daily_ai_chats })));
  if (p.daily_ai_shopping !== undefined && p.daily_ai_shopping !== 0)
    uit.push(p.daily_ai_shopping == null ? t('Onbeperkt boodschappen uit tekst of foto') : t('Boodschappen uit tekst of foto: {aantal}', { aantal: per(p.daily_ai_shopping) }));
  uit.push(t('Weekmenu en boodschappenlijst, samen met je huishouden'));
  if (p.meldingen) uit.push(t('Meldingen'));
  if (p.max_cards !== undefined && p.max_cards !== 0)
    uit.push(p.max_cards == null ? t('Onbeperkt klantenkaarten en cadeaukaarten') : t('Tot {n} klantenkaarten en cadeaukaarten', { n: p.max_cards }));
  if (p.siri) uit.push(t('Koppelingen (bv. Siri)'));
  return uit;
}
