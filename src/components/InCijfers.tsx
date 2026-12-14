import { BarChart3 } from 'lucide-react';
import { Kaart } from './Kaart';
import { statOverzicht } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { plural, t } from '../i18n';

/** Een klein overzicht van wat jullie de afgelopen 30 dagen deden. De rest van de statistieken is voor later (zie wiki). */
export function InCijfers() {
  const { data } = useAsync(() => statOverzicht(30));
  if (!data) return null;
  const n = (soort: string) => data.tellingen[soort] ?? 0;
  const regels = [
    n('boodschap_gekocht') > 0 && plural(n('boodschap_gekocht'), '{n} boodschap gekocht', '{n} boodschappen gekocht'),
    n('recept_naar_boodschappen') > 0 && plural(n('recept_naar_boodschappen'), '{n} keer een recept op de boodschappenlijst gezet', '{n} keer een recept op de boodschappenlijst gezet'),
    n('maaltijd_gepland') > 0 && plural(n('maaltijd_gepland'), '{n} maaltijd ingepland', '{n} maaltijden ingepland'),
    data.top_kaarten[0] && t('{kaart} het vaakst getoond ({n}×)', { kaart: data.top_kaarten[0].naam, n: data.top_kaarten[0].aantal }),
  ].filter(Boolean) as string[];
  if (!regels.length && !data.top_gekocht.length) return null;
  return (
    <Kaart id="in-cijfers" titel={<><BarChart3 size={18} /> {t('Jullie in cijfers')}</>} extra={t('30 dagen')}>
      <ul className="statistiek-regels">
        {regels.map((r) => <li key={r}>{r}</li>)}
      </ul>
      {data.top_gekocht.length > 0 && (
        <p className="small"><span className="muted">{t('Meest gekocht')}:</span> {data.top_gekocht.map((x) => x.naam).join(', ')}</p>
      )}
    </Kaart>
  );
}
