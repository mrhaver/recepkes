import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Gift, Plus, ScanLine, Search, WalletCards } from 'lucide-react';
import { useAuth } from '../lib/auth';
import {
  MERKEN, STANDAARDKLEUR, bewaarKaart, echtFormat, haalKaart, leesBedrag, merk, nummerFout, raadFormat, tekstKleur,
  type CodeSoort, type KaartSoort, type Merk,
} from '../lib/kaarten';
import { Streepjescode } from '../components/Streepjescode';
import { Scanner, type ScanResultaat } from '../components/Scanner';
import { t } from '../i18n';

const FORMATEN: { id: CodeSoort; label: () => string }[] = [
  { id: 'auto', label: () => t('Automatisch') },
  { id: 'ean13', label: () => 'EAN-13' },
  { id: 'ean8', label: () => 'EAN-8' },
  { id: 'upc', label: () => 'UPC' },
  { id: 'code128', label: () => 'Code 128' },
  { id: 'code39', label: () => 'Code 39' },
  { id: 'itf', label: () => 'ITF' },
  { id: 'qr', label: () => t('QR-code') },
  { id: 'tekst', label: () => t('Alleen het nummer') },
];
const KLEUREN = ['#2f6b4f', '#00a0e2', '#0050aa', '#fdc513', '#e30613', '#f37021', '#7a1f3d', '#1f1f1f'];

const centNaarTekst = (c: number | null) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));

