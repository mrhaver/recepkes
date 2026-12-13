import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Check, Copy, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useCatalog } from '../lib/catalog';
import { useAsync } from '../lib/useAsync';
import {
  addItem, deleteCategory, deleteHousehold, deleteLesson, deleteUnit, listHouseholds, listLessons, listPlans, listReports, renameItem, reorder,
  reportsAsText, saveLesson, setPlan, setReportStatus,
  type AdminHousehold, type CatalogList, type ChatReport, type ChefLesson, type Plan,
} from '../lib/admin';
import { t } from '../i18n';

/** Beheer van systeembrede zaken. Alleen zichtbaar voor beheerders; de database controleert het nogmaals. */
export default function Admin() {
  const { categories, units, isAdmin, loaded } = useCatalog();
  if (!loaded) return <main className="page center">{t('Laden…')}</main>;
  if (!isAdmin) return <Navigate to="/instellingen" replace />;
  return (
    <main className="page">
      <h1>{t('Beheer')}</h1>
      <p className="muted">{t('Deze lijsten gelden voor alle huishoudens. Hernoemen werkt meteen door in alle ingrediënten en boodschappenlijsten.')}</p>
      <Reports />
      <Lessons />
      <ListEditor list="categories" title={t('Categorieën (afdelingen)')} items={categories} />
      <ListEditor list="units" title={t('Eenheden')} items={units.filter(Boolean)} />
      <Households />
    </main>
  );
}

