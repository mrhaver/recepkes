import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowRightLeft, Clock } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { clearPendingInvite, savePendingInvite } from '../lib/invite';
import { supabase } from '../lib/supabase';
import { t } from '../i18n';

interface SwitchInfo {
  target: { name: string; toegang?: 'open' | 'goedkeuren' } | null;
  same?: boolean;
  /** Je hebt al toegang gevraagd bij dit huishouden */
  requested?: boolean;
  current: {
    name: string;
    role: 'beheerder' | 'lid';
    display_name: string | null;
    other_admins: number;
    others: { user_id: string; display_name: string | null }[];
    subscription: boolean;
  } | null;
}

function melding(message: string): string {
  if (message.includes('KIES_BEHEERDER')) return t('Kies eerst wie de nieuwe beheerder wordt.');
  if (message.includes('ABONNEMENT_LOOPT')) return t('Er loopt nog een betaald abonnement. Zeg dat eerst op onder Abonnement.');
  if (message.includes('AL_LID')) return t('Je zit al in dit huishouden.');
  if (message.includes('Onbekende uitnodigingscode')) return t('Deze uitnodigingscode klopt niet.');
  return message;
}

/**
 * Uitnodigingslink (#/meedoen/<code>) of zelf een code invullen (#/meedoen).
 * Je hoort bij hooguit één huishouden: zit je al ergens, dan kies je hier expliciet of je overstapt.
 */
