// Beheer: alles loopt via admin_*-functies in de database, die zelf controleren of je beheerder bent.
// Daardoor kan dit later zonder wijzigingen naar een losse beheersite.
import { supabase } from './supabase';
import { loadCatalog } from './catalog';
import { t } from '../i18n';

export type CatalogList = 'categories' | 'units';

export interface AdminHousehold {
  id: string;
  name: string;
  plan: string;
  created_at: string;
  members: number;
  recipes: number;
  ai_today: number;
}

export interface Plan {
  id: string;
  name: string;
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

export async function addItem(list: CatalogList, name: string, position: number) {
  const { error } = await supabase.from(list).insert({ name: name.trim(), position });
  if (error) throw new Error(error.code === '23505' ? t('Bestaat al') : error.message);
  await loadCatalog();
}

export async function renameItem(list: CatalogList, oldName: string, newName: string) {
  await rpc(list === 'categories' ? 'admin_rename_category' : 'admin_rename_unit', { p_old: oldName, p_new: newName });
  await loadCatalog();
}

export async function deleteCategory(name: string, moveTo: string) {
  await rpc('admin_delete_category', { p_name: name, p_move_to: moveTo });
  await loadCatalog();
}

export async function deleteUnit(name: string) {
  const { error } = await supabase.from('units').delete().eq('name', name);
  if (error) throw new Error(error.message);
  await loadCatalog();
}

export async function reorder(list: CatalogList, names: string[]) {
  await rpc('admin_reorder', { p_table: list, p_names: names });
  await loadCatalog();
}

export async function listHouseholds(): Promise<AdminHousehold[]> {
  return (await rpc('admin_households', {})) ?? [];
}

export async function listPlans(): Promise<Plan[]> {
  const { data, error } = await supabase.from('plans').select('id,name').order('position');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function setPlan(householdId: string, plan: string) {
  await rpc('admin_set_plan', { p_household: householdId, p_plan: plan });
}

/** Heel huishouden verwijderen, met alles erin. De leden krijgen een bericht als ze de app weer openen. */
export async function deleteHousehold(householdId: string) {
  try {
    await rpc('admin_delete_household', { p_household: householdId });
  } catch (e) {
    if ((e as Error).message.includes('ABONNEMENT_LOOPT')) {
      throw new Error(t('Dit huishouden heeft nog een lopend betaald abonnement. Zeg dat eerst op in Stripe.'));
    }
    throw e;
  }
}

// ---------- Chat-meldingen en lessen voor Chef ----------
export interface ChatReport {
  id: number;
  created_at: string;
  source: 'ai' | 'gebruiker';
  reason: string | null;
  messages: { role: 'user' | 'assistant'; text: string }[];
  status: 'open' | 'afgehandeld';
  admin_note: string | null;
}

export interface ChefLesson {
  id: number;
  text: string;
  active: boolean;
}

export async function listReports(status: 'open' | 'afgehandeld'): Promise<ChatReport[]> {
  const { data, error } = await supabase.from('chat_reports').select('*').eq('status', status).order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function setReportStatus(id: number, status: 'open' | 'afgehandeld') {
  const { error } = await supabase.from('chat_reports').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}

/** Meldingen als platte tekst, om te plakken in een gesprek met Claude. */
export function reportsAsText(reports: ChatReport[]): string {
  return reports
    .map((r) => [
      `## Melding ${r.id} (${new Date(r.created_at).toLocaleString('nl-NL')}, ${r.source === 'ai' ? 'gemeld door Chef' : 'gemeld door gebruiker'})`,
      r.reason ? `Reden: ${r.reason}` : '',
      ...r.messages.map((m) => `${m.role === 'user' ? 'Gebruiker' : 'Chef'}: ${m.text}`),
    ].filter(Boolean).join('\n'))
    .join('\n\n');
}

export async function listLessons(): Promise<ChefLesson[]> {
  const { data, error } = await supabase.from('chef_lessons').select('id,text,active').order('id');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function saveLesson(lesson: Partial<ChefLesson> & { text: string }) {
  const row = { text: lesson.text.trim(), active: lesson.active ?? true };
  const { error } = lesson.id
    ? await supabase.from('chef_lessons').update(row).eq('id', lesson.id)
    : await supabase.from('chef_lessons').insert(row);
  if (error) throw new Error(error.message);
}

export async function deleteLesson(id: number) {
  const { error } = await supabase.from('chef_lessons').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------- Huishoudens (zoeken, in stukken) ----------
export interface AdminHouseholdRij extends AdminHousehold {
  laatst_actief: string | null;
}
export type HuishoudenSortering = 'nieuw' | 'naam' | 'actief' | 'recepten';
export interface HuishoudensPagina {
  totaal: number;
  per_plan: Record<string, number>;
  rijen: AdminHouseholdRij[];
}

export async function zoekHuishoudens(zoek: string, plan: string | null, sortering: HuishoudenSortering, limit: number, offset: number): Promise<HuishoudensPagina> {
  return await rpc('admin_households_zoek', { p_zoek: zoek, p_plan: plan, p_sortering: sortering, p_limit: limit, p_offset: offset });
}

// ---------- Gebruik (analytics) ----------
export interface Telling {
  naam: string;
  aantal: number;
  gebruikers: number;
}
export interface Gebruik {
  dagen: number;
  gebruikers: number;
  vandaag: number;
  per_dag: { dag: string; gebruikers: number; paginas: number }[];
  paginas: Telling[];
  functies: Telling[];
}

export async function haalGebruik(dagen: number): Promise<Gebruik> {
  return await rpc('admin_analytics', { p_dagen: dagen });
}

export interface HuishoudenDetail {
  id: string;
  name: string;
  plan: string;
  created_at: string;
  plan_until: string | null;
  stripe_status: string | null;
  toegang: string;
  leden: number;
  beheerders: number;
  recepten: number;
  recepten_30: number;
  gedeeld: number;
  ingredienten: number;
  kaarten: number;
  boodschappen_open: number;
  weekmenu_komend: number;
  chefke_vandaag: number;
  imports_30: number;
  chat_30: number;
  stats_30: Record<string, number>;
  actieve_dagen_30: number;
  laatst_actief: string | null;
  meldingen_toestellen: number;
  koppelingen: number;
}

export async function haalHuishouden(id: string): Promise<HuishoudenDetail> {
  return await rpc('admin_household_detail', { p_id: id });
}
