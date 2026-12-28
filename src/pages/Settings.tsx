import { ArrowRightLeft, ChevronRight, CreditCard, Download, Home, Languages, Link2, LayoutGrid, LayoutList, Gift, LogOut, Mic, ShieldCheck, Sparkles, Tag, UserPlus } from 'lucide-react';
import { RONDLEIDING_STARTEN } from '../components/Rondleiding';
import type { LucideIcon } from 'lucide-react';
import { Kaart } from '../components/Kaart';
import { Link } from 'react-router-dom';
import { wrappedOpen } from '../../supabase/functions/_shared/uitgaven';
import { toISODate } from '../lib/dates';
import { useCatalog } from '../lib/catalog';
import { MAX_NAV, NAV_ITEMS, setNav, useNav } from '../lib/nav';
import { useAuth } from '../lib/auth';
import { useAsync } from '../lib/useAsync';
import { getAiQuota } from '../lib/api';
import { inviteUrl } from '../lib/links';
import { Leden } from '../components/Leden';
import { getLang, LANGUAGES, setLang, t, type Lang } from '../i18n';
import { isStandalone, platform } from '../lib/install';
import { InstallButton } from '../components/Install';
import { Meldingen } from '../components/Meldingen';
import { uitloggen } from '../lib/push';

export default function Settings() {
  const { household, session, displayName } = useAuth();
  const { isAdmin } = useCatalog();
  const { data: quota } = useAsync(getAiQuota);
  const nav = useNav();
  const device = platform();
  const inNav = (id: string) => nav.some((n) => n.id === id);
  const toggleNav = (id: (typeof NAV_ITEMS)[number]['id']) =>
    setNav(inNav(id) ? nav.map((n) => n.id).filter((x) => x !== id) : [...nav.map((n) => n.id), id]);

  async function shareInvite() {
    const url = inviteUrl(household!.invite_code);
    const text = t('Doe mee met ons huishouden "{name}" in Recepkes! Dan delen we recepten, de boodschappenlijst en het weekmenu. Je code is {code}.', {
      name: household!.name,
      code: household!.invite_code,
    });
    if (navigator.share) await navigator.share({ title: t('Uitnodiging voor Recepkes'), text, url }).catch(() => {});
    else {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      alert(t('Uitnodiging gekopieerd'));
    }
  }

  return (
    <main className="page">
      <h1>{t('Meer')}</h1>
      {wrappedOpen(toISODate(new Date())) && (
        <Link className="button wrapped-knop" to="/wrapped"><Gift size={18} /> {t('Jullie Recepkes Wrapped staat klaar')}</Link>
      )}
      <Kaart id="menu" standaardOpen titel={<><LayoutGrid size={18} /> {t('Menu')}</>}>
        {NAV_ITEMS.some((i) => !inNav(i.id)) && (
          <LinkRijen links={NAV_ITEMS.filter((i) => !inNav(i.id)).map((i) => ({ to: i.path, icon: i.icon, label: i.label() }))} />
        )}
        <h3>{t('Menu onderaan')}</h3>
        <p className="muted small">{t('Kies wat je onderin wilt zien (hooguit {n}). De rest staat hierboven.', { n: MAX_NAV })}</p>
        {NAV_ITEMS.map((i) => {
          // Vol: er staan er al MAX_NAV onderin, dus deze kan er niet bij (vergrijsd en doorgestreept)
          const vol = !inNav(i.id) && nav.length >= MAX_NAV;
          return (
            <label key={i.id} className={`row check-row${vol ? ' vol' : ''}`}>
              <input
                type="checkbox"
                checked={inNav(i.id)}
                disabled={vol || (inNav(i.id) && nav.length === 1)}
                onChange={() => toggleNav(i.id)}
              />
              <i.icon size={18} /> <span className="check-label">{i.label()}</span>
            </label>
          );
        })}
        {nav.length >= MAX_NAV && <p className="muted small">{t('Onderin is vol. Haal er eerst één weg om een andere te kiezen.')}</p>}
      </Kaart>
      <Kaart id="huishouden" standaardOpen titel={<><Home size={18} /> {t('Huishouden: {name}', { name: household!.name })}</>}>
        <div className="info-rows">
          <p>{t('Uitnodigingscode')}: <strong className="code">{household!.invite_code}</strong></p>
        </div>
        <button onClick={shareInvite}><UserPlus size={18} /> {t('Iemand uitnodigen')}</button>
        <h3>{t('Leden')}</h3>
        <Leden mijnId={session?.user.id} />
        <Link className="button" to="/meedoen"><ArrowRightLeft size={18} /> {t('Overstappen naar een ander huishouden')}</Link>
        <LinkRijen links={[{ to: '/abonnement', icon: CreditCard, label: t('Abonnement'), extra: quota?.plan_name }, { to: '/aanbiedingen', icon: Tag, label: t('Aanbiedingen') }, { to: '/afdelingen', icon: LayoutList, label: t('Afdelingen') }]} />
      </Kaart>
      <Kaart id="taal" titel={<><Languages size={18} /> {t('Taal')}</>} extra={LANGUAGES.find((l) => l.id === getLang())?.label}>
        <label className="field">
          <select aria-label={t('Taal')} value={getLang()} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
      </Kaart>
      <Meldingen />
      {device === 'ios' && (
        <Kaart id="koppelingen" titel={<><Link2 size={18} /> {t('Koppelingen')}</>}>
          <LinkRijen links={[{ to: '/koppelingen', icon: Mic, label: t('Siri') }]} />
        </Kaart>
      )}
      {isAdmin && (
        <ul className="list">
          <li>
            <Link className="list-link" to="/beheer">
              <span className="link-title"><ShieldCheck size={18} /> {t('Beheer')}</span>
              <ChevronRight size={18} className="muted" />
            </Link>
          </li>
        </ul>
      )}
      <section className="card stack">
        <Link className="button" to="/nieuw"><Gift size={18} /> {t('Wat is er nieuw')}</Link>
        <button onClick={() => window.dispatchEvent(new Event(RONDLEIDING_STARTEN))}><Sparkles size={18} /> {t('Rondleiding')}</button>
      </section>
      <section className="card stack">
        <p className="muted">
          {t('Ingelogd als {name} ({email})', { name: displayName ?? '', email: session?.user.email ?? '' })}
        </p>
        <button onClick={uitloggen}><LogOut size={18} /> {t('Uitloggen')}</button>
      </section>
      {!isStandalone() && (
        <Kaart id="installeren" titel={<><Download size={18} /> {device === 'desktop' ? t('Als app installeren') : t('Op je beginscherm zetten')}</>}>
          <p className="muted">
            {device === 'ios'
              ? t('Open Recepkes in Safari, tik op de deelknop en kies "Zet op beginscherm".')
              : device === 'android'
                ? t('Open het Chrome-menu (⋮) en kies "App installeren".')
                : t('Chrome of Edge: klik op het installeer-icoon rechts in de adresbalk. Safari op de Mac: Archief → "Voeg toe aan Dock".')}
          </p>
          <InstallButton />
        </Kaart>
      )}
    </main>
  );
}

/** Links binnen een kaart: zelfde groene kop met icoon als de kaarten zelf. */
function LinkRijen({ links }: { links: { to: string; icon: LucideIcon; label: string; extra?: string | null }[] }) {
  return (
    <ul className="sublist">
      {links.map((l) => (
        <li key={l.to}>
          <Link className="list-link" to={l.to}>
            <span className="link-title"><l.icon size={18} /> {l.label}</span>
            {l.extra && <span className="fold-extra muted small">{l.extra}</span>}
            <ChevronRight size={18} className="muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
