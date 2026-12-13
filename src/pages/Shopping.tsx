import { GroupedListSkeleton } from '../components/Loading';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { addShoppingItem, deleteShoppingItems, listIngredients, listShopping, setChecked } from '../lib/api';
import { useHouseholdId } from '../lib/auth';
import { formatAmount, parseQuantity } from '../lib/quantity';
import { supabase } from '../lib/supabase';
import { type ShoppingItem } from '../lib/types';
import { categoryOrder, useCatalog } from '../lib/catalog';
import { useAsync } from '../lib/useAsync';
import { plural, t } from '../i18n';
import ShoppingBulk from '../components/ShoppingBulk';
import { matchItem, type KnownItem } from '../lib/suggest';
import { raadCategorie } from '../../supabase/functions/_shared/categorie';

interface Parsed { quantity: number | null; unit: string | null; name: string }

/** "2 kg aardappels" → hoeveelheid 2, eenheid kg, naam aardappels */
function parseLine(raw: string): Parsed | null {
  const text = raw.trim();
  const m = text.match(/^([\d.,/½¼¾⅓⅔ ]+)?\s*([a-zA-Z]{1,6}\s)?\s*(.+)$/);
  if (!m) return null;
  let quantity = m[1] ? parseQuantity(m[1]) : null;
  let unit: string | null = m[2]?.trim() ?? null;
  let name = m[3].trim();
  if (quantity == null) {
    unit = null;
    name = text;
  } else if (unit && !['g', 'kg', 'ml', 'dl', 'l', 'el', 'tl', 'stuk', 'stuks', 'blik', 'pak', 'bos', 'zak', 'fles'].includes(unit.toLowerCase())) {
    name = `${unit} ${name}`;
    unit = null;
  }
  if (quantity === 0) quantity = null;
  return { quantity, unit, name };
}

