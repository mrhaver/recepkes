import { useEffect, type ReactNode } from 'react';
import { ChevronLeft, Gift, LayoutList, ReceiptEuro, Tag } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { wrappedOpen } from '../../supabase/functions/_shared/uitgaven';
import { toISODate } from '../lib/dates';
import { gebruik } from '../lib/analytics';
import { t } from '../i18n';

/** Korte visuele uitleg van wat er nieuw is; hier komt de melding "nieuw" op uit. Nieuwste bovenaan. */
export default function Nieuw() {
  const navigate = useNavigate();
  useEffect(() => gebruik('Wat is er nieuw bekeken'), []);
  return (
    <main className="page">
      <header className="row between">
        <button className="link" onClick={() => navigate(-1)}>
          <ChevronLeft size={20} /> {t('Terug')}
        </button>
      </header>
      <h1>{t('Wat is er nieuw')}</h1>

      <Kaart icoon={<LayoutList size={18} />} titel={t('Afdelingen')} naar="/afdelingen" knop={t('Stel je afdelingen in')}
        uitleg={t('Kies de afdelingen van Recepkes of maak je eigen lijst, in de volgorde waarin je door de winkel loopt.')}>
        <div className="nieuw-rijen"><span>1. 🥦</span><span>2. 🧀</span><span>3. 🥖</span></div>
      </Kaart>

      <Kaart icoon={<ReceiptEuro size={18} />} titel={t('Uitgaven')} naar="/uitgaven" knop={t('Scan je eerste bon')}
        uitleg={t('Maak een foto van je kassabon en zie per week, maand of jaar wat je uitgeeft, en waaraan. Chefke denkt mee over besparen.')}>
        <div className="nieuw-staven">{[35, 60, 45, 80, 55, 100].map((h, i) => <span key={i} style={{ height: `${h}%` }} />)}</div>
      </Kaart>

      {wrappedOpen(toISODate(new Date())) && (
        <Kaart icoon={<Gift size={18} />} titel={t('Recepkes Wrapped')} naar="/wrapped" knop={t('Bekijk jullie jaar')}
          uitleg={t('Jullie jaar in cijfers: favoriete gerechten, boodschappen en meer. Alleen deze week.')}>
          <div className="nieuw-tegels"><span>🍝</span><span>🛒</span><span>⭐</span></div>
        </Kaart>
      )}

      <Kaart icoon={<Tag size={18} />} titel={t('Aanbiedingen')} naar="/aanbiedingen" knop={t('Kies je winkels')}
        uitleg={t('Onder je boodschappenlijst zie je wat in de aanbieding is. Je kunt het ook aan Chefke vragen.')}>
        <div className="nieuw-prijs"><s>€ 1,95</s> <strong>€ 1,50</strong></div>
      </Kaart>

      <p className="muted small">{t('Geen melding meer bij nieuwe functies? Zet hem uit bij Meer → Meldingen.')}</p>
    </main>
  );
}

function Kaart({ icoon, titel, uitleg, naar, knop, children }: {
  icoon: ReactNode; titel: string; uitleg: string; naar: string; knop: string; children: ReactNode;
}) {
  return (
    <section className="card stack">
      <div className="nieuw-beeld" aria-hidden="true">{children}</div>
      <h3>{icoon} {titel}</h3>
      <p>{uitleg}</p>
      <Link className="button primary" to={naar}>{knop}</Link>
    </section>
  );
}
