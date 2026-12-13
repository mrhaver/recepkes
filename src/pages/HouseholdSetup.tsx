import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Clock, Home, Plus, UserPlus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { clearPendingInvite, pendingInvite } from '../lib/invite';
import { t } from '../i18n';
import { uitloggen } from '../lib/push';
import { BERICHTEN_OPHALEN } from '../components/HuishoudenBericht';

interface CodeInfo {
  name: string;
  toegang: 'open' | 'goedkeuren';
}
interface Aanvraag {
  household_name: string;
}

function foutTekst(message: string): string {
  if (message.includes('Onbekende uitnodigingscode')) return t('Deze uitnodigingscode kennen we niet. Kijk of je hem goed hebt overgenomen.');
  return message;
}

/**
 * Welkom: nog geen huishouden. Uitgenodigd? Dan staat aansluiten voorop (met de naam van het huishouden) en
 * kan een eigen huishouden beginnen nog wel, maar ingeklapt. Anders staat een nieuw huishouden voorop en kun je
 * met een code ergens aansluiten.
 */
export default function HouseholdSetup() {
  const { refresh, error: loadError } = useAuth();
  const [name, setName] = useState('');
  const [householdName, setHouseholdName] = useState('');
  const [invited] = useState(() => Boolean(pendingInvite()));
  const [code, setCode] = useState(pendingInvite() ?? '');
  const [info, setInfo] = useState<CodeInfo | null | undefined>(undefined); // undefined = nog niet bekend
  const [aanvraag, setAanvraag] = useState<Aanvraag | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Naam van het huishouden bij de code opzoeken (even wachten tot er niet meer getypt wordt)
  useEffect(() => {
    const c = code.trim();
    setInfo(undefined);
    if (c.length < 4) return;
    const id = setTimeout(async () => {
      const { data } = await supabase.rpc('invite_info', { p_code: c });
      setInfo((data as CodeInfo | null) ?? null);
    }, 350);
    return () => clearTimeout(id);
  }, [code]);

  // Openstaande aanvraag? Kijk regelmatig of een beheerder al heeft beslist.
  const kijkAanvraag = useCallback(async () => {
    const { data, error } = await supabase.rpc('my_join_request');
    if (error) return setAanvraag(null);
    const nu = (data as Aanvraag | null) ?? null;
    setAanvraag((was) => {
      if (was && !nu) {
        // Er is beslist: toegelaten (dan is er nu een huishouden) of geweigerd (dan komt er een bericht)
        refresh();
        window.dispatchEvent(new Event(BERICHTEN_OPHALEN));
      }
      return nu;
    });
  }, [refresh]);
  useEffect(() => {
    kijkAanvraag();
    const id = setInterval(kijkAanvraag, 15000);
    const zichtbaar = () => document.visibilityState === 'visible' && kijkAanvraag();
    document.addEventListener('visibilitychange', zichtbaar);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', zichtbaar);
    };
  }, [kijkAanvraag]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('create_household', { p_name: householdName, p_display_name: name });
    setBusy(false);
    if (error?.message.includes('duplicate key')) {
      // Je bent al lid van een huishouden: opnieuw laden in plaats van een foutmelding
      await refresh();
      setError(t('Je bent al lid van een huishouden. Lukt het niet om verder te gaan, zie de melding hieronder.'));
    } else if (error) setError(error.message);
    else {
      clearPendingInvite();
      await refresh();
    }
  }

  async function join(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('household_join', { p_code: code.trim(), p_display_name: name });
    setBusy(false);
    if (error?.message.includes('AL_LID')) await refresh();
    else if (error) setError(foutTekst(error.message));
    else {
      clearPendingInvite();
      if (data === 'aangevraagd') await kijkAanvraag();
      else await refresh();
    }
  }

  async function intrekken() {
    setBusy(true);
    await supabase.rpc('cancel_join_request');
    setBusy(false);
    setAanvraag(null);
  }

  const doelNaam = info?.name;
  const goedkeuren = info?.toegang === 'goedkeuren';
  const joinLabel = doelNaam
    ? goedkeuren ? t('Toegang vragen bij "{name}"', { name: doelNaam }) : t('Aansluiten bij "{name}"', { name: doelNaam })
    : t('Aansluiten');
  const codeStatus =
    code.trim().length < 4 ? null
    : info === undefined ? <p className="muted small">{t('Code opzoeken…')}</p>
    : info === null ? <p className="error small">{t('Deze uitnodigingscode kennen we niet. Kijk of je hem goed hebt overgenomen.')}</p>
    : (
      <p className="code-huishouden">
        <Home size={18} /> {t('Huishouden')}: <strong>{info.name}</strong>
      </p>
    );
  const goedkeurenUitleg = goedkeuren && (
    <p className="muted small">{t('Een beheerder van "{name}" moet je eerst toelaten. Je krijgt bericht zodra dat gebeurd is.', { name: doelNaam ?? '' })}</p>
  );

  const naamVeld = (
    <label className="card">
      {t('Jouw naam')}
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('bv. Frank')} autoComplete="given-name" />
    </label>
  );

  const createFields = (
    <>
      <label>
        {t('Naam huishouden')}
        <input required value={householdName} onChange={(e) => setHouseholdName(e.target.value)} placeholder={t('bv. Familie Jansen')} />
      </label>
      <button className={invited ? '' : 'primary'} disabled={busy || !name}>
        <Plus size={18} /> {t('Aanmaken')}
      </button>
    </>
  );

  if (aanvraag === undefined) return <main className="page center">{t('Laden…')}</main>;

  if (aanvraag) {
    return (
      <main className="page narrow">
        <h1>{t('Welkom!')}</h1>
        <section className="card stack uitnodiging">
          <h2><Clock size={20} /> {t('Wachten op goedkeuring')}</h2>
          <p>{t('Je hebt gevraagd om bij "{name}" te komen. Een beheerder moet je nog toelaten. Je krijgt bericht zodra dat gebeurd is: laat de app open of kom later terug.', { name: aanvraag.household_name })}</p>
          <button onClick={intrekken} disabled={busy}>{t('Aanvraag intrekken')}</button>
        </section>
        <button className="link" onClick={uitloggen}>{t('Uitloggen')}</button>
      </main>
    );
  }

  return (
    <main className="page narrow">
      <h1>{t('Welkom!')}</h1>
      <p className="muted">{t('Recepten, boodschappenlijst en weekmenu deel je met je huishouden.')}</p>

      {invited ? (
        <>
          <form className="card stack uitnodiging" onSubmit={join}>
            <p className="muted small">{t('Je bent uitgenodigd voor')}</p>
            <h2 className="uitnodiging-naam">{doelNaam ?? (info === null ? t('Onbekend huishouden') : '…')}</h2>
            {info === null && <p className="error small">{t('Deze uitnodigingscode kennen we niet. Kijk of je hem goed hebt overgenomen.')}</p>}
            <label>
              {t('Jouw naam')}
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('bv. Frank')} autoComplete="given-name" />
            </label>
            {goedkeurenUitleg}
            <button className="primary" disabled={busy || !name || !info}>
              <UserPlus size={18} /> {joinLabel}
            </button>
            <p className="muted small">{t('Uitnodigingscode')}: <span className="code">{code}</span></p>
          </form>
          <details className="card ander-huishouden">
            <summary>{t('Liever een eigen huishouden beginnen?')}</summary>
            <form className="stack" onSubmit={create}>
              <p className="muted small">{t('Dan doe je niet mee met de uitnodiging. Je kunt later altijd nog overstappen.')}</p>
              {!name && <p className="muted small">{t('Vul hierboven eerst je naam in.')}</p>}
              {createFields}
            </form>
          </details>
        </>
      ) : (
        <>
          {naamVeld}
          <form className="card stack" onSubmit={create}>
            <h2>{t('Nieuw huishouden')}</h2>
            {createFields}
          </form>
          <form className="card stack ander-huishouden" onSubmit={join}>
            <h2 className="klein">{t('Heb je een uitnodigingscode?')}</h2>
            <p className="muted small">{t('Sluit dan aan bij het huishouden van wie je uitnodigde.')}</p>
            <label>
              {t('Uitnodigingscode')}
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={t('bv. 3FA9C21B')}
                autoCapitalize="characters" autoComplete="off" />
            </label>
            {codeStatus}
            {goedkeurenUitleg}
            <button disabled={busy || !name || !info}>{joinLabel}</button>
          </form>
        </>
      )}
      {error && <p className="error">{error}</p>}
      {loadError && <p className="error">{loadError}</p>}
      <button className="link" onClick={uitloggen}>{t('Uitloggen')}</button>
    </main>
  );
}
