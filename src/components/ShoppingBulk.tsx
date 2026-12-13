import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ClipboardList, X } from 'lucide-react';
import { addShoppingItem, getAiQuota, listShopping, type AiQuota } from '../lib/api';
import { readShopping, type AiShoppingItem } from '../lib/shoppingAi';
import { formatAmount } from '../lib/quantity';
import { plural, t } from '../i18n';

/** Veel boodschappen tegelijk: een lijstje, appje of recept plakken, of een foto van een briefje (vanaf Hulpkok). */
export default function ShoppingBulk({ householdId, onAdded }: { householdId: string; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [quota, setQuota] = useState<AiQuota | null>(null);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<AiShoppingItem[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const fileInput = useRef<HTMLInputElement>(null);

  const notInPlan = quota?.shopping_limit === 0;
  const left = quota?.shopping_limit != null && quota.shopping_limit > 0 ? quota.shopping_remaining ?? 0 : null;

  function reset() {
    setText('');
    setFiles([]);
    setFound(null);
    setError(null);
  }

  async function toggleOpen() {
    if (open) {
      setOpen(false);
      reset();
      return;
    }
    setOpen(true);
    setQuota(await getAiQuota());
  }

  async function read() {
    setBusy(true);
    setError(null);
    try {
      const res = await readShopping(text, files);
      setFound(res.items);
      setSelected(new Set(res.items.map((_, i) => i)));
      if (res.quota) setQuota(res.quota);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addSelected() {
    setBusy(true);
    setError(null);
    try {
      const existing = await listShopping();
      for (const [i, item] of (found ?? []).entries()) {
        if (!selected.has(i)) continue;
        await addShoppingItem(householdId, { ingredient_id: item.ingredient_id, name: item.name, category: item.category, quantity: item.quantity, unit: item.unit }, existing);
      }
      onAdded();
      setOpen(false);
      reset();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="link bulk-toggle" onClick={toggleOpen} aria-expanded={open}>
        {open ? <X size={16} /> : <ClipboardList size={16} />} {open ? t('Sluiten') : t('Lijstje plakken of foto')}
      </button>
      {open && (
        <section className="card stack bulk-card">
          {notInPlan ? (
            <>
              <p>{t('Een lijstje of foto laten lezen zit in Hulpkok en Chef-kok.')}</p>
              <Link to="/abonnement" className="button">{t('Bekijk abonnementen')}</Link>
            </>
          ) : found ? (
            <>
              <strong>{plural(found.length, 'Ik vond {n} artikel', 'Ik vond {n} artikelen')}</strong>
              <ul className="plain bulk-list">
                {found.map((item, i) => (
                  <li key={i}>
                    <label className="row check-row">
                      <input
                        type="checkbox"
                        checked={selected.has(i)}
                        onChange={() => setSelected((s) => {
                          const n = new Set(s);
                          if (n.has(i)) n.delete(i);
                          else n.add(i);
                          return n;
                        })}
                      />
                      <span className="grow">{item.name}</span>
                      <span className="muted small">{formatAmount(item.quantity, item.unit)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="row">
                <button className="primary grow" disabled={busy || selected.size === 0} onClick={addSelected}>
                  {busy ? t('Even geduld…') : t('Op de lijst ({n})', { n: selected.size })}
                </button>
                <button disabled={busy} onClick={reset}>{t('Opnieuw')}</button>
              </div>
            </>
          ) : (
            <>
              <textarea
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('Plak hier je lijstje, appje of recept…')}
                maxLength={8000}
              />
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 2))}
              />
              <div className="row">
                <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}>
                  <Camera size={18} /> {files.length ? plural(files.length, '{n} foto gekozen', "{n} foto's gekozen") : t('Foto van een briefje')}
                </button>
                <button className="primary grow" disabled={busy || (!text.trim() && !files.length)} onClick={read}>
                  {busy ? t('Chefke leest mee…') : t('Lezen')}
                </button>
              </div>
              {left != null && (
                <p className="muted small">
                  {quota?.period === 'week'
                    ? plural(left, 'Nog {n} keer deze week', 'Nog {n} keer deze week')
                    : plural(left, 'Nog {n} keer vandaag', 'Nog {n} keer vandaag')}
                </p>
              )}
            </>
          )}
          {error && <p className="error">{error}</p>}
        </section>
      )}
    </>
  );
}