export default function JoinInvite() {
  const { code } = useParams();
  const { loading, session, household, refresh } = useAuth();
  const navigate = useNavigate();
  const [invoer, setInvoer] = useState('');
  const [info, setInfo] = useState<SwitchInfo | null>(null);
  const [nieuweBeheerder, setNieuweBeheerder] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  // Nog niet ingelogd of nog geen huishouden: code onthouden, na inloggen/aanmelden gaat het hier verder
  useEffect(() => {
    if (code && !loading && (!session || !household)) savePendingInvite(code);
  }, [code, loading, session, household]);

  useEffect(() => {
    if (!code || !session || !household) return;
    supabase.rpc('household_switch_info', { p_code: code }).then(({ data, error }) => {
      if (error) setFout(melding(error.message));
      else setInfo(data as SwitchInfo);
    });
  }, [code, session, household]);

  if (loading) return <main className="page center">{t('Laden…')}</main>;
  // Nog niet ingelogd of nog geen huishouden: inloggen/aanmelden en daarna aanschuiven met de onthouden code
  if (!session || !household) return <Navigate to="/" replace />;

  const blijven = () => {
    clearPendingInvite();
    navigate('/recepten', { replace: true });
  };

  if (!code) {
    const zoek = (e: FormEvent) => {
      e.preventDefault();
      if (invoer.trim()) navigate(`/meedoen/${encodeURIComponent(invoer.trim().toUpperCase())}`);
    };
    return (
      <main className="page narrow stack">
        <h1>{t('Ander huishouden')}</h1>
        <p>{t('Vul de uitnodigingscode van het andere huishouden in. Je ziet eerst wat er gebeurt voordat je overstapt.')}</p>
        <form className="card stack" onSubmit={zoek}>
          <label className="field">
            <span className="field-label">{t('Uitnodigingscode')}</span>
            <input value={invoer} onChange={(e) => setInvoer(e.target.value)} autoCapitalize="characters" autoComplete="off" required />
          </label>
          <button className="primary" type="submit">{t('Verder')}</button>
        </form>
        <button className="link" onClick={() => navigate(-1)}>{t('Terug')}</button>
      </main>
    );
  }

  if (household.invite_code === code.toUpperCase() || info?.same) {
    clearPendingInvite();
    return <Navigate to="/recepten" replace />;
  }
  if (!info) return <main className="page center">{fout ?? t('Laden…')}</main>;
  if (!info.target || !info.current) {
    return (
      <main className="page narrow center stack">
        <h1>{t('Uitnodiging')}</h1>
        <p>{t('Deze uitnodigingscode klopt niet.')}</p>
        <button className="primary" onClick={blijven}>{t('Naar Recepkes')}</button>
      </main>
    );
  }

  const huidig = info.current;
  const doel = info.target.name;
  const alleen = huidig.others.length === 0;
  const moetKiezen = huidig.role === 'beheerder' && huidig.other_admins === 0 && huidig.others.length > 1;
  const opvolger = huidig.role === 'beheerder' && huidig.other_admins === 0 && huidig.others.length === 1 ? huidig.others[0] : null;
  const geblokkeerd = (alleen && huidig.subscription) || (moetKiezen && !nieuweBeheerder);
  const goedkeuren = info.target.toegang === 'goedkeuren';

  async function intrekken() {
    setBezig(true);
    await supabase.rpc('cancel_join_request');
    setBezig(false);
    blijven();
  }

  if (info.requested) {
    return (
      <main className="page narrow stack">
        <h1>{t('Uitnodiging voor "{doel}"', { doel })}</h1>
        <section className="card stack uitnodiging">
          <h2><Clock size={20} /> {t('Wachten op goedkeuring')}</h2>
          <p>{t('Je hebt gevraagd om bij "{doel}" te komen. Zodra een beheerder je toelaat, stap je over. Tot die tijd blijf je gewoon in "{huidig}".', { doel, huidig: huidig.name })}</p>
          {alleen && <p className="muted small">{t('Daarna wordt "{huidig}" verwijderd, want er blijft niemand over.', { huidig: huidig.name })}</p>}
        </section>
        <button className="primary" onClick={blijven}>{t('Naar Recepkes')}</button>
        <button onClick={intrekken} disabled={bezig}>{t('Aanvraag intrekken')}</button>
      </main>
    );
  }

  async function overstappen() {
    if (alleen && !confirm(goedkeuren
      ? t('Zodra je wordt toegelaten, wordt "{huidig}" verwijderd, met alle recepten, boodschappen en het weekmenu. Weet je het zeker?', { huidig: huidig.name })
      : t('"{huidig}" wordt verwijderd, met alle recepten, boodschappen en het weekmenu. Weet je het zeker?', { huidig: huidig.name }))) return;
    setBezig(true);
    setFout(null);
    const { data, error } = await supabase.rpc('switch_household', {
      p_code: code,
      p_display_name: huidig.display_name,
      p_new_admin: moetKiezen ? nieuweBeheerder : null,
    });
    setBezig(false);
    if (error) return setFout(melding(error.message));
    clearPendingInvite();
    if (data === null) {
      // Dit huishouden keurt nieuwe leden eerst goed: het is een aanvraag geworden
      setInfo({ ...info!, requested: true });
      return;
    }
    await refresh();
    navigate('/recepten', { replace: true });
  }

  return (
    <main className="page narrow stack">
      <h1>{t('Uitnodiging voor "{doel}"', { doel })}</h1>
      <p>
        {t('Je zit nu in "{huidig}". Je kunt maar bij één huishouden horen. Stap je over naar "{doel}", dan zie je de recepten, boodschappen en het weekmenu van "{huidig}" niet meer.', { huidig: huidig.name, doel })}
      </p>

      {goedkeuren && (
        <p className="muted">{t('Bij "{doel}" moet een beheerder je eerst toelaten. Tot die tijd blijf je in "{huidig}".', { doel, huidig: huidig.name })}</p>
      )}
      {alleen && (
        <div className="card stack waarschuwing">
          <strong>{t('"{huidig}" wordt verwijderd', { huidig: huidig.name })}</strong>
          <p>{t('Je bent de enige in "{huidig}". Stap je over, dan wordt dit huishouden verwijderd, met alle recepten, boodschappen en het weekmenu.', { huidig: huidig.name })}</p>
          {huidig.subscription && (
            <p>
              {t('Er loopt nog een betaald abonnement. Zeg dat eerst op onder Abonnement.')} <Link to="/abonnement">{t('Abonnement')}</Link>
            </p>
          )}
        </div>
      )}
      {opvolger && (
        <p className="card">{t('Jij bent de beheerder. {naam} wordt dan de beheerder van "{huidig}".', { naam: opvolger.display_name || t('Naamloos'), huidig: huidig.name })}</p>
      )}
      {moetKiezen && (
        <label className="card field">
          <span className="field-label">{t('Jij bent de beheerder. Wie wordt de nieuwe beheerder van "{huidig}"?', { huidig: huidig.name })}</span>
          <select value={nieuweBeheerder} onChange={(e) => setNieuweBeheerder(e.target.value)}>
            <option value="">{t('Kies iemand…')}</option>
            {huidig.others.map((o) => <option key={o.user_id} value={o.user_id}>{o.display_name || t('Naamloos')}</option>)}
          </select>
        </label>
      )}

      {fout && <p role="alert">{fout}</p>}
      <button className={alleen ? 'danger danger-fill' : 'primary'} disabled={bezig || geblokkeerd} onClick={overstappen}>
        <ArrowRightLeft size={18} />{' '}
        {goedkeuren
          ? t('Toegang vragen bij "{name}"', { name: doel })
          : alleen ? t('Verwijderen en overstappen naar "{doel}"', { doel }) : t('Overstappen naar "{doel}"', { doel })}
      </button>
      <button onClick={blijven}>{t('Blijven in "{huidig}"', { huidig: huidig.name })}</button>
    </main>
  );
}