/** Kaart toevoegen (#/kaarten/nieuw) of bewerken (#/kaarten/:id/bewerken). */
export default function KaartForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { session, household } = useAuth();
  const nieuw = !id;

  const [stap, setStap] = useState<'kies' | 'gegevens'>(nieuw ? 'kies' : 'gegevens');
  const [soort, setSoort] = useState<KaartSoort>(params.get('soort') === 'cadeaukaart' ? 'cadeaukaart' : 'klantenkaart');
  const [merkId, setMerkId] = useState<string | null>(null);
  const [naam, setNaam] = useState('');
  const [nummer, setNummer] = useState('');
  const [format, setFormat] = useState<CodeSoort>('auto');
  const [kleur, setKleur] = useState(STANDAARDKLEUR);
  const [delen, setDelen] = useState(true);
  const [saldo, setSaldo] = useState('');
  const [verloopt, setVerloopt] = useState('');
  const [pin, setPin] = useState('');
  const [notitie, setNotitie] = useState('');
  const [eigenaar, setEigenaar] = useState(true);
  const [zoek, setZoek] = useState('');
  const [scannen, setScannen] = useState(false);
  const [gescand, setGescand] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [geladen, setGeladen] = useState(nieuw);

  // Bestaande kaart inladen
  useEffect(() => {
    if (!id) return;
    haalKaart(id).then((k) => {
      if (!k) return setFout(t('Deze kaart bestaat niet (meer), of is niet met je gedeeld.'));
      setSoort(k.kind);
      setMerkId(k.brand);
      setNaam(k.name);
      setNummer(k.number);
      setFormat(k.format);
      setKleur(k.color ?? STANDAARDKLEUR);
      setDelen(Boolean(k.household_id));
      setSaldo(centNaarTekst(k.balance_cents));
      setVerloopt(k.expires_on ?? '');
      setPin(k.pin ?? '');
      setNotitie(k.note ?? '');
      setEigenaar(k.owner_id === session?.user.id);
      setGeladen(true);
    });
  }, [id, session]);

  function kiesMerk(m: Merk | null) {
    setMerkId(m?.id ?? null);
    setNaam(m?.name ?? '');
    setKleur(m?.color ?? STANDAARDKLEUR);
    // Klantenkaarten deel je meestal met het huishouden, een cadeaukaart is vaak van jezelf
    setDelen(soort === 'klantenkaart');
    setStap('gegevens');
  }

  const gevonden = useCallback((r: ScanResultaat) => {
    setScannen(false);
    setNummer(r.nummer);
    setFormat(r.format);
    setGescand(true);
  }, []);

  const merken = useMemo(
    () => MERKEN.filter((m) => m.kind === soort && (!zoek.trim() || m.name.toLowerCase().includes(zoek.trim().toLowerCase()))),
    [soort, zoek],
  );
  const codeFout = nummerFout(nummer, format);
  const voorbeeldFormat = format === 'auto' ? raadFormat(nummer) : format;

  async function bewaar(e: FormEvent) {
    e.preventDefault();
    setFout(null);
    const cent = saldo.trim() ? leesBedrag(saldo) : null;
    if (saldo.trim() && cent == null) return setFout(t('Het tegoed klopt niet. Vul een bedrag in, bv. 25 of 12,50.'));
    if (codeFout) return setFout(codeFout);
    setBezig(true);
    try {
      const k = await bewaarKaart(
        {
          household_id: delen ? household?.id ?? null : null,
          kind: soort,
          brand: merkId,
          name: naam.trim(),
          number: nummer,
          format,
          color: kleur,
          pin: soort === 'cadeaukaart' && pin.trim() ? pin.trim() : null,
          balance_cents: soort === 'cadeaukaart' ? cent : null,
          expires_on: soort === 'cadeaukaart' && verloopt ? verloopt : null,
          note: notitie.trim() || null,
        },
        id,
      );
      navigate(`/kaarten/${k.id}`, { replace: true });
    } catch (err) {
      setBezig(false);
      const m = (err as Error).message;
      setFout(
        m.includes('ALLEEN_EIGENAAR')
          ? t('Alleen wie de kaart toevoegde kan het delen aanpassen.')
          : m.includes('KAARTEN:')
            ? t('Kaarten zitten in Hulpkok en Chef-kok.')
            : m.includes('KAARTLIMIET:')
              ? t('Je hebt het maximum aantal kaarten voor je abonnement bereikt.')
              : m,
      );
    }
  }

  const terug = nieuw ? '/kaarten' : `/kaarten/${id}`;

  if (stap === 'kies') {
    return (
      <main className="page kaart-form">
        <Link to="/kaarten" className="back-link"><ArrowLeft size={18} /> {t('Kaarten')}</Link>
        <h1>{t('Kaart toevoegen')}</h1>
        <div className="soort-keuze">
          <button className={soort === 'klantenkaart' ? 'actief' : ''} onClick={() => setSoort('klantenkaart')} aria-pressed={soort === 'klantenkaart'}>
            <WalletCards size={22} />
            <strong>{t('Klantenkaart')}</strong>
            <span className="muted small">{t('Voor punten, korting en aanbiedingen')}</span>
          </button>
          <button className={soort === 'cadeaukaart' ? 'actief' : ''} onClick={() => setSoort('cadeaukaart')} aria-pressed={soort === 'cadeaukaart'}>
            <Gift size={22} />
            <strong>{t('Cadeaukaart')}</strong>
            <span className="muted small">{t('Met tegoed om te besteden')}</span>
          </button>
        </div>
        <label className="zoek">
          <Search size={18} />
          <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder={t('Zoek een winkel')} aria-label={t('Zoek een winkel')} />
        </label>
        <div className="merken-raster">
          {merken.map((m) => (
            <button key={m.id} className="merk-tegel" style={{ background: m.color, color: tekstKleur(m.color) }} onClick={() => kiesMerk(m)}>
              {m.name}
            </button>
          ))}
          <button className="merk-tegel eigen" onClick={() => kiesMerk(null)}>
            <Plus size={18} /> {soort === 'klantenkaart' ? t('Andere klantenkaart') : t('Andere cadeaukaart')}
          </button>
        </div>
      </main>
    );
  }

  if (!geladen) return <main className="page center">{fout ?? t('Laden…')}</main>;
  const gekozenMerk = merk(merkId);

  return (
    <main className="page kaart-form">
      {nieuw ? (
        <button className="back-link link" onClick={() => setStap('kies')}><ArrowLeft size={18} /> {t('Andere kaart kiezen')}</button>
      ) : (
        <Link to={terug} className="back-link"><ArrowLeft size={18} /> {naam || t('Kaart')}</Link>
      )}
      <h1>{nieuw ? (gekozenMerk ? gekozenMerk.name : soort === 'klantenkaart' ? t('Nieuwe klantenkaart') : t('Nieuwe cadeaukaart')) : t('Kaart bewerken')}</h1>

      <form className="stack" onSubmit={bewaar}>
        <section className="card stack">
          <label>
            {t('Naam')}
            <input required maxLength={60} value={naam} onChange={(e) => setNaam(e.target.value)} placeholder={soort === 'klantenkaart' ? t('bv. Bonuskaart') : t('bv. VVV-bon van oma')} />
          </label>
          <label>
            {t('Kaartnummer')}
            <div className="row">
              <input className="grow kaartnummer-invoer" required value={nummer} onChange={(e) => { setNummer(e.target.value); setGescand(false); }}
                placeholder={t('Het nummer onder de streepjescode')} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
              <button type="button" onClick={() => setScannen(true)} aria-label={t('Kaart scannen')}><ScanLine size={18} /> {t('Scan')}</button>
            </div>
          </label>
          {gescand && <p className="small groen-tekst">{t('Gescand! Kijk of het nummer klopt met je kaart.')}</p>}
          {nummer.trim() && !codeFout && voorbeeldFormat !== 'tekst' && (
            <div className="code-voorbeeld"><Streepjescode nummer={nummer} format={voorbeeldFormat} klein /></div>
          )}
          {codeFout && <p className="error small">{codeFout}</p>}
          <details className="meer-opties" open={format !== 'auto'}>
            <summary>{t('Soort code')}: {FORMATEN.find((f) => f.id === format)?.label()}{format === 'auto' && nummer.trim() ? ` (${FORMATEN.find((f) => f.id === echtFormat({ number: nummer, format }))?.label()})` : ''}</summary>
            <select value={format} onChange={(e) => setFormat(e.target.value as CodeSoort)} aria-label={t('Soort code')}>
              {FORMATEN.map((f) => <option key={f.id} value={f.id}>{f.label()}</option>)}
            </select>
            <p className="muted small">{t('Scan je de kaart, dan kiest de app de juiste soort. Leest de kassa hem niet, probeer dan een andere soort.')}</p>
          </details>
        </section>

        {soort === 'cadeaukaart' && (
          <section className="card stack">
            <label>
              {t('Tegoed')}
              <input inputMode="decimal" value={saldo} onChange={(e) => setSaldo(e.target.value)} placeholder={t('bv. 25,00')} />
            </label>
            <label>
              {t('Geldig tot')}
              <input type="date" value={verloopt} onChange={(e) => setVerloopt(e.target.value)} />
            </label>
            <label>
              {t('Pincode of activeringscode')}
              <input value={pin} onChange={(e) => setPin(e.target.value)} maxLength={20} autoComplete="off" spellCheck={false} />
            </label>
            <p className="muted small">{t('De pincode ziet iedereen die deze kaart kan zien. Deel de kaart dus alleen als dat goed is.')}</p>
          </section>
        )}

        <section className="card stack">
          <span>{t('Kleur')}</span>
          <div className="kleuren" role="radiogroup" aria-label={t('Kleur')}>
            {[...new Set([...(gekozenMerk ? [gekozenMerk.color] : []), ...KLEUREN])].map((c) => (
              <button type="button" key={c} role="radio" aria-checked={kleur === c} className={`kleur${kleur === c ? ' gekozen' : ''}`}
                style={{ background: c }} onClick={() => setKleur(c)} aria-label={c} />
            ))}
            <input type="color" value={kleur} onChange={(e) => setKleur(e.target.value)} aria-label={t('Eigen kleur')} />
          </div>
          <label>
            {t('Notitie')}
            <textarea rows={2} maxLength={500} value={notitie} onChange={(e) => setNotitie(e.target.value)}
              placeholder={soort === 'klantenkaart' ? t('bv. op naam van Anne') : t('bv. gekregen van oma, alleen in de winkel')} />
          </label>
          <label className="row check-row">
            <input type="checkbox" checked={delen} disabled={!eigenaar} onChange={(e) => setDelen(e.target.checked)} />
            <span className="check-label">
              {t('Delen met je huishouden')}
              <span className="muted small block">
                {!eigenaar
                  ? t('Alleen wie de kaart toevoegde kan het delen aanpassen.')
                  : delen ? t('Iedereen in je huishouden ziet en gebruikt deze kaart.') : t('Alleen jij ziet deze kaart, ook als je van huishouden wisselt.')}
              </span>
            </span>
          </label>
        </section>

        {fout && <p className="error" role="alert">{fout}</p>}
        <button className="primary" disabled={bezig || !naam.trim() || !nummer.trim()}>{bezig ? t('Even geduld…') : t('Opslaan')}</button>
      </form>

      {scannen && <Scanner onGevonden={gevonden} onSluiten={() => setScannen(false)} />}
    </main>
  );
}
