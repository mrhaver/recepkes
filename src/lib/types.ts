export const CATEGORIES = [
  'Groente & fruit',
  'Vlees & vis',
  'Zuivel & eieren',
  'Brood & bakkerij',
  'Droge waren',
  'Kruiden & specerijen',
  'Conserven & sauzen',
  'Diepvries',
  'Dranken',
  'Overig',
] as const;

export const UNITS = ['', 'g', 'kg', 'ml', 'cl', 'dl', 'l', 'el', 'tl', 'snufje', 'scheutje', 'stuk', 'teen', 'blik', 'pak', 'zak', 'pot', 'fles', 'bos', 'takje', 'plak', 'kopje', 'handvol'];

export interface Household {
  id: string;
  name: string;
  invite_code: string;
}

export interface Member {
  user_id: string;
  display_name: string | null;
  /** Rol binnen het huishouden; de maker is beheerder */
  role?: 'beheerder' | 'lid';
}

export interface Ingredient {
  id: string;
  name: string;
  category: string;
  default_unit: string | null;
}

export interface RecipeIngredient {
  id?: string;
  ingredient_id: string;
  quantity: number | null;
  unit: string | null;
  note: string | null;
  position: number;
  ingredient?: Ingredient;
}

export interface Recipe {
  id: string;
  title: string;
  description: string | null;
  servings: number;
  prep_minutes: number | null;
  steps: string[];
  tags: string[];
  source: string | null;
  image_url: string | null;
  /** Wie de foto maakte ("Naam / Pexels") */
  image_credit?: string | null;
  share_token: string | null;
  /** Op slot: het abonnement heeft minder recepten dan er bewaard zijn (de oudste blijven open) */
  op_slot?: boolean;
  /** Gemiddeld cijfer binnen je huishouden (1-10) */
  cijfer?: number | null;
  origin_recipe_id?: string | null;
  created_at?: string;
  recipe_ingredients?: RecipeIngredient[];
}

export interface ShoppingItem {
  id: string;
  ingredient_id: string | null;
  name: string;
  category: string;
  quantity: number | null;
  unit: string | null;
  checked: boolean;
  /** Recepten waar dit item voor op de lijst kwam (leeg = los toegevoegd) */
  recipe_ids?: string[];
}

export interface MealPlanEntry {
  id: string;
  day: string; // YYYY-MM-DD
  recipe_id: string;
  servings: number;
  /** ontbijt, tussendoor, lunch, diner, snack of toetje */
  moment?: string;
  recipe?: Pick<Recipe, 'id' | 'title'>;
}
