import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Plus, X } from 'lucide-react';
import type { DraftIngredient, RecipeDraft } from '../import';
import { listIngredients, listTags, saveRecipe } from '../lib/api';
import TagInput from './TagInput';
import StepsEditor from './StepsEditor';
import { useHouseholdId } from '../lib/auth';
import { formatQuantity, parseQuantity } from '../lib/quantity';
import { useCatalog } from '../lib/catalog';
import { useAsync } from '../lib/useAsync';
import { t } from '../i18n';
import { creditText } from '../lib/credit';

interface Props {
  initial: RecipeDraft;
  recipeId: string | null;
  onSaved: (id: string) => void;
}

type Line = DraftIngredient & { qtyText: string; key: number };
let nextKey = 1;
const toLine = ({ existing: _e, ...d }: DraftIngredient): Line => ({ ...d, qtyText: formatQuantity(d.quantity), key: nextKey++ });
const emptyLine = (): Line => toLine({ name: '', quantity: null, unit: '' });

export default function RecipeForm({ initial, recipeId, onSaved }: Props) {
  const householdId = useHouseholdId();
  const navigate = useNavigate();
  const { data: allIngredients } = useAsync(listIngredients);
  const { categories, units, toon } = useCatalog();
  const [draft, setDraft] = useState<RecipeDraft>(initial);
  const { data: allTags } = useAsync(listTags);
  const [lines, setLines] = useState<Line[]>(initial.ingredients.length ? initial.ingredients.map(toLine) : [emptyLine()]);
  const [busy, setBusy] = useState(false);
  // Los tekstveld zodat je het getal helemaal kunt wissen tijdens het typen
  const [servingsText, setServingsText] = useState(String(initial.servings ?? 4));
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof RecipeDraft>(k: K, v: RecipeDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const known = (name: string) => allIngredients?.find((i) => i.name.toLowerCase() === name.trim().toLowerCase());

  function onIngredientName(key: number, name: string) {
    const k = known(name);
    setLine(key, { name, ...(k ? { category: k.category } : {}) });
    const line = lines.find((l) => l.key === key);
    if (k?.default_unit && line && !line.unit) setLine(key, { unit: k.default_unit });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    for (const l of lines) {
      if (l.qtyText.trim() && parseQuantity(l.qtyText) == null) {
        setError(t('Hoeveelheid "{qty}" bij {name} begrijp ik niet. Gebruik bv. 250, 1,5 of 1/2.', { qty: l.qtyText, name: l.name || t('een ingrediënt') }));
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const id = await saveRecipe(
        householdId,
        recipeId,
        {
          ...draft,
          ingredients: lines.map(({ qtyText, key: _k, ...l }) => ({ ...l, quantity: parseQuantity(qtyText) })),
        },
        allIngredients ?? [],
      );
      onSaved(id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <form className="stack" onSubmit={submit}>
        <header className="row between">
          <button type="button" className="link" onClick={() => navigate(-1)}>{t('Annuleren')}</button>
          <button className="primary" disabled={busy || !draft.title.trim()}>
            {busy ? t('Opslaan…') : t('Opslaan')}
          </button>
        </header>
        <h1>{recipeId ? t('Recept bewerken') : t('Nieuw recept')}</h1>
        {(initial.notice || initial.rawText) && (
          <div className="notice stack">
            <span>{initial.notice ?? t('Ingevuld vanaf je foto. Controleer alles even: tekstherkenning maakt soms foutjes.')}</span>
            {initial.rawText && (
              <details>
                <summary>{t('Herkende tekst bekijken')}</summary>
                <pre className="raw-text">{initial.rawText}</pre>
              </details>
            )}
          </div>
        )}

        <section className="card stack">
          <label>
            {t('Titel')}
            <input required value={draft.title} onChange={(e) => set('title', e.target.value)} placeholder={t('bv. Pasta pesto met kip')} />
          </label>
          <label>
            {t('Korte omschrijving')}
            <textarea className="omschrijving" rows={5} value={draft.description ?? ''} onChange={(e) => set('description', e.target.value)} />
          </label>
          <div className="row">
            <label className="grow">
              {t('Personen')}
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={servingsText}
                onChange={(e) => {
                  setServingsText(e.target.value);
                  const n = Math.round(Number(e.target.value));
                  if (n >= 1) set('servings', n);
                }}
                onBlur={() => setServingsText(String(draft.servings ?? 4))}
              />
            </label>
            <label className="grow">
              {t('Bereidingstijd (min)')}
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={draft.prep_minutes ?? ''}
                onChange={(e) => set('prep_minutes', e.target.value ? Number(e.target.value) : null)}
              />
            </label>
          </div>
          <div className="field">
            <span className="field-label">{t('Labels')}</span>
            <TagInput value={draft.tags ?? []} onChange={(tags) => set('tags', tags)} suggestions={allTags ?? []} placeholder={t('bv. pasta (Enter om toe te voegen)')} />
          </div>
        </section>

        <section className="card stack">
          <h2>{t('Ingrediënten')}</h2>
          <datalist id="ingredient-names">
            {allIngredients?.map((i) => <option key={i.id} value={i.name} />)}
          </datalist>
          <datalist id="units">
            {units.filter(Boolean).map((u) => <option key={u} value={u} />)}
          </datalist>
          {lines.map((l) => (
            <div key={l.key} className="ing-line">
              <div className="row">
                <input className="grow" list="ingredient-names" placeholder={t('Ingrediënt')} value={l.name} onChange={(e) => onIngredientName(l.key, e.target.value)} aria-label={t('Ingrediënt')} />
                <button type="button" className="icon" aria-label={t('Verwijderen')} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                  <X size={18} />
                </button>
              </div>
              <div className="row">
                <input className="qty small" inputMode="decimal" placeholder="250" value={l.qtyText} onChange={(e) => setLine(l.key, { qtyText: e.target.value })} aria-label={t('Hoeveelheid')} />
                <input className="unit small" list="units" placeholder="g" value={l.unit ?? ''} onChange={(e) => setLine(l.key, { unit: e.target.value })} aria-label={t('Eenheid')} />
                <input className="grow small" placeholder={t('Opmerking')} value={l.note ?? ''} onChange={(e) => setLine(l.key, { note: e.target.value })} aria-label={t('Opmerking')} />
              </div>
              {l.name.trim() && known(l.name) && (
                <span className="known-ing"><Check size={14} /> {t('Staat al in je ingrediëntenlijst')}</span>
              )}
              {l.name.trim() && !known(l.name) && (
                <label className="new-ing">
                  {t('Nieuw ingrediënt, afdeling:')}
                  <select className="small" value={toon(l.category ?? 'Overig')} onChange={(e) => setLine(l.key, { category: e.target.value })}>
                    {categories.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setLines((ls) => [...ls, emptyLine()])}><Plus size={18} /> {t('Ingrediënt')}</button>
        </section>

        <section className="card stack">
          <h2>{t('Bereiding')}</h2>
          <StepsEditor value={draft.steps} onChange={(steps) => set('steps', steps)} />
        </section>

        <section className="card stack">
          <h2>{t('Extra')}</h2>
          <label>
            {t('Bron')}
            <input value={draft.source ?? ''} onChange={(e) => set('source', e.target.value)} placeholder={t("bv. Boek 'Koken met Oma', p. 12 of een link")} />
          </label>
          {draft.image_url?.trim() && (
            <figure className="form-img">
              <img src={draft.image_url} alt="" />
              {draft.image_credit && <figcaption className="muted small">{creditText(draft.image_credit)}</figcaption>}
            </figure>
          )}
          {(draft.image_options?.length ?? 0) > 1 && (
            <div className="stack-sm">
              <span className="muted small">{t('Andere foto kiezen')}</span>
              <div className="photo-pick">
                {draft.image_options!.map((p) => (
                  <button
                    key={p.url}
                    type="button"
                    className={`photo-option${draft.image_url === p.url ? ' chosen' : ''}`}
                    aria-label={t('Kies deze foto')}
                    onClick={() => setDraft((d) => ({ ...d, image_url: p.url, image_credit: `${p.photographer} / Pexels` }))}
                  >
                    <img src={p.thumb} alt="" loading="lazy" />
                    <span className="photo-credit">{p.photographer}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <label>
            {t('Link naar foto (optioneel)')}
            <input type="url" value={draft.image_url ?? ''} onChange={(e) => setDraft((d) => ({ ...d, image_url: e.target.value, image_credit: null }))} placeholder="https://…" />
          </label>
        </section>
        {error && <p className="error">{error}</p>}
        <button className="primary full" disabled={busy || !draft.title.trim()}>{t('Opslaan')}</button>
      </form>
    </main>
  );
}
