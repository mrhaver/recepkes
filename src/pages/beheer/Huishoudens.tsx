import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronDown, Clock, Search, Sparkles, Trash2, Users } from 'lucide-react';
import { useAsync } from '../../lib/useAsync';
import {
  deleteHousehold, listPlans, setPlan, zoekHuishoudens,
  type AdminHouseholdRij, type HuishoudenSortering, type Plan,
} from '../../lib/admin';
import { plural, t } from '../../i18n';

const PER_KEER = 25;
/** "vandaag", "gisteren", "3 dagen geleden", anders de datum */
function geleden(iso: string): string {
  const dagen = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (dagen <= 0) return t('vandaag');
  if (dagen === 1) return t('gisteren');
  if (dagen < 30) return t('{n} dagen geleden', { n: dagen });
  return datum(iso);
}
const datum = (iso: string) => new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });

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
  const [openId, setOpenId] = useState<string | null>(null);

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

  async function wijzigPlan(h: AdminHouseholdRij, nieuw: string) {
    setFout(null);
    try {
      await setPlan(h.id, nieuw);
      setRijen((r) => r.map((x) => (x.id === h.id ? { ...x, plan: nieuw } : x)));
    } catch (e) {
      setFout((e as Error).message);
    }
  }

  async function verwijder(h: AdminHouseholdRij) {
    const vraag = t('Huishouden "{name}" helemaal verwijderen? Dat gaat niet terug: {members} leden raken het kwijt, met {recipes} recepten, de boodschappen en het weekmenu. De leden krijgen een bericht als ze de app weer openen.',
      { name: h.name, members: h.members, recipes: h.recipes });
    if (!confirm(vraag)) return;
    setFout(null);
    try {
      await deleteHousehold(h.id);
      setRijen((r) => r.filter((x) => x.id !== h.id));
      setTotaal((n) => n - 1);
    } catch (e) {
      setFout((e as Error).message);
    }
  }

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
        {rijen.map((h) => {
          const open = openId === h.id;
          return (
            <li key={h.id} className={`card hh-kaart${open ? ' open' : ''}`}>
              <button className="hh-kop" onClick={() => setOpenId(open ? null : h.id)} aria-expanded={open}>
                <span className="hh-naam">
                  <strong>{h.name}</strong>
                  <span className={`plan-pil plan-${h.plan}`}>{planNaam(h.plan)}</span>
                </span>
                <span className="hh-actief" title={t('Laatst actief')}>
                  <Clock size={14} /> {h.laatst_actief ? geleden(h.laatst_actief) : t('nog niet')}
                  <ChevronDown size={18} className="hh-pijl" />
                </span>
              </button>
              <div className="hh-cijfers">
                <span><Users size={15} /> {plural(h.members, '{n} lid', '{n} leden')}</span>
                <span><BookOpen size={15} /> {plural(h.recipes, '{n} recept', '{n} recepten')}</span>
                {h.ai_today > 0 && <span title={t('Vandaag ingelezen door Chefke')}><Sparkles size={15} /> {t('{n}× Chefke', { n: h.ai_today })}</span>}
              </div>
              {open && (
                <div className="hh-details">
                  <p className="muted small">
                    {t('Aangemaakt op {datum}', { datum: datum(h.created_at) })}
                    {h.laatst_actief && <> · {t('laatst actief {actief}', { actief: datum(h.laatst_actief) })}</>}
                  </p>
                  <div className="row">
                    <label className="grow hh-plan">
                      {t('Abonnement')}
                      <select value={h.plan} onChange={(e) => wijzigPlan(h, e.target.value)}>
                        {plans?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </label>
                    <button className="danger hh-weg" onClick={() => verwijder(h)}>
                      <Trash2 size={18} /> {t('Verwijderen')}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {laden && <p className="muted">{t('Laden…')}</p>}
      {!laden && !rijen.length && !fout && <p className="muted">{t('Geen huishoudens gevonden.')}</p>}
      {!laden && rijen.length < totaal && (
        <button onClick={() => laad(rijen.length)}>{t('Meer laden ({n} van {totaal})', { n: rijen.length, totaal })}</button>
      )}
    </>
  );
}
