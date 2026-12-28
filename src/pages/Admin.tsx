import { useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  ArrowDown, ArrowLeft, ArrowUp, BarChart3, Check, ChevronRight, Copy, Flag, GraduationCap, Home, ListOrdered, Plus, RotateCcw, Trash2,
} from 'lucide-react';
import { useCatalog } from '../lib/catalog';
import { useAsync } from '../lib/useAsync';
import {
  addItem, deleteCategory, deleteLesson, deleteUnit, listLessons, listReports, renameItem, reorder,
  reportsAsText, saveLesson, setReportStatus,
  type CatalogList, type ChatReport, type ChefLesson,
} from '../lib/admin';
import { t } from '../i18n';
import { Gebruik } from './beheer/Gebruik';
import { Huishoudens } from './beheer/Huishoudens';
import { HuishoudenDetail } from './beheer/HuishoudenDetail';

/** Beheer van systeembrede zaken, opgedeeld in losse onderdelen. Alleen voor beheerders; de database controleert het nogmaals. */
export default function Admin() {
  const { standaard: categories, units, isAdmin, loaded } = useCatalog();
  const { deel, id } = useParams();
  if (!loaded) return <main className="page center">{t('Laden…')}</main>;
  if (!isAdmin) return <Navigate to="/instellingen" replace />;

  const delen = [
    { id: 'gebruik', icon: <BarChart3 size={18} />, titel: t('Gebruik'), uitleg: t("Unieke gebruikers, pagina's en functies") },
    { id: 'huishoudens', icon: <Home size={18} />, titel: t('Huishoudens en abonnementen'), uitleg: t('Zoeken, abonnement wijzigen, verwijderen') },
    { id: 'meldingen', icon: <Flag size={18} />, titel: t('Chat-meldingen'), uitleg: t('Gemelde gesprekken met Chefke') },
    { id: 'lessen', icon: <GraduationCap size={18} />, titel: t('Lessen voor Chef'), uitleg: t('Wat Chefke onthoudt voor iedereen') },
    { id: 'lijsten', icon: <ListOrdered size={18} />, titel: t('Afdelingen en eenheden'), uitleg: t('Lijsten voor alle huishoudens') },
  ];
  const huidig = delen.find((d) => d.id === deel);

  if (deel === 'huishoudens' && id) return <main className="page"><HuishoudenDetail id={id} /></main>;

  if (!huidig) {
    return (
      <main className="page">
        <h1>{t('Beheer')}</h1>
        <ul className="list beheer-menu">
          {delen.map((d) => (
            <li key={d.id}>
              <Link className="list-link" to={`/beheer/${d.id}`}>
                <span className="link-title">{d.icon} <span>{d.titel}<span className="muted small link-uitleg">{d.uitleg}</span></span></span>
                <ChevronRight size={18} className="muted" />
              </Link>
            </li>
          ))}
        </ul>
      </main>
    );
  }

  return (
    <main className="page">
      <Link to="/beheer" className="back-link"><ArrowLeft size={18} /> {t('Beheer')}</Link>
      <h1>{huidig.titel}</h1>
      {deel === 'gebruik' && <Gebruik />}
      {deel === 'huishoudens' && <Huishoudens />}
      {deel === 'meldingen' && <Reports />}
      {deel === 'lessen' && <Lessons />}
      {deel === 'lijsten' && (
        <>
          <p className="muted">{t('Deze lijsten gelden voor alle huishoudens. Hernoemen werkt meteen door in alle ingrediënten en boodschappenlijsten.')}</p>
          <ListEditor list="categories" title={t('Categorieën (afdelingen)')} items={categories} />
          <ListEditor list="units" title={t('Eenheden')} items={units.filter(Boolean)} />
        </>
      )}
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
