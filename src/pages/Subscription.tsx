import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock, CreditCard, Heart } from 'lucide-react';
import { getAiQuota, type AiQuota } from '../lib/api';
import { listPlans, openPortal, paymentsEnabled, startCheckout } from '../lib/betalen';
import { useAsync } from '../lib/useAsync';
import { t } from '../i18n';
import { GOED_DOEL_PROCENT, kenmerken, prijsTekst } from '../lib/abonnementen';

/** Abonnement kiezen of beheren (Stripe). Zonder gekoppelde Stripe-sleutel: alleen het overzicht. */
export default function Subscription() {
  const [params] = useSearchParams();
  const paid = params.get('betaald') === '1';
  const { data: plans, error } = useAsync(listPlans);
  const [quota, setQuota] = useState<AiQuota | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    paymentsEnabled().then(setEnabled);
    let tries = 0;
    let timer: number | undefined;
    // Na betalen komt de melding van Stripe soms een paar tellen later binnen: even blijven kijken
    const load = () => getAiQuota().then((q) => {
      setQuota(q);
      if (paid && !q?.has_subscription && ++tries < 8) timer = window.setTimeout(load, 2000);
    });
    load();
    return () => clearTimeout(timer);
  }, [paid]);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError((e as Error).message);
      setBusy(null);
    }
  }

  const hasSub = quota?.has_subscription === true;
  const until = quota?.plan_until ? new Date(quota.plan_until).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  return (
    <main className="page">
      <Link to="/instellingen" className="back-link"><ArrowLeft size={18} /> {t('Meer')}</Link>
      <h1>{t('Abonnement')}</h1>
      {paid && <p className="notice">{hasSub ? t('Bedankt! Je abonnement is bijgewerkt.') : t('Bedankt! Je betaling wordt verwerkt, dat duurt meestal maar een paar tellen.')}</p>}
      {quota?.stripe_status === 'past_due' && <p className="error">{t('De laatste betaling is mislukt. Werk je betaalgegevens bij, anders stopt je abonnement.')}</p>}
      {error && <p className="error">{error}</p>}
      {enabled === false && (
        <section className="card stack binnenkort" role="note">
          <h2><Clock size={20} /> {t('Wisselen kan nog niet')}</h2>
          <p>{t('Je kunt nu nog niet zelf van abonnement wisselen. Daar wordt aan gewerkt: binnenkort kies en betaal je hier zelf een abonnement.')}</p>
          <p className="muted small">{t('Wil je nu al een ander abonnement? Vraag het aan de beheerder van Recepkes.')}</p>
        </section>
      )}

      {plans?.map((p) => {
        const current = quota?.plan === p.id;
        return (
          <section key={p.id} className={`card stack plan-card${current ? ' current' : ''}`}>
            <h2 className="row between">
              <span>{p.name}</span>
              {current && <span className="plan-badge"><Check size={14} /> {t('Huidig')}</span>}
            </h2>
            <strong>{prijsTekst(p)}</strong>
            <ul className="plan-kenmerken">
              {kenmerken(p).map((k) => <li key={k}><Check size={14} /> {k}</li>)}
            </ul>
            {enabled && p.price_cents > 0 && !current && (
              <button className={hasSub ? '' : 'primary'} disabled={busy != null} onClick={() => run(p.id, () => (hasSub ? openPortal() : startCheckout(p.id)))}>
                {busy === p.id ? t('Even geduld…') : hasSub ? t('Wissel naar {naam}', { naam: p.name }) : t('Kies {naam}', { naam: p.name })}
              </button>
            )}
            {enabled === false && p.price_cents > 0 && !current && (
              <button disabled>{t('Binnenkort te kiezen')}</button>
            )}
          </section>
        );
      })}

      <p className="goed-doel">
        <Heart size={16} /> {t('{procent}% van elk abonnement gaat naar de Voedselbank en Stichting Armoedefonds.', { procent: GOED_DOEL_PROCENT })}
      </p>

      {enabled && hasSub && (
        <section className="card stack">
          {until && <p>{quota?.stripe_status === 'active' || quota?.stripe_status === 'trialing' ? t('Wordt verlengd op {datum}.', { datum: until }) : t('Loopt tot {datum}.', { datum: until })}</p>}
          <button disabled={busy != null} onClick={() => run('portal', openPortal)}>
            <CreditCard size={18} /> {busy === 'portal' ? t('Even geduld…') : t('Abonnement beheren of opzeggen')}
          </button>
          <p className="muted small">{t('Je regelt dit veilig bij Stripe: wisselen, opzeggen, betaalmethode en facturen.')}</p>
        </section>
      )}
      {actionError && <p className="error">{actionError}</p>}
    </main>
  );
}
