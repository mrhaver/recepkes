import { useEffect, useState } from 'react';
import { Bell, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getAiQuota } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { t } from '../i18n';
import { Kaart } from './Kaart';
import { isIOS, isStandalone } from '../lib/install';
import {
  bewaarVoorkeuren, haalVoorkeuren, huidigAbonnement, proefmelding, pushOndersteund, zetAan, zetUit,
  type AanResultaat, type Soort, type Voorkeuren,
} from '../lib/push';

const LABELS: Record<Soort, () => string> = {
  recept: () => t('Een huisgenoot voegt een recept toe'),
  boodschappen: () => t('Iets op de boodschappenlijst gezet'),
  afgevinkt: () => t('Boodschappen afgevinkt'),
  weekmenu: () => t('Iets op het weekmenu gezet'),
  huisgenoot: () => t('Er komt iemand bij het huishouden'),
  vandaag: () => t('Wat jullie vanavond eten: het diner uit het weekmenu (rond 15:00)'),
  herinnering: () => t('Een seintje als je een tijdje niet in de app bent geweest'),
  aanvraag: () => t('Iemand vraagt om mee te doen (als je beheerder bent)'),
  uitgaven: () => t('Wat jullie aan boodschappen uitgaven (eind van de week en de maand)'),
  nieuw: () => t('Nieuwe functies in Recepkes'),
};
const ORDE: Soort[] = ['recept', 'boodschappen', 'afgevinkt', 'weekmenu', 'huisgenoot', 'aanvraag', 'vandaag', 'uitgaven', 'herinnering', 'nieuw'];
const DAGEN = [2, 3, 5, 7, 14];

/** Instellingen → Meldingen: aan/uit op dit toestel en welke soorten je wilt krijgen. */
export function Meldingen() {
  const ondersteund = pushOndersteund();
  const iosZonderBeginscherm = isIOS() && !isStandalone();
  const [aan, setAan] = useState<boolean | null>(null);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);
  const [voorkeuren, setVoorkeuren] = useState<Voorkeuren | null>(null);
  const { data: quota } = useAsync(getAiQuota);

  useEffect(() => {
    if (!ondersteund) return;
    huidigAbonnement().then((s) => setAan(!!s && Notification.permission === 'granted')).catch(() => setAan(false));
    haalVoorkeuren().then(setVoorkeuren).catch(() => {});
  }, [ondersteund]);

  const uitleg: Record<Exclude<AanResultaat, 'aan'>, string> = {
    geweigerd: t('Meldingen zijn geblokkeerd voor Recepkes. Zet ze aan in de instellingen van je telefoon of browser.'),
    'niet-ingesteld': t('Meldingen staan nog niet aan op de server. Probeer het later nog eens.'),
    'niet-ondersteund': t('Deze browser ondersteunt geen meldingen.'),
  };

  async function wissel() {
    setBezig(true);
    setMelding(null);
    try {
      if (aan) {
        await zetUit();
        setAan(false);
      } else {
        const r = await zetAan();
        setAan(r === 'aan');
        if (r !== 'aan') setMelding(uitleg[r]);
      }
    } catch (e) {
      setMelding(t('Dat lukte niet: {error}', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBezig(false);
    }
  }

  async function wijzig(v: Voorkeuren) {
    const oud = voorkeuren;
    setVoorkeuren(v);
    try {
      await bewaarVoorkeuren(v);
    } catch {
      setVoorkeuren(oud);
      setMelding(t('Opslaan lukte niet. Probeer het nog eens.'));
    }
  }

  async function proef() {
    setMelding(null);
    try {
      const n = await proefmelding();
      setMelding(n ? t('Proefmelding verstuurd.') : t('Er ging geen melding de deur uit. Zet meldingen op dit toestel opnieuw aan.'));
    } catch {
      setMelding(t('Proefmelding lukte niet. Probeer het later nog eens.'));
    }
  }

  return (
    <Kaart id="meldingen" titel={<><Bell size={18} /> {t('Meldingen')}</>} extra={quota?.meldingen === false ? undefined : aan === null ? undefined : aan ? t('Aan') : t('Uit')}>
      {quota?.meldingen === false ? (
        <p className="muted small">
          <Lock size={14} /> {t('Meldingen zitten in Hulpkok en Chef-kok.')} <Link to="/abonnement">{t('Bekijk abonnementen')}</Link>
        </p>
      ) : !ondersteund || iosZonderBeginscherm ? (
        <p className="muted small">
          {iosZonderBeginscherm
            ? t('Op de iPhone werken meldingen alleen als Recepkes op je beginscherm staat. Zet hem daar op en open hem vanaf daar.')
            : uitleg['niet-ondersteund']}
        </p>
      ) : (
        <>
          <label className="row check-row">
            <input type="checkbox" checked={!!aan} disabled={aan === null || bezig} onChange={wissel} />
            {t('Meldingen op dit toestel')}
          </label>
          {melding && <p className="small" role="status">{melding}</p>}
          {aan && voorkeuren && (
            <>
              <p className="muted small">{t('Welke meldingen wil je krijgen? Dit geldt voor al je toestellen. Van wat je zelf doet krijg je geen melding.')}</p>
              {ORDE.map((s) => (
                <label key={s} className="row check-row">
                  <input
                    type="checkbox"
                    checked={!voorkeuren.off.includes(s)}
                    onChange={(e) =>
                      wijzig({ ...voorkeuren, off: e.target.checked ? voorkeuren.off.filter((x) => x !== s) : [...voorkeuren.off, s] })
                    }
                  />
                  {LABELS[s]()}
                </label>
              ))}
              {!voorkeuren.off.includes('herinnering') && (
                <label className="field">
                  <span className="field-label">{t('Seintje na')}</span>
                  <select
                    value={voorkeuren.herinnering_dagen}
                    onChange={(e) => wijzig({ ...voorkeuren, herinnering_dagen: Number(e.target.value) })}
                  >
                    {DAGEN.map((d) => <option key={d} value={d}>{t('{n} dagen', { n: d })}</option>)}
                  </select>
                </label>
              )}
              <button onClick={proef}>{t('Stuur een proefmelding')}</button>
            </>
          )}
          <p className="muted small">{t('Log je uit, dan krijg je op dit toestel geen meldingen meer.')}</p>
        </>
      )}
    </Kaart>
  );
}
