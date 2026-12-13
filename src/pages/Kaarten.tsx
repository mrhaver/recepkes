import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift, Lock, Plus, Search, WalletCards } from 'lucide-react';
import { useAsync } from '../lib/useAsync';
import { getAiQuota } from '../lib/api';
import {
  STANDAARDKLEUR, geldigheid, lijstKaarten, opgebruikt, sorteer, staart, tekstKleur, toonBedrag, vandaagISO,
  type Kaart, type KaartSoort,
} from '../lib/kaarten';
import { t } from '../i18n';

const TAB_KEY = 'recepkes-kaarten-tab';

export function KaartTegel({ kaart, vandaag }: { kaart: Kaart; vandaag: string }) {
  const kleur = kaart.color ?? STANDAARDKLEUR;
  const status = geldigheid(kaart.expires_on, vandaag);
  const leeg = opgebruikt(kaart, vandaag);
  return (
    <Link to={`/kaarten/${kaart.id}`} className={`kaart-tegel${leeg ? ' leeg' : ''}`} style={{ background: kleur, color: tekstKleur(kleur) }}>
      <span className="kaart-naam">{kaart.name}</span>
      {kaart.kind === 'cadeaukaart' && kaart.balance_cents != null && <span className="kaart-saldo">{toonBedrag(kaart.balance_cents)}</span>}
      <span className="kaart-voet">
        {/* Een label (verlopen, binnenkort, op) is belangrijker dan de laatste cijfers */}
        {!(status === 'verlopen' || status === 'binnenkort' || kaart.balance_cents === 0) && (
          <span className="kaart-staart">•••• {staart(kaart.number)}</span>
        )}
        <span className="kaart-tekens">
          {status === 'verlopen' && <span className="kaart-label rood">{t('Verlopen')}</span>}
          {status === 'binnenkort' && <span className="kaart-label oranje">{t('Verloopt binnenkort')}</span>}
          {status !== 'verlopen' && kaart.balance_cents === 0 && <span className="kaart-label">{t('Op')}</span>}
          {!kaart.household_id && <Lock size={14} aria-label={t('Alleen voor jou')} />}
        </span>
      </span>
    </Link>
  );
}

