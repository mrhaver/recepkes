import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { namenVan, REST, type Afdeling } from '../../supabase/functions/_shared/afdelingen';
import { bewaarIndeling, loadCatalog, useCatalog } from '../lib/catalog';
import { t } from '../i18n';

/** Welke afdelingen en in welke volgorde: die van Recepkes of eigen. Geldt voor het hele huishouden. */
export default function Afdelingen() {
  const navigate = useNavigate();
  const { standaard, indeling, loaded } = useCatalog();
  const [nieuw, setNieuw] = useState('');
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  useEffect(() => {
    loadCatalog().catch(() => {});
  }, []);

  async function bewaar(eigen: boolean, lijst: Afdeling[], hernoem?: [string, string]) {
    setBezig(true);
    setFout(null);
    try {
      await bewaarIndeling({ eigen, lijst }, hernoem);
      return true;
    } catch (e) {
      setFout((e as Error).message);
      return false;
    } finally {
      setBezig(false);
    }
  }

  const { eigen, lijst } = indeling;
  // Eerste keer eigen: beginnen met een kopie van de Recepkes-lijst
  const beginLijst = () => (lijst.length ? lijst : namenVan(indeling, standaard).map((naam) => ({ naam, bron: naam })));

  function verplaats(i: number, stap: -1 | 1) {
    const kopie = [...lijst];
    [kopie[i], kopie[i + stap]] = [kopie[i + stap], kopie[i]];
    bewaar(true, kopie);
  }

  async function voegToe(e: FormEvent) {
    e.preventDefault();
    const naam = nieuw.trim();
    if (!naam) return;
    const rest = lijst.findIndex((a) => a.naam === REST);
    const kopie = [...lijst];
    kopie.splice(rest === -1 ? kopie.length : rest, 0, { naam, bron: null });
    if (await bewaar(true, kopie)) setNieuw('');
  }

  return (
    <main className="page">
      <header className="row between">
        <button className="link" onClick={() => navigate(-1)}>
          <ChevronLeft size={20} /> {t('Terug')}
        </button>
      </header>
      <h1>{t('Afdelingen')}</h1>
      <p className="muted">{t('Zo wordt je boodschappenlijst ingedeeld. Dit geldt voor je hele huishouden.')}</p>
      <div className="segment">
        <button type="button" className={eigen ? '' : 'actief'} aria-pressed={!eigen} disabled={bezig || !loaded} onClick={() => bewaar(false, lijst)}>{t('Van Recepkes')}</button>
        <button type="button" className={eigen ? 'actief' : ''} aria-pressed={eigen} disabled={bezig || !loaded} onClick={() => bewaar(true, beginLijst())}>{t('Eigen')}</button>
      </div>
      {fout && <p className="error">{fout}</p>}
      {!eigen ? (
        <ul className="list">
          {standaard.map((c) => <li key={c}><span className="afdeling-rij">{c}</span></li>)}
        </ul>
      ) : (
        <>
          <ul className="list">
            {lijst.map((a, i) => (
              <li key={a.naam}>
                <div className="afdeling-rij">
                  {a.naam === REST ? (
                    <span className="grow">{a.naam}</span>
                  ) : (
                    <input className="grow" defaultValue={a.naam} maxLength={40} aria-label={t('Naam van de afdeling')}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      onBlur={async (e) => {
                        const veld = e.currentTarget;
                        const naam = veld.value.trim();
                        if (!naam || naam === a.naam) return void (veld.value = a.naam);
                        if (!(await bewaar(true, lijst.map((x, j) => (j === i ? { ...x, naam } : x)), [a.naam, naam]))) veld.value = a.naam;
                      }} />
                  )}
                  <button type="button" className="icon" disabled={bezig || i === 0} onClick={() => verplaats(i, -1)} aria-label={t('{naam} omhoog', { naam: a.naam })}><ArrowUp size={18} /></button>
                  <button type="button" className="icon" disabled={bezig || i === lijst.length - 1} onClick={() => verplaats(i, 1)} aria-label={t('{naam} omlaag', { naam: a.naam })}><ArrowDown size={18} /></button>
                  <button type="button" className="icon" disabled={bezig || a.naam === REST} aria-label={t('{naam} weghalen', { naam: a.naam })}
                    onClick={() => confirm(t('"{naam}" weghalen? Wat erin zat staat dan onder Overig.', { naam: a.naam })) && bewaar(true, lijst.filter((_, j) => j !== i))}>
                    <Trash2 size={18} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <form className="row afdeling-nieuw" onSubmit={voegToe}>
            <input className="grow" value={nieuw} onChange={(e) => setNieuw(e.target.value)} placeholder={t('Nieuwe afdeling')} maxLength={40} />
            <button className="primary" disabled={bezig || !nieuw.trim()} aria-label={t('Toevoegen')}><Plus size={18} /></button>
          </form>
          <p className="muted small">{t('Zet een product in een andere afdeling met het potlood op je boodschappenlijst.')}</p>
        </>
      )}
    </main>
  );
}