export default function Shopping() {
  const { categories } = useCatalog();
  const householdId = useHouseholdId();
  const { data: items, error, reload, setData } = useAsync(listShopping);
  const { data: ingredients } = useAsync(listIngredients);
  const [text, setText] = useState('');
  const [suggestion, setSuggestion] = useState<{ parsed: Parsed; item: KnownItem } | null>(null);
  // Afvinken in stappen: eerst vinkje + doorstrepen, dan dichtschuiven, dan onderaan verschijnen
  const [phase, setPhase] = useState<Record<string, 'checking' | 'leaving'>>({});
  const [arrived, setArrived] = useState<Set<string>>(new Set());
  const timers = useRef(new Map<string, number[]>());
  useEffect(() => () => timers.current.forEach((ts) => ts.forEach(clearTimeout)), []);

  // Live bijwerken als iemand anders in het huishouden iets afvinkt of toevoegt
  useEffect(() => {
    const ch = supabase
      .channel('shopping')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items' }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [reload]);

  // ---- Per recept: hoeveel ligt er al in het mandje? Tik op een recept om alleen die boodschappen te zien. ----
  const [titels, setTitels] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<string | null>(null);
  const receptIds = useMemo(() => [...new Set((items ?? []).flatMap((i) => i.recipe_ids ?? []))], [items]);
  useEffect(() => {
    const nieuw = receptIds.filter((id) => !(id in titels));
    if (!nieuw.length) return;
    supabase.from('recipes').select('id,title').in('id', nieuw).then(({ data }) => {
      if (!data) return;
      // Recepten die er niet meer zijn krijgen een lege titel en worden niet getoond
      setTitels((oud) => ({ ...oud, ...Object.fromEntries(nieuw.map((id) => [id, data.find((r) => r.id === id)?.title ?? ''])) }));
    });
  }, [receptIds, titels]);
  const voortgang = useMemo(
    () =>
      receptIds
        .filter((id) => titels[id])
        .map((id) => {
          const lijst = (items ?? []).filter((i) => i.recipe_ids?.includes(id));
          return { id, titel: titels[id], totaal: lijst.length, klaar: lijst.filter((i) => i.checked).length };
        }),
    [receptIds, titels, items],
  );
  useEffect(() => {
    if (filter && !receptIds.includes(filter)) setFilter(null);
  }, [filter, receptIds]);
  const zichtbaar = (i: ShoppingItem) => !filter || (i.recipe_ids ?? []).includes(filter);

  const groups = useMemo(() => {
    const open = (items ?? []).filter((i) => (!i.checked || phase[i.id]) && zichtbaar(i));
    const map = new Map<string, ShoppingItem[]>();
    for (const i of open) map.set(i.category, [...(map.get(i.category) ?? []), i]);
    return [...map.entries()].sort(([a], [b]) => categoryOrder(categories, a) - categoryOrder(categories, b));
  }, [items, phase, categories, filter]);
  const done = (items ?? []).filter((i) => i.checked && !phase[i.id] && zichtbaar(i));

  const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setPhaseFor(id: string, p: 'checking' | 'leaving' | null) {
    setPhase((ph) => {
      const next = { ...ph };
      if (p) next[id] = p;
      else delete next[id];
      return next;
    });
  }

  function markArrived(id: string) {
    setArrived((a) => new Set(a).add(id));
    setTimeout(() => setArrived((a) => {
      const n = new Set(a);
      n.delete(id);
      return n;
    }), 600);
  }

  async function toggle(item: ShoppingItem) {
    const id = item.id;
    const nowChecked = phase[id] ? false : !item.checked;
    timers.current.get(id)?.forEach(clearTimeout);
    timers.current.delete(id);
    setData((items ?? []).map((i) => (i.id === id ? { ...i, checked: nowChecked } : i)));

    if (nowChecked) {
      navigator.vibrate?.(10);
      setPhaseFor(id, 'checking');
      const delays = reduceMotion ? [0, 150] : [650, 1000];
      timers.current.set(id, [
        window.setTimeout(() => setPhaseFor(id, 'leaving'), delays[0]),
        window.setTimeout(() => {
          setPhaseFor(id, null);
          markArrived(id);
          timers.current.delete(id);
        }, delays[1]),
      ]);
    } else {
      setPhaseFor(id, null);
      if (!phase[id]) markArrived(id);
    }
    await setChecked(id, nowChecked);
  }

  // Afdeling schuift mee dicht als al haar items weggaan, en schuift open als ze terugkomen
  const groupClass = (list: ShoppingItem[]) =>
    list.every((i) => phase[i.id] === 'leaving') ? 'leaving' : list.every((i) => arrived.has(i.id)) ? 'arrived' : '';

  const rowClass = (i: ShoppingItem) =>
    [i.checked ? 'is-checked' : '', phase[i.id] === 'leaving' ? 'leaving' : '', arrived.has(i.id) ? 'arrived' : ''].join(' ');

  /** Wat de app weet: ingrediënten van het huishouden en wat er al op de lijst staat (met een echte afdeling). */
  const known = useMemo<KnownItem[]>(() => {
    const list: KnownItem[] = (ingredients ?? []).map((i) => ({ id: i.id, name: i.name, category: i.category }));
    const names = new Set(list.map((k) => k.name.toLowerCase()));
    for (const i of items ?? []) {
      if (!i.ingredient_id && i.category !== 'Overig' && !names.has(i.name.toLowerCase())) {
        names.add(i.name.toLowerCase());
        list.push({ id: null, name: i.name, category: i.category });
      }
    }
    return list;
  }, [ingredients, items]);

  async function put(p: Parsed, item: { id: string | null; name: string; category: string }) {
    const added = [...(items ?? [])];
    const before = added.length;
    await addShoppingItem(householdId, { ingredient_id: item.id, name: item.name, category: item.category, quantity: p.quantity, unit: p.unit }, added);
    added.slice(before).forEach((i) => markArrived(i.id));
    reload();
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const p = parseLine(text);
    if (!p) return;
    setText('');
    const m = matchItem(p.name, known, categories);
    if (m.kind === 'near') {
      setSuggestion({ parsed: p, item: m.item });
      return;
    }
    setSuggestion(null);
    if (m.kind === 'exact') await put(p, m.item);
    else await put(p, { id: null, name: p.name, category: m.category ?? 'Overig' });
  }

  /** Antwoord op "Bedoel je …?": ja = het bekende ingrediënt, nee = zoals getypt (met een geraden afdeling). */
  async function answer(yes: boolean) {
    if (!suggestion) return;
    const { parsed, item } = suggestion;
    setSuggestion(null);
    if (yes) await put(parsed, item);
    else await put(parsed, { id: null, name: parsed.name, category: raadCategorie(parsed.name, categories) ?? 'Overig' });
  }

  return (
    <main className="page">
      <header className="row between">
        <h1>{t('Boodschappen')}</h1>
        {(items?.length ?? 0) > 0 && (
          <button
            className="link danger-link"
            aria-label={t('Boodschappenlijst leegmaken')}
            onClick={async () => {
              if (!confirm(plural(items!.length, 'De hele boodschappenlijst leegmaken ({n} item)? Dit geldt voor iedereen in je huishouden.', 'De hele boodschappenlijst leegmaken ({n} items)? Dit geldt voor iedereen in je huishouden.'))) return;
              await deleteShoppingItems(items!.map((i) => i.id));
              reload();
            }}
          >
            <Trash2 size={20} /> <span className="label-wide">{t('Leegmaken')}</span>
          </button>
        )}
      </header>
      <form className="row" onSubmit={add}>
        <input className="grow" list="shop-ingredients" placeholder={t('bv. 2 kg aardappels')} value={text} onChange={(e) => setText(e.target.value)} />
        <datalist id="shop-ingredients">
          {ingredients?.map((i) => <option key={i.id} value={i.name} />)}
        </datalist>
        <button className="primary" disabled={!text.trim()} aria-label={t('Toevoegen')}><Plus size={20} /></button>
      </form>
      {suggestion && (
        <div className="card suggest-bar" role="status">
          <span>{t('Bedoel je {naam}?', { naam: suggestion.item.name })}</span>
          <div className="row">
            <button className="primary" onClick={() => answer(true)}>{t('Ja, {naam}', { naam: suggestion.item.name })}</button>
            <button onClick={() => answer(false)}>{t('Nee, "{tekst}"', { tekst: suggestion.parsed.name })}</button>
          </div>
        </div>
      )}
      <ShoppingBulk householdId={householdId} onAdded={reload} />
      {voortgang.length > 0 && (
        <section className="recept-voortgang" aria-label={t('Recepten op de lijst')}>
          <h3 className="cat">{t('Recepten op de lijst')}</h3>
          <div className="voortgang-strook">
            {voortgang.map((r) => {
              const alles = r.klaar === r.totaal;
              return (
                <button
                  key={r.id}
                  className={`voortgang${filter === r.id ? ' actief' : ''}${alles ? ' alles' : ''}`}
                  aria-pressed={filter === r.id}
                  onClick={() => setFilter(filter === r.id ? null : r.id)}
                >
                  <span className="voortgang-titel">{r.titel}</span>
                  <span className="voortgang-balk" aria-hidden="true">
                    <span style={{ width: `${Math.round((r.klaar / r.totaal) * 100)}%` }} />
                  </span>
                  <span className="voortgang-tekst">
                    {alles ? <><Check size={14} /> {t('Alles in het mandje')}</> : t('{klaar} van {totaal} in het mandje', { klaar: r.klaar, totaal: r.totaal })}
                  </span>
                </button>
              );
            })}
          </div>
          {filter && (
            <p className="muted small voortgang-filter">
              {t('Je ziet alleen de boodschappen voor "{titel}".', { titel: titels[filter] })}{' '}
              <button className="link" onClick={() => setFilter(null)}>{t('Alles tonen')}</button>
            </p>
          )}
        </section>
      )}
      {error && <p className="error">{error}</p>}
      {items == null && !error && <GroupedListSkeleton />}
      {items?.length === 0 && <p className="muted">{t('De lijst is leeg. Voeg iets toe of zet een recept op de lijst.')}</p>}

      {groups.map(([cat, list]) => (
        <section key={cat} className={`shop-group ${groupClass(list)}`}>
          <div className="li-inner">
          <h3 className="cat">{cat}</h3>
          <ul className="list">
            {list.map((i) => (
              <li key={i.id} className={rowClass(i)}>
                <div className="li-inner">
                  <label className="check">
                    <input type="checkbox" checked={i.checked} onChange={() => toggle(i)} />
                    <span className="grow"><span className="name">{i.name}</span></span>
                    <span className="muted">{formatAmount(i.quantity, i.unit)}</span>
                  </label>
                </div>
              </li>
            ))}
          </ul>
          </div>
        </section>
      ))}

      {done.length > 0 && (
        <section>
          <div className="row between">
            <h3 className="cat">{t('In het mandje ({n})', { n: done.length })}</h3>
            <button
              className="link"
              onClick={async () => {
                await deleteShoppingItems(done.map((d) => d.id));
                reload();
              }}
            >
              {t('Wissen')}
            </button>
          </div>
          <ul className="list done">
            {done.map((i) => (
              <li key={i.id} className={rowClass(i)}>
                <div className="li-inner">
                  <label className="check">
                    <input type="checkbox" checked onChange={() => toggle(i)} />
                    <span className="grow"><span className="name">{i.name}</span></span>
                    <span className="muted">{formatAmount(i.quantity, i.unit)}</span>
                  </label>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
