import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, CalendarDays, Check, ChefHat, Heart, Languages, ShoppingCart, Sparkles, Users, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { getAiQuota, type AiQuota } from '../lib/api';
import { listPlans, type Plan } from '../lib/betalen';
import { GOED_DOEL_PROCENT, kenmerken, prijsTekst } from '../lib/abonnementen';
import { t } from '../i18n';
import { gebruik } from '../lib/analytics';

/** Window-event om de rondleiding opnieuw te starten (bv. vanuit Meer). */
export const RONDLEIDING_STARTEN = 'recepkes-rondleiding';
const GEZIEN = 'recepkes-rondleiding-gezien';

function gezien(userId: string, meta: Record<string, unknown> | undefined): boolean {
  if (meta?.rondleiding_gezien) return true;
  try {
    return localStorage.getItem(`${GEZIEN}-${userId}`) === '1';
  } catch {
    return false;
  }
}

function markeerGezien(userId: string) {
  try {
    localStorage.setItem(`${GEZIEN}-${userId}`, '1');
  } catch {
    /* geen opslag */
  }
  // Ook bij het account, zodat hij op een ander toestel niet opnieuw komt
  supabase.auth.updateUser({ data: { rondleiding_gezien: true } }).catch(() => {});
}

interface Stap {
  icoon: ReactNode;
  titel: string;
  tekst: string;
  limiet?: string | null;
}

/** Per dag of per week, afhankelijk van het abonnement. */
function per(q: AiQuota | null, n: number): string {
  return q?.period === 'week' ? t('{n} per week', { n }) : t('{n} per dag', { n });
}

function stappen(q: AiQuota | null): Stap[] {
  const importLimiet = q ? (q.import_limit !== undefined ? q.import_limit : q.limit) : undefined;
  return [
    {
      icoon: <ChefHat size={36} />,
      titel: t('Chefke, je kookhulp'),
      tekst: t('Vraag Chefke om ideeën, een weekmenu of wat je met je restjes kunt maken. Plak een link naar een recept en Chefke zet het voor je klaar.'),
      limiet: q?.chat_limit === 0 ? null : q?.chat_limit == null ? (q ? t('Onbeperkt chatten') : null) : (q.period === 'week' ? t('Chatten met Chefke: {n} berichten per week', { n: q.chat_limit }) : t('Chatten met Chefke: {n} berichten per dag', { n: q.chat_limit })),
    },
    {
      icoon: <BookOpen size={36} />,
      titel: t('Al je recepten bij elkaar'),
      tekst: t('Voeg recepten toe van een foto (kookboek, screenshot), een link (website of Instagram) of typ ze zelf in. Je ziet direct wat je voor hoeveel personen nodig hebt.'),
      limiet: q
        ? [
            q.max_recipes == null ? t('Onbeperkt recepten') : t('Tot {n} recepten', { n: q.max_recipes }),
            importLimiet == null ? t('Chefke leest onbeperkt recepten in') : t('Chefke leest recepten in (foto of link): {aantal}', { aantal: per(q, importLimiet) }),
          ].join(' · ')
        : null,
    },
    {
      icoon: <CalendarDays size={36} />,
      titel: t('Weekmenu'),
      tekst: t('Plan wat je wanneer eet. Met één tik gaan alle ingrediënten van de week op de boodschappenlijst.'),
    },
    {
      icoon: <ShoppingCart size={36} />,
      titel: t('Boodschappenlijst'),
      tekst: t('Eén lijst voor het hele huis, netjes per afdeling. Vink af in de winkel en zie per recept hoeveel er al in het mandje ligt. Plak een briefje of foto en Chefke zet het op de lijst.'),
      limiet:
        q?.shopping_limit === 0 ? null : q?.shopping_limit == null ? null : t('Boodschappen uit tekst of foto: {aantal}', { aantal: per(q, q.shopping_limit) }),
    },
    {
      icoon: <Users size={36} />,
      titel: t('Samen met je huishouden'),
      tekst: t('Nodig je huisgenoten uit onder Meer. Iedereen ziet dezelfde recepten, hetzelfde weekmenu en dezelfde boodschappenlijst.'),
    },
    {
      icoon: <Languages size={36} />,
      titel: t('Helemaal van jou'),
      tekst: t('Kies onder Meer je taal (Brabants, Zeeuws-Vlaams of Nederlands) en welke knoppen je onderin wilt zien.'),
    },
  ];
}

/**
 * Rondleiding voor nieuwe gebruikers: de eerste keer op de startpagina vragen we of je hem wilt.
 * Laat zien wat je met je huidige abonnement kunt, en aan het eind wat Hulpkok en Chef-kok extra geven.
 */
