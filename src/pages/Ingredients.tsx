import { GroupedListSkeleton } from '../components/Loading';
import { useMemo, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { deleteIngredient, listIngredients, upsertIngredient } from '../lib/api';
import { useHouseholdId } from '../lib/auth';
import { type Ingredient } from '../lib/types';
import { categoryOrder, useCatalog } from '../lib/catalog';
import { useAsync } from '../lib/useAsync';
import { t } from '../i18n';

export default function Ingredients() {
  const { categories, units, toon } = useCatalog();
  const householdId = useHouseholdId();
  const { data, error, reload } = useAsync(listIngredients);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Partial<Ingredient> | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const q = query.toLowerCase();
    const map = new Map<string, Ingredient[]>();
    for (const i of data ?? []) {
      if (q && !i.name.toLowerCase().includes(q)) continue;
      map.set(toon(i.category), [...(map.get(toon(i.category)) ?? []), i]);
    }
    return [...map.entries()].sort(([a], [b]) => categoryOrder(categories, a) - categoryOrder(categories, b));
  }, [data, query, categories, toon]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    try {
      await upsertIngredient(householdId, editing as Ingredient);
      setEditing(null);
      setMsg(null);
      reload();
    } catch (err) {
      setMsg((err as Error).message.includes('duplicate') ? t('Dit ingrediënt bestaat al.') : (err as Error).message);
    }
  }

  async function remove(i: Ingredient) {
    if (!confirm(t('"{name}" verwijderen?', { name: i.name }))) return;
    try {
      await deleteIngredient(i.id);
      setEditing(null);
      reload();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <main className="page">
      <header className="row between">
        <h1>{t('Ingrediënten')}</h1>
        <button className="primary" onClick={() => setEditing({ name: query, category: 'Overig', default_unit: '' })}><Plus size={18} /> {t('Nieuw')}</button>
      </header>
      <input type="search" className="search" placeholder={t('Zoeken…')} value={query} onChange={(e) => setQuery(e.target.value)} />
      {error && <p className="error">{error}</p>}
      {msg && <p className="error">{msg}</p>}

      {editing && (
        <form className="card stack expand-in" key={editing.id ?? 'nieuw'} onSubmit={save}>
          <h2>{editing.id ? t('Ingrediënt bewerken') : t('Nieuw ingrediënt')}</h2>
          <label>
            {t('Naam')}
            <input autoFocus required value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          </label>
          <label>
            {t('Categorie / afdeling')}
            <select value={toon(editing.category ?? 'Overig')} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>
            {t('Standaard eenheid')}
            <select value={editing.default_unit ?? ''} onChange={(e) => setEditing({ ...editing, default_unit: e.target.value || null })}>
              {units.map((u) => <option key={u} value={u}>{u || '—'}</option>)}
            </select>
          </label>
          <div className="row">
            <button className="primary grow">{t('Opslaan')}</button>
            <button type="button" className="grow" onClick={() => setEditing(null)}>{t('Annuleren')}</button>
          </div>
          {editing.id && (
            <button type="button" className="danger" onClick={() => remove(editing as Ingredient)}>{t('Verwijderen')}</button>
          )}
        </form>
      )}

      {data == null && !error && <GroupedListSkeleton />}
      {data?.length === 0 && <p className="muted">{t('Ingrediënten worden automatisch toegevoegd als je een recept opslaat. Je kunt ze hier ook zelf aanmaken.')}</p>}
      {grouped.map(([cat, items]) => (
        <section key={cat}>
          <h3 className="cat">{cat}</h3>
          <ul className="list">
            {items.map((i) => (
              <li key={i.id}>
                <button className="list-btn" onClick={() => setEditing(i)}>
                  {i.name}
                  {i.default_unit && <span className="muted small"> · {i.default_unit}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
