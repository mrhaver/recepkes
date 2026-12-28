import { useRef, useState } from 'react';
import { Camera, Lightbulb, ReceiptEuro, Trash2, X } from 'lucide-react';
import {
  laatstePeriodes, perGroep, periodeSleutel, rond, type Bon, type Groep, type Periode, type Tip,
} from '../../supabase/functions/_shared/uitgaven';
import { bespaarTips, bewaarBon, leesBonnen, scanBon, verwijderBon } from '../lib/uitgaven';
import { useHouseholdId } from '../lib/auth';
import { useAsync } from '../lib/useAsync';
import { toISODate } from '../lib/dates';
import { getLang, t } from '../i18n';

const euro = (n: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(n);
const AANTAL: Record<Periode, number> = { week: 8, maand: 12, jaar: 4 };

function periodeNaam(sleutel: string, periode: Periode, kort = false): string {
  if (periode === 'jaar') return sleutel;
  const d = new Date(`${sleutel}${periode === 'maand' ? '-01' : ''}T12:00:00`);
  const taal = getLang() === 'nl' ? 'nl-NL' : 'nl';
  if (periode === 'maand') return d.toLocaleDateString(taal, kort ? { month: 'narrow' } : { month: 'long', year: 'numeric' });
  const datum = d.toLocaleDateString(taal, { day: 'numeric', month: kort ? 'numeric' : 'long' });
  return kort ? datum : t('Week van {datum}', { datum });
}

export default function Uitgaven() {
  const householdId = useHouseholdId();
  const { data: bonnen, error, reload } = useAsync(() => leesBonnen(householdId), [householdId]);
  const vandaag = toISODate(new Date());
  const [periode, setPeriode] = useState<Periode>('maand');
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [groep, setGroep] = useState<Groep>('product');
  const [alles, setAlles] = useState(false);
  const [concept, setConcept] = useState<Bon | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const bestand = useRef<HTMLInputElement>(null);

  async function doe(actie: () => Promise<void>) {
    setBezig(true);
    setFout(null);
    try {
      await actie();
    } catch (e) {
      setFout((e as Error).message);
    } finally {
      setBezig(false);
    }
  }

  function kies(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (bestand.current) bestand.current.value = '';
    if (files.length) doe(async () => setConcept(await scanBon(files)));
  }

  const sleutels = laatstePeriodes(vandaag, periode, AANTAL[periode]);
  const huidig = gekozen && sleutels.includes(gekozen) ? gekozen : sleutels[sleutels.length - 1];
  const totalen = sleutels.map((s) => rond((bonnen ?? []).filter((b) => periodeSleutel(b.datum, periode) === s).reduce((n, b) => n + b.totaal, 0)));
  const hoogste = Math.max(...totalen, 1);
  const inPeriode = (bonnen ?? []).filter((b) => periodeSleutel(b.datum, periode) === huidig);
  const groepen = perGroep(inPeriode, groep);
  const grootste = Math.max(...groepen.map((g) => g.bedrag), 1);

  return (
    <main className="page">
      <h1><ReceiptEuro size={26} /> {t('Uitgaven')}</h1>
      {(error || fout) && <p className="error">{fout ?? error}</p>}

      {concept ? (
        <Controle
          bon={concept}
          dubbel={(bonnen ?? []).some((b) => b.datum === concept.datum && b.totaal === concept.totaal && b.winkel === concept.winkel)}
          bezig={bezig}
          onChange={setConcept}
          onAnnuleer={() => setConcept(null)}
          onBewaar={() => doe(async () => {
            await bewaarBon(householdId, concept);
            setConcept(null);
            setGekozen(periodeSleutel(concept.datum, periode));
            await reload();
          })}
        />
      ) : (
        <>
          <input ref={bestand} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => kies(e.target.files)} />
          <button type="button" className="primary" disabled={bezig} onClick={() => bestand.current?.click()}>
            <Camera size={18} /> {bezig ? t('Chefke leest de bon…') : t('Bon scannen')}
          </button>
          <p className="muted small">{t("Foto of PDF. Bij een lange bon kun je tot 3 foto's tegelijk kiezen. De foto wordt niet bewaard.")}</p>

          <section className="card stack">
            <div className="segment">
              {(['week', 'maand', 'jaar'] as const).map((p) => (
                <button key={p} type="button" aria-pressed={periode === p} className={periode === p ? 'actief' : ''} onClick={() => { setPeriode(p); setGekozen(null); }}>
                  {p === 'week' ? t('Week') : p === 'maand' ? t('Maand') : t('Jaar')}
                </button>
              ))}
            </div>
            <div>
              <p className="muted small">{periodeNaam(huidig, periode)}</p>
              <p className="uitgave-totaal">{euro(totalen[sleutels.indexOf(huidig)])}</p>
            </div>
            <div className="staven">
              {sleutels.map((s, i) => (
                <button key={s} type="button" aria-pressed={s === huidig} onClick={() => setGekozen(s)}
                  title={`${periodeNaam(s, periode)}: ${euro(totalen[i])}`} aria-label={`${periodeNaam(s, periode)}: ${euro(totalen[i])}`}>
                  <span className="staaf-vak"><span className="staaf" style={{ height: `${Math.max(0, (totalen[i] / hoogste) * 100)}%` }} /></span>
                  <span className="staaf-naam">{periodeNaam(s, periode, true)}</span>
                </button>
              ))}
            </div>
          </section>

          {inPeriode.length > 0 && (
            <section className="card stack">
              <h3>{t('Waaraan')}</h3>
              <div className="segment">
                {(['product', 'categorie', 'winkel'] as const).map((g) => (
                  <button key={g} type="button" aria-pressed={groep === g} className={groep === g ? 'actief' : ''} onClick={() => { setGroep(g); setAlles(false); }}>
                    {g === 'product' ? t('Producten') : g === 'categorie' ? t('Afdelingen') : t('Winkels')}
                  </button>
                ))}
              </div>
              <ul className="uitgave-lijst">
                {(alles ? groepen : groepen.slice(0, 10)).map((g) => (
                  <li key={g.naam}>
                    <span className="uitgave-naam">{g.naam} <span className="muted small">{g.aantal}×</span></span>
                    <span>{euro(g.bedrag)}</span>
                    <span className="uitgave-balk" style={{ width: `${Math.max(0, (g.bedrag / grootste) * 100)}%` }} />
                  </li>
                ))}
              </ul>
              {groepen.length > 10 && <button type="button" className="link" onClick={() => setAlles(!alles)}>{alles ? t('Minder tonen') : t('Alles tonen')}</button>}
            </section>
          )}

          <Besparen />

          {inPeriode.length > 0 && (
            <section className="card stack">
              <h3>{t('Bonnen')}</h3>
              <ul className="uitgave-lijst">
                {inPeriode.map((b) => (
                  <li key={b.id}>
                    <span className="uitgave-naam">{b.winkel} <span className="muted small">{new Date(`${b.datum}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })}</span></span>
                    <span>{euro(b.totaal)}</span>
                    <button type="button" className="icon-btn ghost" aria-label={t('Bon verwijderen')}
                      onClick={() => confirm(t('Deze bon verwijderen?')) && doe(async () => { await verwijderBon(b.id!); await reload(); })}>
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

/** Wat Chefke las, eerst nakijken en dan pas opslaan. */
function Controle({ bon, dubbel, bezig, onChange, onBewaar, onAnnuleer }: {
  bon: Bon; dubbel: boolean; bezig: boolean; onChange: (b: Bon) => void; onBewaar: () => void; onAnnuleer: () => void;
}) {
  const som = rond(bon.regels.reduce((n, r) => n + r.bedrag, 0));
  return (
    <section className="card stack">
      <h3>{t('Klopt dit?')}</h3>
      {dubbel && <p className="error">{t('Let op: deze bon lijkt er al in te staan.')}</p>}
      <label className="field">{t('Winkel')}<input value={bon.winkel} maxLength={80} onChange={(e) => onChange({ ...bon, winkel: e.target.value })} /></label>
      <label className="field">{t('Datum')}<input type="date" value={bon.datum} onChange={(e) => onChange({ ...bon, datum: e.target.value })} /></label>
      <label className="field">{t('Totaal')}<input type="number" step="0.01" inputMode="decimal" value={Number.isNaN(bon.totaal) ? '' : bon.totaal}
        onChange={(e) => onChange({ ...bon, totaal: e.target.valueAsNumber })} /></label>
      {Math.abs(som - bon.totaal) > 0.05 && <p className="muted small">{t('De regels tellen samen op tot {bedrag}; kijk even na.', { bedrag: euro(som) })}</p>}
      <ul className="uitgave-lijst">
        {bon.regels.map((r, i) => (
          <li key={i}>
            <span className="uitgave-naam">{r.naam} <span className="muted small">{r.product}</span></span>
            <span>{euro(r.bedrag)}</span>
            <button type="button" className="icon-btn ghost" aria-label={t('Regel weghalen')}
              onClick={() => onChange({ ...bon, regels: bon.regels.filter((_, x) => x !== i) })}>
              <X size={16} />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="primary" disabled={bezig || !bon.winkel.trim() || !bon.datum || Number.isNaN(bon.totaal)} onClick={onBewaar}>{t('Opslaan')}</button>
      <button type="button" disabled={bezig} onClick={onAnnuleer}>{t('Niet opslaan')}</button>
    </section>
  );
}

/** Tips van Chefke; vink aan wat je zou willen doen en zie wat dat oplevert. */
function Besparen() {
  const [advies, setAdvies] = useState<{ tips: Tip[]; bonnen: number; dagen: number } | null>(null);
  const [uit, setUit] = useState<string[]>([]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const perMaand = rond((advies?.tips ?? []).filter((x) => !uit.includes(x.product)).reduce((n, x) => n + x.perMaand, 0));

  async function vraag() {
    setBezig(true);
    setFout(null);
    try {
      setAdvies(await bespaarTips());
      setUit([]);
    } catch (e) {
      setFout((e as Error).message);
    } finally {
      setBezig(false);
    }
  }

  return (
    <section className="card stack">
      <h3><Lightbulb size={18} /> {t('Besparen')}</h3>
      {fout && <p className="error">{fout}</p>}
      {advies && !advies.tips.length && <p className="muted">{t('Ik zie nu geen duidelijke besparing.')}</p>}
      {advies && advies.tips.length > 0 && (
        <>
          <p>{t('Met de aangevinkte keuzes bespaar je ongeveer {maand} per maand ({jaar} per jaar).', { maand: euro(perMaand), jaar: euro(perMaand * 12) })}</p>
          {advies.tips.map((x) => (
            <label key={x.product} className="row check-row tip">
              <input type="checkbox" checked={!uit.includes(x.product)} onChange={(e) => setUit(e.target.checked ? uit.filter((p) => p !== x.product) : [...uit, x.product])} />
              <span className="check-label"><strong>{x.titel}</strong><br /><span className="muted small">{x.uitleg}</span></span>
              <span className="small">{euro(x.perMaand)}</span>
            </label>
          ))}
          <p className="muted small">{t('Schatting op basis van {n} bonnen uit {dagen} dagen en vaste aannames: huismerk 25%, aanbieding 20%, minder vaak 50%, zelf maken 40%, andere winkel 10%.', { n: advies.bonnen, dagen: advies.dagen })}</p>
        </>
      )}
      <button type="button" disabled={bezig} onClick={vraag}>{bezig ? t('Chefke rekent mee…') : advies ? t('Opnieuw bekijken') : t('Waar kan ik besparen?')}</button>
    </section>
  );
}
