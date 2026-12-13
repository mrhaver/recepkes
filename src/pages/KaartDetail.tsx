import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, Eye, EyeOff, Lock, Maximize2, Pencil, Trash2, Users, X } from 'lucide-react';
import { useAsync } from '../lib/useAsync';
import { useAuth } from '../lib/auth';
import {
  STANDAARDKLEUR, echtFormat, geldigheid, gebruikt, haalKaart, leesBedrag, tekstKleur, toonBedrag, toonNummer,
  vandaagISO, verwijderKaart, zetSaldo,
} from '../lib/kaarten';
import { Streepjescode } from '../components/Streepjescode';
import { t } from '../i18n';

/** Scherm aan houden zolang de kaart in beeld is (aan de kassa gaat het scherm anders net uit). */
function useSchermAan() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const vraag = async () => {
      try {
        lock = await (navigator as Navigator & { wakeLock?: { request: (s: 'screen') => Promise<{ release: () => Promise<void> }> } })
          .wakeLock?.request('screen') ?? null;
      } catch {
        /* niet ondersteund of niet toegestaan */
      }
    };
    vraag();
    const zichtbaar = () => document.visibilityState === 'visible' && vraag();
    document.addEventListener('visibilitychange', zichtbaar);
    return () => {
      document.removeEventListener('visibilitychange', zichtbaar);
      lock?.release().catch(() => {});
    };
  }, []);
}

const datum = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });

