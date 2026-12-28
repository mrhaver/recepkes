import { ChevronDown, ChevronRight, Tag } from 'lucide-react';
import type { AanbiedingItem } from '../lib/aanbiedingen';
import { t } from '../i18n';
import { gebruik } from '../lib/analytics';

const euro = (n: number) => `€ ${n.toFixed(2).replace('.', ',')}`;
const dag = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });

/** Aanbiedingen voor wat op de lijst staat of vaak gekocht wordt. PrijsProfeet vermelden is verplicht. */
export default function Aanbiedingen({ items, open, onOpen, groepen, laadt }: {
  items: AanbiedingItem[]; open: string | null; onOpen: (term: string | null) => void;
  /** Kopjes "Voor je lijst" en "Vaak gekocht" */
  groepen?: boolean;
  laadt?: boolean;
}) {
  if (!items.length) {
    if (!laadt) return null;
    return (
      <section className="card aanbiedingen skeleton" aria-busy="true" aria-label={t('Aanbiedingen laden…')}>
        <h3><Tag size={16} /> {t('Aanbiedingen voor jou')}</h3>
        {[62, 44, 54].map((w) => <div key={w} className="sk-line" style={{ width: `${w}%` }} />)}
      </section>
    );
  }
  return (
    <section className="card aanbiedingen" id="aanbiedingen">
      <h3><Tag size={16} /> {t('Aanbiedingen voor jou')}</h3>
      {(groepen ? [[t('Voor je lijst'), items.filter((i) => i.opLijst)], [t('Vaak gekocht'), items.filter((i) => !i.opLijst)]] as const : [['', items]] as const)
        .filter(([, rijen]) => rijen.length)
        .map(([kop, rijen]) => (
          <div key={kop}>
            {kop && <p className="muted small aanbieding-groep">{kop}</p>}
            <ul className="plain">
              {rijen.map((i) => (
                <li key={i.term}>
                  <button
                    type="button"
                    className="link aanbieding-kop"
                    aria-expanded={open === i.term}
                    onClick={() => {
                      if (open !== i.term) gebruik('Aanbieding bekeken');
                      onOpen(open === i.term ? null : i.term);
                    }}
                  >
                    {open === i.term ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    <span className="grow">{i.term.charAt(0).toUpperCase() + i.term.slice(1)}</span>
                    <span className="muted small">{i.aanbiedingen.map((a) => a.winkel).slice(0, 2).join(', ')}{i.aanbiedingen.length > 2 ? '…' : ''}</span>
                  </button>
                  {open === i.term && (
                    <ul className="plain aanbieding-lijst">
                      {i.aanbiedingen.map((a) => (
                        <li key={a.winkel}>
                          <strong>{a.winkel}</strong>
                          {a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.naam}</a> : <span>{a.naam}</span>}
                          <span className="small">
                            {euro(a.prijs)} {a.oud != null && <s className="muted">{euro(a.oud)}</s>} {a.actie && <span className="actie">{a.actie}</span>}
                          </span>
                          {a.tot && <span className="muted small">{t('t/m {datum}', { datum: dag(a.tot) })}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      {laadt && <div className="skeleton" aria-hidden="true"><div className="sk-line" style={{ width: '50%' }} /></div>}
      <p className="muted small">
        {t('Prijzen kunnen afwijken; kijk bij de winkel.')} {t('Aanbiedingen via')} <a href="https://www.prijsprofeet.nl" target="_blank" rel="noreferrer">PrijsProfeet</a>
      </p>
    </section>
  );
}
