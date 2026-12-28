import { Gift, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { perGroep, wrappedOpen } from '../../supabase/functions/_shared/uitgaven';
import { leesBonnen } from '../lib/uitgaven';
import { supabase } from '../lib/supabase';
import { useAuth, useHouseholdId } from '../lib/auth';
import { useAsync } from '../lib/useAsync';
import { toISODate } from '../lib/dates';
import { gebruik } from '../lib/analytics';
import { t } from '../i18n';

interface Top { naam: string; aantal: number }
interface Cijfers {
  recepten: number;
  maaltijden: number;
  tellingen: Record<string, number>;
  top_gerechten: Top[];
  top_bekeken: Top[];
  top_gekocht: Top[];
  top_beoordeeld: Top[];
}

const euro = (n: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(n);

/** Het jaar van jullie huishouden in cijfers; alleen in de laatste week van het jaar. */
export default function Wrapped() {
  const { household } = useAuth();
  const householdId = useHouseholdId();
  const vandaag = toISODate(new Date());
  const jaar = Number(vandaag.slice(0, 4));
  const open = wrappedOpen(vandaag);
  const { data, error } = useAsync(async () => {
    if (!open) return null;
    gebruik('Wrapped bekeken');
    const [{ data: cijfers, error: fout }, bonnen] = await Promise.all([supabase.rpc('wrapped', { p_jaar: jaar }), leesBonnen(householdId)]);
    if (fout) throw new Error(fout.message);
    return { c: cijfers as Cijfers, bonnen: bonnen.filter((b) => b.datum.startsWith(String(jaar))) };
  }, [householdId, open]);

  if (!open) {
    return (
      <main className="page">
        <h1><Gift size={26} /> {t('Recepkes Wrapped')}</h1>
        <p>{t('Je jaaroverzicht staat vanaf 25 december klaar.')}</p>
      </main>
    );
  }

  const c = data?.c;
  const bonnen = data?.bonnen ?? [];
  const uitgegeven = bonnen.reduce((n, b) => n + b.totaal, 0);
  const cijfers: [number | string, string][] = c
    ? ([
        [c.recepten, t('nieuwe recepten')],
        [c.maaltijden, t('maaltijden ingepland')],
        [c.tellingen.recept_gekookt ?? 0, t('keer gekookt')],
        [c.tellingen.recept_bekeken ?? 0, t('keer een recept bekeken')],
        [c.tellingen.boodschap_gekocht ?? 0, t('boodschappen afgevinkt')],
        [c.tellingen.kaart_getoond ?? 0, t('keer een kaart laten scannen')],
      ] as [number, string][]).filter(([n]) => n > 0)
    : [];
  const lijsten: [string, Top[], (n: number) => string][] = c
    ? [
        [t('Jullie favoriete gerechten'), c.top_gerechten, (n) => `${n}×`],
        [t('Het best beoordeeld'), c.top_beoordeeld, (n) => `${n}/10`],
        [t('Het vaakst bekeken'), c.top_bekeken, (n) => `${n}×`],
        [t('Het vaakst gekocht'), c.top_gekocht, (n) => `${n}×`],
        [t('Hier ging het meeste geld heen'), perGroep(bonnen, 'product').slice(0, 5).map((p) => ({ naam: p.naam, aantal: p.bedrag })), euro],
        [t('Jullie winkels'), perGroep(bonnen, 'winkel').slice(0, 3).map((p) => ({ naam: p.naam, aantal: p.bedrag })), euro],
      ]
    : [];

  async function deel() {
    const tekst = [
      t('Ons jaar in Recepkes {jaar}:', { jaar }),
      ...cijfers.map(([n, label]) => `${n} ${label}`),
      ...(c?.top_gerechten[0] ? [t('Favoriet: {naam}', { naam: c.top_gerechten[0].naam })] : []),
    ].join('\n');
    if (navigator.share) await navigator.share({ text: tekst }).catch(() => {});
    else {
      await navigator.clipboard.writeText(tekst);
      alert(t('Gekopieerd'));
    }
  }

  return (
    <main className="page wrapped">
      <header className="wrapped-kop">
        <Gift size={34} />
        <h1>{t('Recepkes Wrapped')} {jaar}</h1>
        <p>{household?.name}</p>
      </header>
      {error && <p className="error">{error}</p>}
      {c && !cijfers.length && !bonnen.length && <p className="card">{t('Er is nog weinig te tellen. Volgend jaar staat hier veel meer!')}</p>}
      {cijfers.length > 0 && (
        <div className="wrapped-tegels">
          {cijfers.map(([n, label], i) => (
            <div key={label} className="wrapped-tegel stagger" style={{ '--i': i } as React.CSSProperties}>
              <strong>{n}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      )}
      {bonnen.length > 0 && (
        <div className="wrapped-tegel breed">
          <strong>{euro(uitgegeven)}</strong>
          <span>{t('aan boodschappen, volgens {n} gescande bonnen', { n: bonnen.length })}</span>
        </div>
      )}
      {lijsten.filter(([, rijen]) => rijen.length).map(([titel, rijen, waarde]) => (
        <section key={titel} className="card stack">
          <h3>{titel}</h3>
          <ol className="wrapped-top">
            {rijen.map((r) => <li key={r.naam}><span>{r.naam}</span><span className="muted">{waarde(r.aantal)}</span></li>)}
          </ol>
        </section>
      ))}
      <div className="wrapped-acties">
        {c && cijfers.length > 0 && <button type="button" className="primary" onClick={deel}><Share2 size={18} /> {t('Deel jullie jaar')}</button>}
        <Link className="button" to="/chef">{t('Klaar')}</Link>
      </div>
    </main>
  );
}