/** Kaarten: klantenkaarten en cadeaukaarten van jou en je huishouden. */
export default function Kaarten() {
  const { data, error } = useAsync(lijstKaarten);
  const { data: quota } = useAsync(getAiQuota);
  // Kaarten pas vanaf Hulpkok, met een maximum (bestaande kaarten blijven bruikbaar)
  const geenKaarten = quota?.max_cards === 0;
  const vol = !geenKaarten && quota?.max_cards != null && (quota.cards ?? 0) >= quota.max_cards;
  const toevoegen = !geenKaarten && !vol;
  const [tab, setTab] = useState<KaartSoort>(() => (localStorage.getItem(TAB_KEY) as KaartSoort) || 'klantenkaart');
  const [zoek, setZoek] = useState('');
  const vandaag = vandaagISO();

  const kies = (k: KaartSoort) => {
    setTab(k);
    localStorage.setItem(TAB_KEY, k);
  };

  const perSoort = useMemo(() => {
    const alle = sorteer(data ?? [], vandaag);
    return { klantenkaart: alle.filter((k) => k.kind === 'klantenkaart'), cadeaukaart: alle.filter((k) => k.kind === 'cadeaukaart') };
  }, [data, vandaag]);
  const lijst = perSoort[tab].filter((k) => !zoek.trim() || k.name.toLowerCase().includes(zoek.trim().toLowerCase()));
  const bruikbaar = lijst.filter((k) => !opgebruikt(k, vandaag));
  const op = lijst.filter((k) => opgebruikt(k, vandaag));
  const tegoed = perSoort.cadeaukaart.filter((k) => !opgebruikt(k, vandaag)).reduce((s, k) => s + (k.balance_cents ?? 0), 0);
  const binnenkort = perSoort.cadeaukaart.filter((k) => !opgebruikt(k, vandaag) && geldigheid(k.expires_on, vandaag) === 'binnenkort');

  return (
    <main className="page kaarten-pagina">
      <header className="row between">
        <h1>{t('Kaarten')}</h1>
        {toevoegen ? (
          <Link className="button primary" to={`/kaarten/nieuw?soort=${tab}`}><Plus size={18} /> {t('Toevoegen')}</Link>
        ) : (
          <button className="primary" disabled><Plus size={18} /> {t('Toevoegen')}</button>
        )}
      </header>
      {geenKaarten && (
        <p className="notice">
          <Lock size={14} /> {t('Kaarten zitten in Hulpkok en Chef-kok. Kaarten die je al had, kun je gewoon blijven gebruiken.')}{' '}
          <Link to="/abonnement">{t('Bekijk abonnementen')}</Link>
        </p>
      )}
      {vol && (
        <p className="notice">
          {t('Je hebt het maximum van {n} kaarten voor {plan} bereikt.', { n: quota!.max_cards!, plan: quota!.plan_name })}{' '}
          <Link to="/abonnement">{t('Bekijk abonnementen')}</Link>
        </p>
      )}

      <div className="segment" role="tablist">
        <button role="tab" aria-selected={tab === 'klantenkaart'} className={tab === 'klantenkaart' ? 'actief' : ''} onClick={() => kies('klantenkaart')}>
          <WalletCards size={16} /> {t('Klantenkaarten')} {perSoort.klantenkaart.length > 0 && <span className="teller">{perSoort.klantenkaart.length}</span>}
        </button>
        <button role="tab" aria-selected={tab === 'cadeaukaart'} className={tab === 'cadeaukaart' ? 'actief' : ''} onClick={() => kies('cadeaukaart')}>
          <Gift size={16} /> {t('Cadeaukaarten')} {perSoort.cadeaukaart.length > 0 && <span className="teller">{perSoort.cadeaukaart.length}</span>}
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">{t('Laden…')}</p>}

      {tab === 'cadeaukaart' && perSoort.cadeaukaart.length > 0 && (
        <div className="card tegoed">
          <span className="muted small">{t('Totaal tegoed')}</span>
          <strong>{toonBedrag(tegoed)}</strong>
          {binnenkort.length > 0 && (
            <span className="small oranje-tekst">
              {binnenkort.length === 1
                ? t('{naam} verloopt binnenkort: gebruik hem op tijd.', { naam: binnenkort[0].name })
                : t('{n} kaarten verlopen binnenkort: gebruik ze op tijd.', { n: binnenkort.length })}
            </span>
          )}
        </div>
      )}

      {perSoort[tab].length > 6 && (
        <label className="zoek">
          <Search size={18} />
          <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder={t('Zoek een kaart')} aria-label={t('Zoek een kaart')} />
        </label>
      )}

      {data && perSoort[tab].length === 0 && (
        <div className="card stack leeg-kaarten">
          {tab === 'klantenkaart' ? (
            <>
              <p><strong>{t('Nog geen klantenkaarten')}</strong></p>
              <p className="muted">{t('Zet je Bonuskaart, Jumbo-kaart, Lidl Plus en andere klantenkaarten hier. Aan de kassa laat je de streepjescode zien. Deel je ze met je huishouden, dan heeft iedereen ze bij de hand.')}</p>
            </>
          ) : (
            <>
              <p><strong>{t('Nog geen cadeaukaarten')}</strong></p>
              <p className="muted">{t('Bewaar cadeaukaarten met hun tegoed, pincode en vervaldatum, zodat je ze niet vergeet te gebruiken.')}</p>
            </>
          )}
          {toevoegen && <Link className="button primary" to={`/kaarten/nieuw?soort=${tab}`}><Plus size={18} /> {t('Kaart toevoegen')}</Link>}
        </div>
      )}

      <div className="kaarten-raster">
        {bruikbaar.map((k) => <KaartTegel key={k.id} kaart={k} vandaag={vandaag} />)}
      </div>
      {op.length > 0 && (
        <>
          <h3 className="cat">{t('Op of verlopen')}</h3>
          <div className="kaarten-raster">
            {op.map((k) => <KaartTegel key={k.id} kaart={k} vandaag={vandaag} />)}
          </div>
        </>
      )}
    </main>
  );
}
