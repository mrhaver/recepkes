import { supabase } from './supabase';
import { capitalize } from './text';
import { type Ingredient, type MealPlanEntry, type Recipe, type RecipeIngredient, type ShoppingItem } from './types';
import { normalizeUnit } from '../import/parseRecipeText';
import type { RecipeDraft } from '../import';
import { scaleQuantity } from './quantity';
import { t } from '../i18n';
import { catalog } from './catalog';
import { gebruik } from './analytics';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function check(res: { data: any; error: { message: string } | null }): any {
  if (res.error) throw new Error(dbMelding(res.error.message));
  return res.data;
}

/** Meldingen uit de database (limieten van het abonnement) vertalen naar de taal van de app. */
export function dbMelding(message: string): string {
  const recept = message.match(/RECEPTLIMIET: Met het abonnement (.+) kun je tot (\d+) recepten bewaren\./);
  if (recept) return t('Met {plan} kun je tot {n} recepten bewaren. Met een groter abonnement kun je er meer bewaren.', { plan: recept[1], n: recept[2] });
  if (message.includes('OPSLOT:')) return t('Dit recept zit op slot met je huidige abonnement.');
  const siri = message.match(/Siri-koppelingen zitten niet in het abonnement (.+)\./);
  if (siri) return t('Siri zit niet in het abonnement {plan}. Met Hulpkok (€1,50 per maand) of Chef-kok kan het wel.', { plan: siri[1] });
  return message;
}

// ---------- Ingrediënten ----------
export async function listIngredients(): Promise<Ingredient[]> {
  return check(await supabase.from('ingredients').select('id,name,category,default_unit').order('name'));
}

export async function upsertIngredient(householdId: string, ing: Partial<Ingredient> & { name: string }): Promise<Ingredient> {
  const row = { household_id: householdId, name: capitalize(ing.name), category: ing.category ?? 'Overig', default_unit: ing.default_unit ?? null };
  if (ing.id) return check(await supabase.from('ingredients').update(row).eq('id', ing.id).select().single());
  return check(await supabase.from('ingredients').insert(row).select().single());
}

export async function deleteIngredient(id: string) {
  const { error } = await supabase.from('ingredients').delete().eq('id', id);
  if (error) {
    if (error.code === '23503') throw new Error(t('Dit ingrediënt wordt nog in een recept gebruikt.'));
    throw new Error(error.message);
  }
}

/** Eenheid die als standaard eenheid mag dienen (bv. "gram" → "g"), anders null */
export function standardUnit(unit: string | null | undefined): string | null {
  const u = unit?.trim();
  if (!u) return null;
  const norm = normalizeUnit(u) ?? u.toLowerCase();
  return catalog().units.includes(norm) ? norm : null;
}

/**
 * Zoekt ingrediënt op naam (hoofdletterongevoelig) of maakt het aan.
 * De eenheid uit het recept wordt de standaard eenheid als die nog niet is ingesteld.
 */
export async function findOrCreateIngredient(householdId: string, all: Ingredient[], name: string, category?: string, unit?: string | null): Promise<Ingredient> {
  const defaultUnit = standardUnit(unit);
  const found = all.find((i) => i.name.toLowerCase() === name.trim().toLowerCase());
  if (found) {
    if (!found.default_unit && defaultUnit) {
      const updated = await upsertIngredient(householdId, { ...found, default_unit: defaultUnit });
      Object.assign(found, updated);
    }
    return found;
  }
  const created = await upsertIngredient(householdId, { name, category: category ?? 'Overig', default_unit: defaultUnit });
  all.push(created);
  return created;
}

// ---------- Recepten ----------
// op_slot: berekend in de database (recipe_op_slot): meer recepten dan het abonnement toestaat en niet een van de oudste
const RECIPE_SELECT = '*, op_slot:recipe_op_slot, cijfer:recipe_cijfer, recipe_ingredients(id,ingredient_id,quantity,unit,note,position, ingredient:ingredients(id,name,category,default_unit))';