export default function KaartDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { session } = useAuth();
  const { data: kaart, error, loading, setData } = useAsync(() => haalKaart(id!), [id]);
  const [groot, setGroot] = useState(false);
  const [toonPin, setToonPin] = useState(false);
  const [bedrag, setBedrag] = useState('');
  const [melding, setMelding] = useState<string | null>(null);
  const [gekopieerd, setGekopieerd] = useState(false);
  useSchermAan();

  // Laatst gebruikt bijwerken, zodat je vaste kaarten bovenaan staan
  useEffect(() => {
    if (id) gebruikt(id).catch(() => {});
  }, [id]);

  if (error) return <main className="page"><p className="error">{error}</p></main>;
  if (loading) return <main className="page center">{t('Laden…')}</main>;
  if (!kaart) {
    return (
      <main className="page stack">
        <Link to="/kaarten" className="back-link"><ArrowLeft size={18} /> {t('Kaarten')}</Link>
        <p>{t('Deze kaart bestaat niet (meer), of is niet met je gedeeld.')}</p>
      </main>
    );
  }

  const kleur = kaart.color ?? STANDAARDKLEUR;
  const format = echtFormat(kaart);
  const status = geldigheid(kaart.expires_on, vandaagISO());
  const mijn = kaart.owner_id === session?.user.id;

  async function afschrijven(e: FormEvent) {
    e.preventDefault();
    const cent = leesBedrag(bedrag);
    if (cent == null || cent <= 0) return setMelding(t('Vul een bedrag in, bv. 12,50.'));
    const nieuw = Math.max(0, (kaart!.balance_cents ?? 0) - cent);
    await zetSaldo(kaart!.id, nieuw);
    setData({ ...kaart!, balance_cents: nieuw });
    setBedrag('');
    setMelding(t('{bedrag} afgeschreven. Nog {saldo} over.', { bedrag: toonBedrag(cent), saldo: toonBedrag(nieuw) }));
  }

  async function weg() {
    if (!confirm(t('"{naam}" verwijderen? Ook je huisgenoten zien hem dan niet meer.', { naam: kaart!.name }))) return;
    await verwijderKaart(kaart!.id);
    navigate('/kaarten', { replace: true });
  }

  async function kopieer() {
    await navigator.clipboard?.writeText(kaart!.number).catch(() => {});
    setGekopieerd(true);
    setTimeout(() => setGekopieerd(false), 1500);
  }

  return (
    <main className="page kaart-pagina">
      <Link to="/kaarten" className="back-link"><ArrowLeft size={18} /> {t('Kaarten')}</Link>

      <section className="kaart-groot" style={{ background: kleur, color: tekstKleur(kleur) }}>
        <h1>{kaart.name}</h1>
        <span className="small">
          {kaart.household_id ? <><Users size={14} /> {t('Gedeeld met je huishouden')}</> : <><Lock size={14} /> {t('Alleen voor jou')}</>}
        </span>
      </section>

      <section className="card code-vlak">
        {format !== 'tekst' && (
          <button className="code-knop" onClick={() => setGroot(true)} aria-label={t('Code groot tonen')}>
            <Streepjescode nummer={kaart.number} format={format} />
            <span className="vergroot"><Maximize2 size={16} /></span>
          </button>
        )}
        <div className="row between nummer-rij">
          <span className="kaartnummer">{toonNummer(kaart.number)}</span>
          <button className="icon" onClick={kopieer} aria-label={t('Nummer kopiëren')} title={t('Nummer kopiëren')}><Copy size={18} /></button>
        </div>
        {gekopieerd && <span className="muted small">{t('Gekopieerd')}</span>}
        <p className="muted small">{t('Leest de kassa hem niet? Zet je scherm wat lichter of tik op de code om hem groter te maken.')}</p>
      </section>

      {kaart.kind === 'cadeaukaart' && (
        <section className="card stack">
          <div className="row between">
            <span className="muted">{t('Tegoed')}</span>
            <strong className="saldo-groot">{kaart.balance_cents != null ? toonBedrag(kaart.balance_cents) : t('Onbekend')}</strong>
          </div>
          {kaart.expires_on && (
            <div className="row between">
              <span className="muted">{t('Geldig tot')}</span>
              <span className={status === 'verlopen' ? 'rood-tekst' : status === 'binnenkort' ? 'oranje-tekst' : ''}>
                {datum(kaart.expires_on)}
                {status === 'verlopen' && ` · ${t('verlopen')}`}
                {status === 'binnenkort' && ` · ${t('binnenkort')}`}
              </span>
            </div>
          )}
          {kaart.pin && (
            <div className="row between">
              <span className="muted">{t('Pincode')}</span>
              <span className="row">
                <span className="kaartnummer">{toonPin ? kaart.pin : '••••'}</span>
                <button className="icon" onClick={() => setToonPin(!toonPin)} aria-label={toonPin ? t('Pincode verbergen') : t('Pincode tonen')}>
                  {toonPin ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </div>
          )}
          {kaart.balance_cents != null && kaart.balance_cents > 0 && (
            <form className="row afschrijven" onSubmit={afschrijven}>
              <input inputMode="decimal" value={bedrag} onChange={(e) => setBedrag(e.target.value)} placeholder={t('Besteed, bv. 12,50')} aria-label={t('Besteed bedrag')} />
              <button disabled={!bedrag.trim()}>{t('Afschrijven')}</button>
            </form>
          )}
          {melding && <p className="small" role="status">{melding}</p>}
        </section>
      )}

      {kaart.note && <p className="card notitie">{kaart.note}</p>}

      <div className="row knoppen">
        <Link className="button" to={`/kaarten/${kaart.id}/bewerken`}><Pencil size={18} /> {t('Bewerken')}</Link>
        <button className="danger" onClick={weg}><Trash2 size={18} /> {t('Verwijderen')}</button>
      </div>
      {!mijn && kaart.household_id && <p className="muted small">{t('Een huisgenoot heeft deze kaart toegevoegd.')}</p>}

      {groot && (
        <div className="code-scherm" role="dialog" aria-modal="true" onClick={() => setGroot(false)}>
          <button className="icon code-scherm-dicht" aria-label={t('Sluiten')}><X size={26} /></button>
          <div className="code-scherm-inhoud">
            <Streepjescode nummer={kaart.number} format={format} />
            <span className="kaartnummer">{toonNummer(kaart.number)}</span>
            <span className="muted small">{kaart.name}</span>
          </div>
        </div>
      )}
    </main>
  );
}
