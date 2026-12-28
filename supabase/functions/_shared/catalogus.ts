// Categorieën en eenheden komen uit de database (beheerbaar via Meer → Beheer).
// Lukt het ophalen niet, dan vallen we terug op de standaardlijst.

import { namenVan } from './afdelingen.ts';

const STANDAARD_CATEGORIEEN = ['Groente & fruit', 'Vlees & vis', 'Zuivel & eieren', 'Brood & bakkerij', 'Droge waren',
  'Kruiden & specerijen', 'Conserven & sauzen', 'Diepvries', 'Dranken', 'Overig'];
const STANDAARD_EENHEDEN = ['g', 'kg', 'ml', 'cl', 'dl', 'l', 'el', 'tl', 'snufje', 'scheutje', 'stuk', 'teen', 'blik', 'pak',
  'zak', 'pot', 'fles', 'bos', 'takje', 'plak', 'kopje', 'handvol'];

export type Catalogus = { categories: string[]; units: string[] };

type Rows = { data: { name: string }[] | null; error: unknown };
// deno-lint-ignore no-explicit-any
type Db = { from: (table: string) => any };

/** Met `householdId` krijg je de eigen afdelingen van dat huishouden (als die aan staan). */
export async function laadCatalogus(db: Db, householdId?: string): Promise<Catalogus> {
  const [c, u]: Rows[] = await Promise.all([
    db.from('categories').select('name').order('position').order('name'),
    db.from('units').select('name').order('position').order('name'),
  ]);
  const categories = !c.error && c.data?.length ? c.data.map((r) => r.name) : STANDAARD_CATEGORIEEN;
  const units = !u.error && u.data?.length ? u.data.map((r) => r.name) : STANDAARD_EENHEDEN;
  const eigen = householdId
    ? (await db.from('household_categories').select('eigen,lijst').eq('household_id', householdId).maybeSingle()).data
    : null;
  // '' = geen eenheid (bv. "2 eieren")
  return { categories: eigen ? namenVan(eigen, categories) : categories, units: ['', ...units] };
}