export async function listRecipes(): Promise<Recipe[]> {
  return check(await supabase.from('recipes').select(RECIPE_SELECT).order('title'));
}

/** Alle labels die al in recepten gebruikt worden (voor autocomplete) */
export async function listTags(): Promise<string[]> {
  const rows: { tags: string[] }[] = check(await supabase.from('recipes').select('tags'));
  return [...new Set(rows.flatMap((r) => r.tags))].sort();
}

export async function getRecipe(id: string): Promise<Recipe> {
  const r: Recipe = check(await supabase.from('recipes').select(RECIPE_SELECT).eq('id', id).single());
  r.recipe_ingredients?.sort((a, b) => a.position - b.position);
  return r;
}

export async function saveRecipe(
  householdId: string,
  id: string | null,
  draft: RecipeDraft,
  allIngredients: Ingredient[],
): Promise<string> {
  gebruik(id ? 'Recept aangepast' : 'Recept toegevoegd');
  const row = {
    household_id: householdId,
    title: draft.title.trim(),
    description: draft.description?.trim() || null,
    servings: draft.servings || 4,
    prep_minutes: draft.prep_minutes ?? null,
    steps: draft.steps.map((s) => s.trim()).filter(Boolean),
    tags: (draft.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
    source: draft.source?.trim() || null,
    image_url: draft.image_url?.trim() || null,
    image_credit: draft.image_url?.trim() ? draft.image_credit ?? null : null,
    updated_at: new Date().toISOString(),
  };
  let recipeId = id;
  if (recipeId) {
    check(await supabase.from('recipes').update(row).eq('id', recipeId));
    check(await supabase.from('recipe_ingredients').delete().eq('recipe_id', recipeId));
  } else {
    recipeId = (check(await supabase.from('recipes').insert(row).select('id').single()) as { id: string }).id;
  }
  const lines: Omit<RecipeIngredient, 'id'>[] = [];
  let pos = 0;
  for (const di of draft.ingredients) {
    if (!di.name.trim()) continue;
    const ing = await findOrCreateIngredient(householdId, allIngredients, di.name, di.category, di.unit);
    lines.push({ ingredient_id: ing.id, quantity: di.quantity, unit: di.unit || null, note: di.note || null, position: pos++ });
  }
  if (lines.length) check(await supabase.from('recipe_ingredients').insert(lines.map((l) => ({ ...l, recipe_id: recipeId }))));
  return recipeId!;
}

export async function deleteRecipe(id: string) {
  gebruik('Recept verwijderd');
  check(await supabase.from('recipes').delete().eq('id', id));
}

export function recipeToDraft(r: Recipe): RecipeDraft {
  return {
    title: r.title,
    description: r.description ?? '',
    servings: r.servings,
    prep_minutes: r.prep_minutes,
    steps: r.steps.length ? r.steps : [''],
    tags: r.tags,
    source: r.source ?? '',
    image_url: r.image_url ?? '',
    image_credit: r.image_credit ?? null,
    ingredients: (r.recipe_ingredients ?? []).map((ri) => ({
      name: ri.ingredient?.name ?? '',
      category: ri.ingredient?.category,
      quantity: ri.quantity,
      unit: ri.unit,
      note: ri.note,
    })),
  };
}

// ---------- Delen ----------
export async function enableSharing(id: string): Promise<string> {
  gebruik('Recept gedeeld via link');
  const token = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  check(await supabase.from('recipes').update({ share_token: token }).eq('id', id));
  return token;
}

export async function disableSharing(id: string) {
  check(await supabase.from('recipes').update({ share_token: null }).eq('id', id));
}

export { shareUrl } from './links';

export async function getSharedRecipe(token: string): Promise<(RecipeDraft & { ingredients: { name: string; category: string; quantity: number | null; unit: string | null; note: string | null }[] }) | null> {
  return check(await supabase.rpc('get_shared_recipe', { p_token: token }));
}

export async function importSharedRecipe(token: string): Promise<string> {
  gebruik('Gedeeld recept bewaard');
  return check(await supabase.rpc('import_shared_recipe', { p_token: token }));
}

// ---------- Boodschappen ----------
export async function listShopping(): Promise<ShoppingItem[]> {
  return check(await supabase.from('shopping_items').select('*').order('created_at'));
}

export async function addShoppingItem(
  householdId: string,
  item: Omit<ShoppingItem, 'id' | 'checked' | 'recipe_ids'>,
  existing: ShoppingItem[],
  recipeId?: string,
) {
  gebruik('Boodschap toegevoegd');
  // Samenvoegen met bestaand, nog niet afgevinkt item van hetzelfde ingrediënt en dezelfde eenheid
  const match = existing.find(
    (e) =>
      !e.checked &&
      (item.ingredient_id ? e.ingredient_id === item.ingredient_id : e.name.toLowerCase() === item.name.toLowerCase()) &&
      (e.unit ?? '') === (item.unit ?? ''),
  );
  if (match && (match.quantity != null || item.quantity == null)) {
    const quantity = match.quantity != null && item.quantity != null ? match.quantity + item.quantity : match.quantity;
    const recipe_ids = recipeId && !(match.recipe_ids ?? []).includes(recipeId) ? [...(match.recipe_ids ?? []), recipeId] : null;
    check(await supabase.from('shopping_items').update(recipe_ids ? { quantity, recipe_ids } : { quantity }).eq('id', match.id));
    match.quantity = quantity;
    if (recipe_ids) match.recipe_ids = recipe_ids;
    return;
  }
  const row = { ...item, name: capitalize(item.name), household_id: householdId, ...(recipeId ? { recipe_ids: [recipeId] } : {}) };
  const created: ShoppingItem = check(await supabase.from('shopping_items').insert(row).select().single());
  existing.push(created);
}

export async function addRecipeToShopping(householdId: string, recipe: Recipe, servings: number) {
  gebruik('Recept op boodschappenlijst');
  statLog('recept_naar_boodschappen', recipe.id);
  const existing = await listShopping();
  for (const ri of recipe.recipe_ingredients ?? []) {
    if (!ri.ingredient) continue;
    await addShoppingItem(
      householdId,
      {
        ingredient_id: ri.ingredient_id,
        name: ri.ingredient.name,
        category: ri.ingredient.category,
        quantity: scaleQuantity(ri.quantity, recipe.servings, servings),
        unit: ri.unit,
      },
      existing,
      recipe.id,
    );
  }
}

export async function updateShoppingItem(id: string, patch: Partial<Pick<ShoppingItem, 'name' | 'quantity' | 'unit' | 'category' | 'ingredient_id'>>) {
  gebruik('Boodschap aangepast');
  check(await supabase.from('shopping_items').update(patch).eq('id', id));
}

/** De afdeling van een ingrediënt onthouden voor de volgende keer. */
export async function zetAfdeling(ingredientId: string, category: string) {
  check(await supabase.from('ingredients').update({ category }).eq('id', ingredientId));
}

export async function setChecked(id: string, checked: boolean) {
  check(await supabase.from('shopping_items').update({ checked }).eq('id', id));
}

export async function deleteShoppingItems(ids: string[]) {
  if (ids.length) check(await supabase.from('shopping_items').delete().in('id', ids));
}

// ---------- Weekmenu ----------
export async function listMealPlan(from: string, to: string): Promise<MealPlanEntry[]> {
  return check(
    await supabase.from('meal_plan').select('*, recipe:recipes(id,title)').gte('day', from).lte('day', to).order('created_at'),
  );
}

export async function addMeal(householdId: string, day: string, recipeId: string, servings: number, moment = 'diner') {
  gebruik(`Maaltijd ingepland (${moment})`);
  check(await supabase.from('meal_plan').insert({ household_id: householdId, day, recipe_id: recipeId, servings, moment }));
}

export async function removeMeal(id: string) {
  check(await supabase.from('meal_plan').delete().eq('id', id));
}

// ---------- AI-fotoherkenning ----------

export interface AiQuota {
  plan: string;
  plan_name: string;
  limit: number | null; // null = onbeperkt
  used: number;
  remaining: number | null;
  url_limit?: number | null; // links; null = onbeperkt
  url_used?: number;
  url_remaining?: number | null;
  chat_limit?: number | null; // chatberichten; null = onbeperkt
  chat_used?: number;
  chat_remaining?: number | null;
  period?: 'dag' | 'week'; // limieten gelden per dag of per week
  max_recipes?: number | null; // null = onbeperkt
  import_limit?: number | null; // AI-imports (foto en link samen) per dag; null = onbeperkt
  import_used?: number;
  import_remaining?: number | null;
  meldingen?: boolean; // pushmeldingen in het abonnement
  max_cards?: number | null; // 0 = geen kaarten, null = onbeperkt
  cards?: number;
  recipes?: number;
  siri?: boolean;
  image_limit?: number | null; // AI-plaatjes; 0 = plaatjes niet in het abonnement, null = onbeperkt
  image_used?: number;
  image_remaining?: number | null;
  shopping_limit?: number | null; // AI-boodschappenlijsten; 0 = niet in het abonnement, null = onbeperkt
  shopping_used?: number;
  shopping_remaining?: number | null;
  price_cents?: number;
  plan_until?: string | null; // einde van de lopende betaalperiode
  stripe_status?: string | null; // active, trialing, past_due, canceled, …
  has_subscription?: boolean;
}

/** Foto bij een recept zetten (bv. gekozen uit de Pexels-foto's in de chat). */
export async function setRecipeImage(id: string, imageUrl: string, credit: string | null) {
  check(await supabase.from('recipes').update({ image_url: imageUrl, image_credit: credit }).eq('id', id));
}

/** Hoeveel AI-foto's het huishouden vandaag nog heeft; null als de AI nog niet is ingesteld. */
export async function getAiQuota(): Promise<AiQuota | null> {
  const { data, error } = await supabase.rpc('ai_quota');
  if (error) return null;
  return (data as AiQuota | null) ?? null;
}

// ---------- Beoordelingen (cijfer 1-10) ----------
export interface Beoordeling {
  mijn: number | null;
  huishouden_gemiddelde: number | null;
  huishouden_aantal: number;
  iedereen_gemiddelde: number | null;
  iedereen_aantal: number;
}

/** Ophalen (zonder cijfer) of je cijfer zetten; null = je cijfer weghalen. */
export async function beoordeling(recipeId: string, cijfer?: number | null): Promise<Beoordeling> {
  if (cijfer !== undefined) gebruik('Recept beoordeeld');
  return check(await supabase.rpc('recipe_rating', { p_recipe: recipeId, p_score: cijfer ?? null, p_opslaan: cijfer !== undefined }));
}

export async function gedeeldeBeoordeling(token: string, cijfer?: number | null): Promise<Beoordeling> {
  if (cijfer !== undefined) gebruik('Gedeeld recept beoordeeld');
  return check(await supabase.rpc('shared_recipe_rating', { p_token: token, p_score: cijfer ?? null, p_opslaan: cijfer !== undefined }));
}

// ---------- Statistieken per huishouden (voor grafieken later) ----------
export type StatSoort = 'kaart_getoond' | 'recept_bekeken' | 'recept_naar_boodschappen' | 'recept_gekookt';

/** Iets vastleggen wat de database zelf niet ziet. Mislukt stil: statistieken mogen niets tegenhouden. */
export function statLog(soort: StatSoort, ref: string) {
  supabase.rpc('stat_log', { p_soort: soort, p_ref: ref }).then(() => {}, () => {});
}
