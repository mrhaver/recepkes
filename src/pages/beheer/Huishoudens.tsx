import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search } from 'lucide-react';
import { useAsync } from '../../lib/useAsync';
import {
  listPlans, zoekHuishoudens,
  type AdminHouseholdRij, type HuishoudenSortering, type Plan,
} from '../../lib/admin';
import { plural, t } from '../../i18n';

const PER_KEER = 25;
/** "vandaag", "gisteren", "3 dagen geleden", anders de datum */
export function geleden(iso: string): string {
  // Kalenderdagen (gisteren 23:00 is "gisteren", ook als dat nog geen 24 uur geleden is)
  const dag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const dagen = Math.round((dag(new Date()) - dag(new Date(iso))) / 86_400_000);
  if (dagen <= 0) return t('vandaag');
  if (dagen === 1) return t('gisteren');
  if (dagen < 30) return t('{n} dagen geleden', { n: dagen });
  return datum(iso);
}
export const datum = (iso: string) => new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });

/** Huishoudens zoeken, filteren op abonnement en in stukjes laden: blijft ook bij duizenden huishoudens werkbaar. */
export function Huishoudens() {
  const { data: plans } = useAsync<Plan[]>(listPlans);
  const [invoer, setInvoer] = useState('');
  const [zoek, setZoek] = useState('');
  const [plan, setPlanFilter] = useState<string | null>(null);
  const [sortering, setSortering] = useState<HuishoudenSortering>('nieuw');
  const [rijen, setRijen] = useState<AdminHouseholdRij[]>([]);
  const [totaal, setTotaal] = useState(0);
  const [perPlan, setPerPlan] = useState<Record<string, number>>({});
  const [laden, setLaden] = useState(true);
  const [fout, setFout] = useState<string | null>(null);
  const verzoek = useRef(0);

  // Zoeken pas na even niet typen
  useEffect(() => {
    const id = setTimeout(() => setZoek(invoer.trim()), 300);
    return () => clearTimeout(id);
  }, [invoer]);

  async function laad(vanaf: number) {
    const nr = ++verzoek.current;
    setLaden(true);
    setFout(null);
    try {
      const p = await zoekHuishoudens(zoek, plan, sortering, PER_KEER, vanaf);
      if (nr !== verzoek.current) return;
      setRijen((oud) => (vanaf === 0 ? p.rijen : [...oud, ...p.rijen]));
      setTotaal(p.totaal);
      setPerPlan(p.per_plan);
    } catch (e) {
      if (nr === verzoek.current) setFout((e as Error).message);
    } finally {
      if (nr === verzoek.current) setLaden(false);
    }
  }

  useEffect(() => {
    laad(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoek, plan, sortering]);

  const alle = Object.values(perPlan).reduce((a, b) => a + b, 0);

  const planNaam = (id: string) => plans?.find((p) => p.id === id)?.name ?? id;

  return (
    <>
    <section className="card stack">
      <div className="zoekveld">
        <Search size={18} className="muted" />
        <input type="search" value={invoer} onChange={(e) => setInvoer(e.target.value)} placeholder={t('Zoek op naam')} aria-label={t('Zoek op naam')} />
      </div>
      <div className="chips" role="group" aria-label={t('Abonnement')}>
        <button className={plan === null ? 'chip active' : 'chip'} onClick={() => setPlanFilter(null)}>{t('Alle ({n})', { n: alle })}</button>
        {plans?.map((p) => (
          <button key={p.id} className={plan === p.id ? 'chip active' : 'chip'} onClick={() => setPlanFilter(p.id)}>
            {p.name} ({perPlan[p.id] ?? 0})
          </button>
        ))}
      </div>
      <div className="row between">
        <span className="muted small">{t('{n} gevonden', { n: totaal })}</span>
        <select className="small sorteer" value={sortering} onChange={(e) => setSortering(e.target.value as HuishoudenSortering)} aria-label={t('Sorteren')}>
          <option value="nieuw">{t('Nieuwste eerst')}</option>
          <option value="actief">{t('Laatst actief')}</option>
          <option value="recepten">{t('Meeste recepten')}</option>
          <option value="naam">{t('Op naam')}</option>
        </select>
      </div>
      {fout && <p className="error">{fout}</p>}
    </section>
      <ul className="plain hh-lijst">
        {rijen.map((h) => (
          <li key={h.id}>
            <Link to={`/beheer/huishoudens/${h.id}`} className="hh-rij">
              <span className="hh-rij-tekst">
                <span className="hh-naam"><strong>{h.name}</strong><span className={`plan-pil plan-${h.plan}`}>{planNaam(h.plan)}</span></span>
                <span className="muted small">
                  {plural(h.members, '{n} lid', '{n} leden')} · {plural(h.recipes, '{n} recept', '{n} recepten')}
                  {h.ai_today > 0 && <> · {t('{n}× Chefke', { n: h.ai_today })}</>}
                </span>
              </span>
              <span className="hh-actief">{h.laatst_actief ? geleden(h.laatst_actief) : t('nog niet')}<ChevronRight size={18} /></span>
            </Link>
          </li>
        ))}
      </ul>
      {laden && <p className="muted">{t('Laden…')}</p>}
      {!laden && !rijen.length && !fout && <p className="muted">{t('Geen huishoudens gevonden.')}</p>}
      {!laden && rijen.length < totaal && (
        <button onClick={() => laad(rijen.length)}>{t('Meer laden ({n} van {totaal})', { n: rijen.length, totaal })}</button>
      )}
    </>
  );
}