export function Rondleiding() {
  const { session, household } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [vraag, setVraag] = useState(false);
  const [stap, setStap] = useState<number | null>(null);
  const [quota, setQuota] = useState<AiQuota | null>(null);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const userId = session?.user.id;
  // Vegen: naar links = volgende stap, naar rechts = vorige
  const veeg = useRef<{ x: number; y: number } | null>(null);
  const [terug, setTerug] = useState(false); // schuift de nieuwe stap van links in

  // Eerste keer op de startpagina: even wachten (andere berichten gaan voor), dan vragen
  useEffect(() => {
    if (!userId || !household || pathname !== '/chef' || gezien(userId, session?.user.user_metadata)) return;
    const timer = window.setTimeout(() => {
      if (!document.querySelector('.bericht-achter')) setVraag(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [userId, household, pathname, session]);

  // Opnieuw starten vanuit Meer
  useEffect(() => {
    const start = () => {
      setVraag(false);
      setStap(0);
    };
    window.addEventListener(RONDLEIDING_STARTEN, start);
    return () => window.removeEventListener(RONDLEIDING_STARTEN, start);
  }, []);

  const open = vraag || stap !== null;
  useEffect(() => {
    if (!open) return;
    getAiQuota().then(setQuota).catch(() => {});
    listPlans().then(setPlans).catch(() => {});
  }, [open]);

  if (!userId || !open) return null;

  const sluit = () => {
    gebruik(stap === null ? 'Rondleiding overgeslagen' : 'Rondleiding gesloten');
    markeerGezien(userId);
    setVraag(false);
    setStap(null);
  };

  if (stap === null)
    return (
      <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="rl-vraag" onClick={sluit}>
        <div className="sheet rondleiding" onClick={(e) => e.stopPropagation()}>
          <Sparkles size={36} className="rl-icoon" />
          <h2 id="rl-vraag">{t('Welkom bij Recepkes!')}</h2>
          <p>{t('Zal ik je in een paar stappen laten zien wat je allemaal kunt?')}</p>
          <button className="primary" onClick={() => { gebruik('Rondleiding gestart'); setVraag(false); setStap(0); }}>{t('Rondleiding starten')}</button>
          <button className="link" onClick={sluit}>{t('Nee, bedankt')}</button>
          <p className="muted small">{t('Je vindt de rondleiding later ook onder Meer.')}</p>
        </div>
      </div>
    );

  const lijst = stappen(quota);
  const totaal = lijst.length + 1;
  const laatste = stap >= lijst.length;
  const naar = (n: number) => {
    setTerug(n < stap);
    setStap(n);
  };
  const betaald = (plans ?? []).filter((p) => p.price_cents > 0);
  const huidig = quota?.plan_name;

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="rl-titel">
      <div
        className="sheet rondleiding"
        onTouchStart={(e: TouchEvent) => { veeg.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e: TouchEvent) => {
          const start = veeg.current;
          veeg.current = null;
          if (!start) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return; // geen duidelijke veeg opzij (bv. scrollen)
          if (dx < 0 && !laatste) naar(stap + 1);
          else if (dx > 0 && stap > 0) naar(stap - 1);
        }}
      >
        <div className="row between">
          <span className="muted small">{t('Stap {n} van {totaal}', { n: stap + 1, totaal })}</span>
          <button className="icon" onClick={sluit} aria-label={t('Sluiten')}><X size={20} /></button>
        </div>
        {!laatste ? (
          <div className={`rl-stap${terug ? ' terug' : ''}`} key={stap}>
            <span className="rl-icoon">{lijst[stap].icoon}</span>
            <h2 id="rl-titel">{lijst[stap].titel}</h2>
            <p>{lijst[stap].tekst}</p>
            {lijst[stap].limiet && huidig && (
              <p className="rl-limiet small">{t('Met {plan}: {limiet}', { plan: huidig, limiet: lijst[stap].limiet! })}</p>
            )}
          </div>
        ) : (
          <div className="rl-stap" key="abonnementen">
            <h2 id="rl-titel">{t('Meer nodig?')}</h2>
            <p>
              {quota?.plan === 'afwasser'
                ? t('Je gebruikt nu Afwasser: gratis, met van alles een beetje.')
                : huidig
                  ? t('Je gebruikt nu {plan}.', { plan: huidig })
                  : null}{' '}
              {t('Hulpkok heeft alles, met ruime limieten. Chef-kok heeft echt alles.')}
            </p>
            {betaald.map((p) => (
              <section key={p.id} className="rl-plan">
                <h3 className="row between">
                  <span>{p.name}</span>
                  <span className="rl-prijs">{prijsTekst(p)}</span>
                </h3>
                <ul className="plan-kenmerken">
                  {kenmerken(p).map((k) => <li key={k}><Check size={14} /> {k}</li>)}
                </ul>
              </section>
            ))}
            <p className="goed-doel">
              <Heart size={16} /> {t('{procent}% van elk abonnement gaat naar de Voedselbank en Stichting Armoedefonds.', { procent: GOED_DOEL_PROCENT })}
            </p>
          </div>
        )}
        <div className="rl-stippen" aria-hidden="true">
          {Array.from({ length: totaal }, (_, i) => <span key={i} className={i === stap ? 'actief' : ''} />)}
        </div>
        <div className="row between">
          {stap > 0 ? <button onClick={() => naar(stap - 1)}>{t('Vorige')}</button> : <span />}
          {laatste ? (
            <div className="row">
              <button onClick={() => { sluit(); navigate('/abonnement'); }}>{t('Abonnementen')}</button>
              <button className="primary" onClick={sluit}>{t('Klaar')}</button>
            </div>
          ) : (
            <button className="primary" onClick={() => naar(stap + 1)}>{t('Volgende')}</button>
          )}
        </div>
      </div>
    </div>
  );
}
