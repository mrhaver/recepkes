import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, BookOpen, CalendarDays, CalendarCheck, Carrot, CheckCheck, Clock, CreditCard, Eye, Link2, MessageCircle,
  Bell, Share2, ShieldCheck, ShoppingCart, Sparkles, Star, Trash2, Users, Wallet,
} from 'lucide-react';
import { useAsync } from '../../lib/useAsync';
import { deleteHousehold, haalHuishouden, listPlans, setPlan, type HuishoudenDetail as Detail, type Plan } from '../../lib/admin';
import { datum, geleden } from './Huishoudens';
import { plural, t } from '../../i18n';

function Tegel({ icoon, getal, label, extra }: { icoon: ReactNode; getal: number | string; label: string; extra?: string | null }) {
  return (
    <div className="hd-tegel">
      <span className="hd-icoon">{icoon}</span>
      <span className="hd-getal">{getal}</span>
      <span className="hd-label">{label}</span>
      {extra && <span className="hd-extra muted">{extra}</span>}
    </div>
  );
}

/** Eén huishouden in het beheer: alleen aantallen (geen inhoud, geen namen van leden). */
export function HuishoudenDetail({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data: h, error, setData } = useAsync<Detail>(() => haalHuishouden(id), [id]);
  const { data: plans } = useAsync<Plan[]>(listPlans);
  const [fout, setFout] = useState<string | null>(null);

  const terug = <Link to="/beheer/huishoudens" className="back-link"><ArrowLeft size={18} /> {t('Huishoudens')}</Link>;
  if (error) return <>{terug}<p className="error">{error}</p></>;
  if (!h) return <>{terug}<p className="muted">{t('Laden…')}</p></>;

  const s = (soort: string) => h.stats_30[soort] ?? 0;
  const planNaam = plans?.find((p) => p.id === h.plan)?.name ?? h.plan;

  async function wijzigPlan(nieuw: string) {
    setFout(null);
    try {
      await setPlan(h!.id, nieuw);
      setData({ ...h!, plan: nieuw });
    } catch (e) {
      setFout((e as Error).message);
    }
  }

  async function verwijder() {
    const vraag = t('Huishouden "{name}" helemaal verwijderen? Dat gaat niet terug: {members} leden raken het kwijt, met {recipes} recepten, de boodschappen en het weekmenu. De leden krijgen een bericht als ze de app weer openen.',
      { name: h!.name, members: h!.leden, recipes: h!.recepten });
    if (!confirm(vraag)) return;
    try {
      await deleteHousehold(h!.id);
      navigate('/beheer/huishoudens', { replace: true });
    } catch (e) {
      setFout((e as Error).message);
    }
  }

  return (
    <>
      {terug}
      <header className="hd-kop">
        <h1>{h.name}</h1>
        <span className={`plan-pil plan-${h.plan}`}>{planNaam}</span>
      </header>
      <p className="muted small hd-sub">
        <Clock size={14} /><span>{h.laatst_actief ? t('Laatst actief {wanneer}', { wanneer: geleden(h.laatst_actief) }) : t('Nog niet actief geweest')}
        {' · '}{t('Aangemaakt op {datum}', { datum: datum(h.created_at) })}</span>
      </p>

      <h2 className="hd-kopje">{t('Huishouden')}</h2>
      <div className="hd-tegels">
        <Tegel icoon={<Users size={18} />} getal={h.leden} label={t('Leden')} extra={plural(h.beheerders, '{n} beheerder', '{n} beheerders')} />
        <Tegel icoon={<BookOpen size={18} />} getal={h.recepten} label={t('Recepten')} extra={h.recepten_30 ? t('+{n} in 30 dagen', { n: h.recepten_30 }) : null} />
        <Tegel icoon={<Share2 size={18} />} getal={h.gedeeld} label={t('Gedeelde recepten')} />
        <Tegel icoon={<Carrot size={18} />} getal={h.ingredienten} label={t('Ingrediënten')} />
        <Tegel icoon={<Wallet size={18} />} getal={h.kaarten} label={t('Kaarten')} />
        <Tegel icoon={<ShoppingCart size={18} />} getal={h.boodschappen_open} label={t('Op de boodschappenlijst')} />
        <Tegel icoon={<CalendarDays size={18} />} getal={h.weekmenu_komend} label={t('Gepland in het weekmenu')} />
        <Tegel icoon={<Bell size={18} />} getal={h.meldingen_toestellen} label={t('Toestellen met meldingen')} />
        <Tegel icoon={<Link2 size={18} />} getal={h.koppelingen} label={t('Koppelcodes')} />
      </div>

      <h2 className="hd-kopje">{t('Laatste 30 dagen')}</h2>
      <div className="hd-tegels">
        <Tegel icoon={<CalendarCheck size={18} />} getal={h.actieve_dagen_30} label={t('Actieve dagen')} />
        <Tegel icoon={<Sparkles size={18} />} getal={h.imports_30} label={t('Ingelezen door Chefke')} extra={h.chefke_vandaag ? t('{n} vandaag', { n: h.chefke_vandaag }) : null} />
        <Tegel icoon={<MessageCircle size={18} />} getal={h.chat_30} label={t('Chatberichten')} />
        <Tegel icoon={<CheckCheck size={18} />} getal={s('boodschap_gekocht')} label={t('Boodschappen gekocht')} extra={t('{n} toegevoegd', { n: s('boodschap_toegevoegd') })} />
        <Tegel icoon={<CalendarDays size={18} />} getal={s('maaltijd_gepland')} label={t('Maaltijden ingepland')} />
        <Tegel icoon={<Eye size={18} />} getal={s('recept_bekeken')} label={t('Recepten bekeken')} />
        <Tegel icoon={<ShoppingCart size={18} />} getal={s('recept_naar_boodschappen')} label={t('Recept op de lijst')} />
        <Tegel icoon={<Wallet size={18} />} getal={s('kaart_getoond')} label={t('Kaart getoond')} />
        <Tegel icoon={<Star size={18} />} getal={s('recept_beoordeeld')} label={t('Cijfers gegeven')} />
      </div>

      <section className="card stack hd-beheer">
        <h2>{t('Abonnement en toegang')}</h2>
        <div className="info-rows">
          <p><ShieldCheck size={16} /> {t('Toegang')}: <strong>{h.toegang === 'goedkeuren' ? t('na goedkeuring') : t('open met code')}</strong></p>
          <p><CreditCard size={16} /> {t('Betaling')}: <strong>{stripeStatus(h.stripe_status, t)}</strong>
            {h.plan_until && <> · {t('tot {datum}', { datum: datum(h.plan_until) })}</>}</p>
        </div>
        <label>
          {t('Abonnement')}
          <select value={h.plan} onChange={(e) => wijzigPlan(e.target.value)}>
            {plans?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {fout && <p className="error">{fout}</p>}
        <button className="danger" onClick={verwijder}><Trash2 size={18} /> {t('Huishouden verwijderen')}</button>
      </section>
    </>
  );
}

function stripeStatus(s: string | null | undefined, t: (k: string) => string) {
  if (!s) return t('geen');
  const vertaald: Record<string, string> = {
    active: t('actief'),
    trialing: t('proefperiode'),
    past_due: t('betaling achter'),
    unpaid: t('niet betaald'),
    canceled: t('opgezegd'),
    incomplete: t('niet afgerond'),
    incomplete_expired: t('verlopen'),
    paused: t('gepauzeerd'),
  };
  return vertaald[s] ?? s;
}
