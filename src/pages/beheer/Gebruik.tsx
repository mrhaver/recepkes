import { useState } from 'react';
import { useAsync } from '../../lib/useAsync';
import { haalGebruik, type Gebruik as GebruikData, type Telling } from '../../lib/admin';
import { t } from '../../i18n';

const PERIODES = [7, 30, 90];
const dagTekst = (iso: string, lang = false) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('nl-NL', lang ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });

/** Gebruik van de app: unieke gebruikers per dag, pagina's en functies. */
export function Gebruik() {
  const [dagen, setDagen] = useState(30);
  const { data, error, loading } = useAsync<GebruikData>(() => haalGebruik(dagen), [dagen]);

  return (
    <>
      <div className="chips" role="group" aria-label={t('Periode')}>
        {PERIODES.map((d) => (
          <button key={d} className={d === dagen ? 'chip active' : 'chip'} onClick={() => setDagen(d)}>{t('{n} dagen', { n: d })}</button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {loading && !data && <p className="muted">{t('Laden…')}</p>}
      {data && (
        <>
          <section className="tegels">
            <div className="tegel"><span className="tegel-getal">{data.vandaag}</span><span className="muted small">{t('Gebruikers vandaag')}</span></div>
            <div className="tegel"><span className="tegel-getal">{data.gebruikers}</span><span className="muted small">{t('Unieke gebruikers in {n} dagen', { n: data.dagen })}</span></div>
            <div className="tegel">
              <span className="tegel-getal">{gemiddelde(data)}</span>
              <span className="muted small">{t('Gemiddeld per dag')}</span>
            </div>
          </section>
          <PerDag data={data} />
          <Lijst titel={t("Pagina's")} rijen={data.paginas} />
          <Lijst titel={t('Functies')} rijen={data.functies} />
        </>
      )}
    </>
  );
}

function gemiddelde(d: GebruikData) {
  const som = d.per_dag.reduce((a, x) => a + x.gebruikers, 0);
  return (Math.round((som / Math.max(d.per_dag.length, 1)) * 10) / 10).toString().replace('.', ',');
}

function PerDag({ data }: { data: GebruikData }) {
  const [gekozen, setGekozen] = useState<number | null>(null);
  const dagen = data.per_dag;
  const max = Math.max(1, ...dagen.map((d) => d.gebruikers));
  const i = gekozen ?? dagen.length - 1;
  const dag = dagen[i];
  return (
    <section className="card stack">
      <h2>{t('Unieke gebruikers per dag')}</h2>
      {dag && (
        <p className="grafiek-uitleg" aria-live="polite">
          <strong>{dagTekst(dag.dag, true)}</strong>
          {' · '}{t('{n} gebruikers', { n: dag.gebruikers })}{' · '}{t("{n} pagina's bekeken", { n: dag.paginas })}
        </p>
      )}
      <div className="grafiek" role="img" aria-label={t('Unieke gebruikers per dag, hoogste {max}', { max })}>
        <span className="grafiek-max muted small">{max}</span>
        <div className="grafiek-staven" onMouseLeave={() => setGekozen(null)}>
          {dagen.map((d, n) => (
            <button
              key={d.dag}
              className={n === i ? 'staaf gekozen' : 'staaf'}
              onMouseEnter={() => setGekozen(n)}
              onClick={() => setGekozen(n)}
              aria-label={`${dagTekst(d.dag, true)}: ${t('{n} gebruikers', { n: d.gebruikers })}`}
            >
              <span style={{ height: `${(d.gebruikers / max) * 100}%` }} />
            </button>
          ))}
        </div>
        <div className="row between muted small">
          <span>{dagen[0] && dagTekst(dagen[0].dag)}</span>
          <span>{dagen.length > 0 && dagTekst(dagen[dagen.length - 1].dag)}</span>
        </div>
      </div>
      <details>
        <summary className="muted small">{t('Als tabel')}</summary>
        <table className="tabel small">
          <thead><tr><th>{t('Dag')}</th><th>{t('Gebruikers')}</th><th>{t("Pagina's")}</th></tr></thead>
          <tbody>
            {[...dagen].reverse().map((d) => (
              <tr key={d.dag}><td>{dagTekst(d.dag, true)}</td><td>{d.gebruikers}</td><td>{d.paginas}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function Lijst({ titel, rijen }: { titel: string; rijen: Telling[] }) {
  const max = Math.max(1, ...rijen.map((r) => r.aantal));
  return (
    <section className="card stack">
      <h2>{titel}</h2>
      {!rijen.length && <p className="muted">{t('Nog niets gemeten in deze periode.')}</p>}
      <ul className="plain telling-lijst">
        {rijen.map((r) => (
          <li key={r.naam}>
            <div className="row between">
              <span>{r.naam}</span>
              <span className="small"><strong>{r.aantal}</strong> <span className="muted">· {t('{n} gebruikers', { n: r.gebruikers })}</span></span>
            </div>
            <span className="telling-balk" style={{ width: `${(r.aantal / max) * 100}%` }} />
          </li>
        ))}
      </ul>
    </section>
  );
}