function ListEditor({ list, title, items }: { list: CatalogList; title: string; items: string[] }) {
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function move(index: number, delta: number) {
    const next = [...items];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    return run(() => reorder(list, next));
  }

  function remove(name: string) {
    if (list === 'units') {
      if (!confirm(t('"{name}" weghalen? Recepten die deze eenheid al gebruiken, houden hem.', { name }))) return;
      return run(() => deleteUnit(name));
    }
    const target = items.includes('Overig') && name !== 'Overig' ? 'Overig' : items.find((c) => c !== name);
    if (!target) return;
    if (!confirm(t('"{name}" weghalen? Ingrediënten in deze categorie gaan naar "{target}".', { name, target }))) return;
    return run(() => deleteCategory(name, target));
  }

  function add(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    return run(async () => {
      await addItem(list, newName, items.length + 1);
      setNewName('');
    });
  }

  return (
    <section className="card stack">
      <h2>{title}</h2>
      <ul className="plain admin-list">
        {items.map((name, i) => (
          <li key={name} className="row">
            <NameInput
              value={name}
              disabled={busy}
              onSave={(v) => run(() => renameItem(list, name, v))}
            />
            <button className="icon" disabled={busy || i === 0} aria-label={t('Omhoog')} onClick={() => move(i, -1)}><ArrowUp size={18} /></button>
            <button className="icon" disabled={busy || i === items.length - 1} aria-label={t('Omlaag')} onClick={() => move(i, 1)}><ArrowDown size={18} /></button>
            <button className="icon" disabled={busy || items.length < 2} aria-label={t('Verwijderen')} onClick={() => remove(name)}><Trash2 size={18} /></button>
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={add}>
        <input className="grow" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('Nieuwe naam')} aria-label={t('Nieuwe naam')} />
        <button disabled={busy || !newName.trim()}><Plus size={18} /> {t('Toevoegen')}</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

/** Naam bewerken; opslaan bij Enter of als je het veld verlaat. */
function NameInput({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (v: string) => void }) {
  const [text, setText] = useState(value);
  const save = () => {
    const v = text.trim();
    if (!v) setText(value);
    else if (v !== value) onSave(v);
  };
  return (
    <input
      className="grow"
      value={text}
      disabled={disabled}
      aria-label={t('Naam')}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setText(value);
      }}
    />
  );
}

function Households() {
  const { data, error, reload } = useAsync<[AdminHousehold[], Plan[]]>(() => Promise.all([listHouseholds(), listPlans()]));
  const [msg, setMsg] = useState<string | null>(null);

  async function changePlan(h: AdminHousehold, plan: string) {
    setMsg(null);
    try {
      await setPlan(h.id, plan);
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function remove(h: AdminHousehold) {
    const vraag = t('Huishouden "{name}" helemaal verwijderen? Dat gaat niet terug: {members} leden raken het kwijt, met {recipes} recepten, de boodschappen en het weekmenu. De leden krijgen een bericht als ze de app weer openen.',
      { name: h.name, members: h.members, recipes: h.recipes });
    if (!confirm(vraag)) return;
    setMsg(null);
    try {
      await deleteHousehold(h.id);
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <section className="card stack">
      <h2>{t('Huishoudens en abonnementen')}</h2>
      {error && <p className="error">{error}</p>}
      {msg && <p className="error">{msg}</p>}
      {!data && !error && <p className="muted">{t('Laden…')}</p>}
      <ul className="plain admin-list">
        {data?.[0].map((h) => (
          <li key={h.id} className="row between">
            <div className="grow">
              <strong>{h.name}</strong>
              <div className="muted small">
                {t('{members} leden · {recipes} recepten · {ai} keer ingelezen door Chefke vandaag', { members: h.members, recipes: h.recipes, ai: h.ai_today })}
              </div>
            </div>
            <select className="small" value={h.plan} onChange={(e) => changePlan(h, e.target.value)} aria-label={t('Abonnement')}>
              {data[1].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button className="icon danger" title={t('Huishouden verwijderen')} aria-label={t('Huishouden "{name}" verwijderen', { name: h.name })}
              onClick={() => remove(h)}>
              <Trash2 size={18} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Reports() {
  const [status, setStatus] = useState<'open' | 'afgehandeld'>('open');
  const { data, error, reload } = useAsync<ChatReport[]>(() => listReports(status), [status]);
  const [copied, setCopied] = useState(false);

  async function toggle(r: ChatReport) {
    await setReportStatus(r.id, r.status === 'open' ? 'afgehandeld' : 'open');
    reload();
  }

  async function copyAll() {
    await navigator.clipboard.writeText(reportsAsText(data ?? []));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="card stack">
      <div className="row between">
        <h2>{t('Chat-meldingen')}</h2>
        <select className="small inline-select" value={status} onChange={(e) => setStatus(e.target.value as 'open' | 'afgehandeld')} aria-label={t('Status')}>
          <option value="open">{t('Open')}</option>
          <option value="afgehandeld">{t('Afgehandeld')}</option>
        </select>
      </div>
      <p className="muted small">{t('Gesprekken waarin Chef niet verder kon. Kopieer ze en plak ze in een gesprek met Claude, of schrijf zelf een les hieronder.')}</p>
      {error && <p className="error">{error}</p>}
      {data?.length === 0 && <p className="muted">{t('Geen meldingen.')}</p>}
      {!!data?.length && (
        <button onClick={copyAll}>{copied ? <><Check size={18} /> {t('Gekopieerd')}</> : <><Copy size={18} /> {t('Alles kopiëren')}</>}</button>
      )}
      {data?.map((r) => (
        <div key={r.id} className="report">
          <div className="row between">
            <span className="muted small">
              {new Date(r.created_at).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' })} · {r.source === 'ai' ? t('gemeld door Chef') : t('gemeld door gebruiker')}
            </span>
            <button className="link small" onClick={() => toggle(r)}>
              {r.status === 'open' ? <><Check size={16} /> {t('Afgehandeld')}</> : <><RotateCcw size={16} /> {t('Heropenen')}</>}
            </button>
          </div>
          {r.reason && <strong>{r.reason}</strong>}
          <details>
            <summary className="small">{t('Gesprek bekijken')}</summary>
            <div className="report-log">
              {r.messages.map((m, i) => (
                <div key={i}><b>{m.role === 'user' ? t('Gebruiker') : t('Chef')}:</b> {m.text}</div>
              ))}
            </div>
          </details>
        </div>
      ))}
    </section>
  );
}

function Lessons() {
  const { data, error, reload } = useAsync<ChefLesson[]>(listLessons);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setMsg(null);
    try {
      await fn();
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <section className="card stack">
      <h2>{t('Lessen voor Chef')}</h2>
      <p className="muted small">{t('Korte instructies die Chef bij elk gesprek meekrijgt, bv. "Als iemand vraagt naar calorieën: zeg dat de app dat nog niet bijhoudt." Wijzigingen werken meteen.')}</p>
      {error && <p className="error">{error}</p>}
      {msg && <p className="error">{msg}</p>}
      <ul className="plain admin-list">
        {data?.map((l) => (
          <li key={l.id} className="row top">
            <input type="checkbox" checked={l.active} aria-label={t('Actief')} onChange={() => run(() => saveLesson({ ...l, active: !l.active }))} />
            <LessonText lesson={l} onSave={(v) => run(() => saveLesson({ ...l, text: v }))} />
            <button className="icon" aria-label={t('Verwijderen')} onClick={() => confirm(t('Deze les verwijderen?')) && run(() => deleteLesson(l.id))}><Trash2 size={18} /></button>
          </li>
        ))}
      </ul>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run(async () => { await saveLesson({ text }); setText(''); }); }}>
        <textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Nieuwe les…')} aria-label={t('Nieuwe les')} />
        <button disabled={!text.trim()}><Plus size={18} /> {t('Les toevoegen')}</button>
      </form>
    </section>
  );
}

function LessonText({ lesson, onSave }: { lesson: ChefLesson; onSave: (v: string) => void }) {
  const [text, setText] = useState(lesson.text);
  return (
    <textarea
      className="grow"
      rows={2}
      maxLength={500}
      value={text}
      aria-label={t('Les')}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { const v = text.trim(); if (!v) setText(lesson.text); else if (v !== lesson.text) onSave(v); }}
    />
  );
}
