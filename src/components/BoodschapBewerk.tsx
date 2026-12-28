import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteShoppingItems, updateShoppingItem, zetAfdeling } from '../lib/api';
import { useCatalog } from '../lib/catalog';
import { formatQuantity, parseQuantity } from '../lib/quantity';
import { raadCategorie } from '../../supabase/functions/_shared/categorie';
import { matchItem, type KnownItem } from '../lib/suggest';
import { t } from '../i18n';
import type { ShoppingItem } from '../lib/types';

/** Een boodschap die al op de lijst staat aanpassen (naam, hoeveelheid, eenheid) of weghalen. */
export default function BoodschapBewerk({ item, known, onClose }: { item: ShoppingItem; known: KnownItem[]; onClose: () => void }) {
  const { categories, standaard, units, toon } = useCatalog();
  const [afdeling, setAfdeling] = useState<string | null>(null);
  const [name, setName] = useState(item.name);
  const [aantal, setAantal] = useState(formatQuantity(item.quantity));
  const [unit, setUnit] = useState(item.unit ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function bewaar(e: FormEvent) {
    e.preventDefault();
    const nieuw = name.trim();
    const quantity = parseQuantity(aantal);
    if (!nieuw) return;
    if (aantal.trim() && quantity == null) return setError(t('Vul bij het aantal een getal in.'));
    const patch: Partial<ShoppingItem> = { quantity: quantity || null, unit: unit || null };
    if (nieuw.toLowerCase() !== item.name.toLowerCase()) {
      // Ander product: opnieuw koppelen aan een ingrediënt en afdeling
      const m = matchItem(nieuw, known, standaard);
      patch.name = nieuw.charAt(0).toLocaleUpperCase('nl') + nieuw.slice(1);
      patch.ingredient_id = m.kind === 'exact' ? m.item.id : null;
      patch.category = m.kind === 'exact' ? m.item.category : raadCategorie(nieuw, standaard) ?? item.category;
    } else if (nieuw !== item.name) patch.name = nieuw;
    // Zelf een afdeling gekozen: die gaat voor, en het ingrediënt onthoudt hem
    if (afdeling) patch.category = afdeling;
    const ingredient = patch.ingredient_id !== undefined ? patch.ingredient_id : item.ingredient_id;
    run(async () => {
      await updateShoppingItem(item.id, patch);
      if (afdeling && ingredient) await zetAfdeling(ingredient, afdeling);
    });
  }

  return (
    <form className="boodschap-bewerk" onSubmit={bewaar}>
      <input value={name} onChange={(e) => setName(e.target.value)} aria-label={t('Naam')} maxLength={60} />
      <div className="row">
        <input className="aantal" inputMode="decimal" value={aantal} onChange={(e) => setAantal(e.target.value)} placeholder={t('Aantal')} aria-label={t('Aantal')} autoFocus />
        <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={t('Eenheid')}>
          {(units.includes(unit) ? units : [...units, unit]).map((u) => <option key={u} value={u}>{u || '—'}</option>)}
        </select>
      </div>
      <select value={afdeling ?? toon(item.category)} onChange={(e) => setAfdeling(e.target.value)} aria-label={t('Categorie / afdeling')}>
        {categories.map((c) => <option key={c}>{c}</option>)}
      </select>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="primary grow" disabled={busy || !name.trim()}>{t('Opslaan')}</button>
        <button type="button" onClick={onClose}>{t('Annuleren')}</button>
        <button type="button" className="icon" disabled={busy} aria-label={t('Van de lijst halen')} onClick={() => run(() => deleteShoppingItems([item.id]))}>
          <Trash2 size={18} />
        </button>
      </div>
    </form>
  );
}
