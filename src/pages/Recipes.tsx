import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpDown, ChefHat, Lock, Plus, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { toonCijfer } from '../components/Beoordeling';
import { listRecipes } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import {
  aantalFilters, filterRecepten, GEEN_FILTERS, labelTelling, sorteerRecepten,
  type CijferFilter, type Filters, type Sortering,
} from '../lib/receptfilter';
import { plural, t } from '../i18n';
import { RecipeListSkeleton } from '../components/Loading';

const SORTERING = 'recepkes-recepten-sortering';
const FILTERS = 'recepkes-recepten-filters';
/** Zoveel labels staan als knop boven de lijst; de rest zit in het filterpaneel (met zoeken). */
const SNELLE_LABELS = 6;

function lees<T>(opslag: Storage, sleutel: string, standaard: T): T {
  try {
    const w = opslag.getItem(sleutel);
    return w ? { ...standaard, ...JSON.parse(w) } : standaard;
  } catch {
    return standaard;
  }
}

export default function Recipes() {
  const { data: recipes, error, loading } = useAsync(listRecipes);
  // Filters blijven bewaard zolang de app open is (terug uit een recept = zelfde lijst), sorteren ook daarna
  const [f, setF] = useState<Filters>(() => lees(sessionStorage, FILTERS, GEEN_FILTERS));
  const [sortering, setSortering] = useState<Sortering>(() => lees(localStorage, SORTERING, { s: 'naam' as Sortering }).s);
  const [paneel, setPaneel] = useState(false);

  useEffect(() => {
    try { sessionStorage.setItem(FILTERS, JSON.stringify(f)); } catch { /* geen opslag */ }
  }, [f]);
  useEffect(() => {
    try { localStorage.setItem(SORTERING, JSON.stringify({ s: sortering })); } catch { /* geen opslag */ }
  }, [sortering]);

  const alle = recipes ?? [];
  const opSlot = alle.filter((r) => r.op_slot).length;
  const alleLabels = useMemo(() => labelTelling(alle), [alle]);
  // Labels die niet meer bestaan (geen recept heeft ze nog) stilletjes negeren
  const actieveLabels = f.labels.filter((l) => alleLabels.some((x) => x.label === l));
  const filters = { ...f, labels: actieveLabels };
  const lijst = useMemo(() => sorteerRecepten(filterRecepten(alle, filters), sortering),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alle, f, sortering, alleLabels]);
  // Alleen labels tonen die in de huidige resultaten voorkomen: een label dat 0 recepten oplevert heeft geen zin
  const labels = useMemo(() => labelTelling(lijst), [lijst]);
  const aantal = aantalFilters(filters);
  const snel = labels.filter((l) => !actieveLabels.includes(l.label)).slice(0, SNELLE_LABELS);
  const meer = Math.max(0, labels.length - actieveLabels.length - snel.length);

  const zetLabel = (l: string) =>
    setF((x) => ({ ...x, labels: x.labels.includes(l) ? x.labels.filter((y) => y !== l) : [...x.labels, l] }));

  return (
    <main className="page">
      <header className="row between">
        <h1>{t('Recepten')}</h1>
        <Link className="button primary" to="/recepten/nieuw"><Plus size={18} /> {t('Nieuw')}</Link>
      </header>
      <div className="search-wrap">
        <Search size={18} />
        <input
          type="search"
          className="search"
          placeholder={t('Zoek op naam of ingrediënt, bv. kip paprika')}
          value={f.zoek}
          onChange={(e) => setF({ ...f, zoek: e.target.value })}
        />
      </div>

      {alle.length > 0 && (
        <div className="row lijst-knoppen">
          <label className="sorteer-keuze">
            <ArrowUpDown size={16} />
            <select value={sortering} onChange={(e) => setSortering(e.target.value as Sortering)} aria-label={t('Sorteren')}>
              <option value="naam">{t('A tot Z')}</option>
              <option value="nieuw">{t('Laatst toegevoegd')}</option>
              <option value="cijfer">{t('Hoogste cijfer')}</option>
              <option value="tijd">{t('Snelst klaar')}</option>
            </select>
          </label>
          <button className={aantal ? 'filter-knop actief' : 'filter-knop'} onClick={() => setPaneel(true)}>
            <SlidersHorizontal size={16} /> {t('Filters')}
            {aantal > 0 && <span className="bolletje">{aantal}</span>}
          </button>
        </div>
      )}

      {(labels.length > 0 || aantal > 0) && alle.length > 0 && (
        <div className="chips">
          {actieveLabels.map((l) => (
            <button key={l} className="chip active" onClick={() => zetLabel(l)} aria-label={t('Label {label} weghalen', { label: l })}>
              {l} <X size={14} />
            </button>
          ))}
          {f.cijfer != null && (
            <button className="chip active" onClick={() => setF({ ...f, cijfer: null })}>
              {f.cijfer === 'geen' ? t('Nog geen cijfer') : t('{n} of hoger', { n: f.cijfer })} <X size={14} />
            </button>
          )}
          {f.maxMinuten != null && (
            <button className="chip active" onClick={() => setF({ ...f, maxMinuten: null })}>
              {t('Hooguit {n} min', { n: f.maxMinuten })} <X size={14} />
            </button>
          )}
          {snel.map((l) => (
            <button key={l.label} className="chip" onClick={() => zetLabel(l.label)}>{l.label}</button>
          ))}
          {meer > 0 && (
            <button className="chip meer-labels" onClick={() => setPaneel(true)}>{t('+{n} labels', { n: meer })}</button>
          )}
        </div>
      )}

      {aantal + (f.zoek.trim() ? 1 : 0) > 0 && alle.length > 0 && (
        <p className="muted small resultaat-regel">
          {t('{n} van {totaal} recepten', { n: lijst.length, totaal: alle.length })}
          {' · '}
          <button className="link" onClick={() => setF(GEEN_FILTERS)}>{t('Alles wissen')}</button>
        </p>
      )}

      {opSlot > 0 && (
        <p className="notice">
          <Lock size={14} /> {plural(opSlot, '{n} recept zit op slot met je huidige abonnement. Je oudste recepten blijven open.', '{n} recepten zitten op slot met je huidige abonnement. Je oudste recepten blijven open.')}{' '}
          <Link to="/abonnement">{t('Bekijk abonnementen')}</Link>
        </p>
      )}
      {loading && <RecipeListSkeleton />}
      {error && <p className="error">{error}</p>}
      {!loading && recipes?.length === 0 && (
        <div className="empty">
          <p>{t('Nog geen recepten.')}</p>
          <Link className="button primary" to="/recepten/nieuw"><Plus size={18} /> {t('Voeg je eerste recept toe')}</Link>
        </div>
      )}
      <ul className="recipe-list">
        {lijst.map((r, idx) => (
          <li key={r.id} className="stagger" style={{ '--i': Math.min(idx, 12) } as CSSProperties}>
            <Link to={`/recepten/${r.id}`} className={`recipe-card${r.op_slot ? ' op-slot' : ''}`}>
              {r.image_url ? <img src={r.image_url} alt="" loading="lazy" /> : <div className="thumb"><ChefHat size={28} /></div>}
              <div>
                <strong>{r.op_slot && <Lock size={14} aria-label={t('Op slot')} />} {r.title}</strong>
                <span className="muted small">
                  {t('{n} pers.', { n: r.servings })}{r.prep_minutes ? ` · ${t('{n} min', { n: r.prep_minutes })}` : ''}
                  {r.tags.length ? ` · ${r.tags.join(', ')}` : ''}
                  {r.cijfer != null && <> · <span className="cijfer-label" aria-label={t('Cijfer {n}', { n: toonCijfer(r.cijfer) })}><Star size={12} fill="currentColor" /> {toonCijfer(r.cijfer)}</span></>}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {alle.length > 0 && lijst.length === 0 && <p className="muted">{t('Geen recepten gevonden.')}</p>}

      {paneel && (
        <FilterPaneel
          f={filters}
          labels={labels}
          aantalResultaten={lijst.length}
          onChange={setF}
          onSluit={() => setPaneel(false)}
        />
      )}
    </main>
  );
}

const CIJFERS: { w: CijferFilter; label: () => string }[] = [
  { w: null, label: () => t('Alle') },
  { w: 6, label: () => t('{n}+', { n: 6 }) },
  { w: 7, label: () => t('{n}+', { n: 7 }) },
  { w: 8, label: () => t('{n}+', { n: 8 }) },
  { w: 'geen', label: () => t('Nog geen cijfer') },
];
const TIJDEN: (number | null)[] = [null, 20, 30, 45, 60];

function FilterPaneel({ f, labels, aantalResultaten, onChange, onSluit }: {
  f: Filters;
  labels: { label: string; aantal: number }[];
  aantalResultaten: number;
  onChange: (f: Filters) => void;
  onSluit: () => void;
}) {
  const [zoekLabel, setZoekLabel] = useState('');
  // Gekozen labels altijd tonen (om ze weer uit te zetten), de rest alleen als ze nog recepten opleveren
  const zichtbaar = [...f.labels.filter((l) => !labels.some((x) => x.label === l)).map((label) => ({ label, aantal: 0 })), ...labels];
  const gevonden = zichtbaar.filter((l) => l.label.toLowerCase().includes(zoekLabel.trim().toLowerCase()));
  const zetLabel = (l: string) => onChange({ ...f, labels: f.labels.includes(l) ? f.labels.filter((y) => y !== l) : [...f.labels, l] });

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="filter-titel" onClick={onSluit}>
      <div className="sheet filter-paneel" onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2 id="filter-titel">{t('Filters')}</h2>
          <button className="icon" onClick={onSluit} aria-label={t('Sluiten')}><X size={22} /></button>
        </div>

        <h3>{t('Cijfer van jullie huishouden')}</h3>
        <div className="chips wrap">
          {CIJFERS.map((c) => (
            <button key={String(c.w)} className={f.cijfer === c.w ? 'chip active' : 'chip'} onClick={() => onChange({ ...f, cijfer: c.w })}>{c.label()}</button>
          ))}
        </div>

        <h3>{t('Bereidingstijd')}</h3>
        <div className="chips wrap">
          {TIJDEN.map((m) => (
            <button key={String(m)} className={f.maxMinuten === m ? 'chip active' : 'chip'} onClick={() => onChange({ ...f, maxMinuten: m })}>
              {m == null ? t('Alle') : t('Hooguit {n} min', { n: m })}
            </button>
          ))}
        </div>

        {zichtbaar.length > 0 && (
          <>
            <h3>{t('Labels')} <span className="muted small">{t('(recepten met al deze labels)')}</span></h3>
            {zichtbaar.length > 8 && (
              <div className="search-wrap">
                <Search size={18} />
                <input type="search" className="search" value={zoekLabel} onChange={(e) => setZoekLabel(e.target.value)} placeholder={t('Zoek een label')} aria-label={t('Zoek een label')} />
              </div>
            )}
            <div className="chips wrap labels-lijst">
              {gevonden.map((l) => (
                <button key={l.label} className={f.labels.includes(l.label) ? 'chip active' : 'chip'} onClick={() => zetLabel(l.label)}>
                  {l.label} <span className="chip-aantal">{l.aantal}</span>
                </button>
              ))}
              {!gevonden.length && <p className="muted small">{t('Geen label gevonden.')}</p>}
            </div>
          </>
        )}

        <div className="row knoppen">
          <button onClick={() => onChange({ ...GEEN_FILTERS, zoek: f.zoek })} disabled={!aantalFilters(f)}>{t('Wissen')}</button>
          <button className="primary grow" onClick={onSluit}>{plural(aantalResultaten, 'Toon {n} recept', 'Toon {n} recepten')}</button>
        </div>
      </div>
    </div>
  );
}
