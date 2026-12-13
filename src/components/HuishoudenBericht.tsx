import { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { t } from '../i18n';

interface Bericht {
  kind: 'verwijderd' | 'huishouden_verwijderd' | 'toegelaten' | 'geweigerd';
  household_name: string | null;
  by_name: string | null;
}

/** Gebeurtenis om de berichten opnieuw op te halen, bv. als een aanvraag is geweigerd terwijl de app open staat. */
export const BERICHTEN_OPHALEN = 'recepkes-berichten';

/** Tekst van een bericht. */
export function berichtTekst(b: Bericht): string {
  const naam = b.household_name ?? '';
  const door = b.by_name?.trim();
  switch (b.kind) {
    case 'verwijderd':
      return door
        ? t('{door} heeft je uit het huishouden "{naam}" gehaald. Je ziet de recepten, boodschappen en het weekmenu daarvan niet meer.', { door, naam })
        : t('Een beheerder heeft je uit het huishouden "{naam}" gehaald. Je ziet de recepten, boodschappen en het weekmenu daarvan niet meer.', { naam });
    case 'huishouden_verwijderd':
      return t('Het huishouden "{naam}" is verwijderd door het beheer van Recepkes, met alle recepten, boodschappen en het weekmenu.', { naam });
    case 'toegelaten':
      return door
        ? t('{door} heeft je toegelaten tot "{naam}". Welkom!', { door, naam })
        : t('Je bent toegelaten tot "{naam}". Welkom!', { naam });
    case 'geweigerd':
      return t('Je aanvraag om bij "{naam}" te komen is niet goedgekeurd.', { naam });
  }
}

/**
 * Wat er met je huishouden gebeurde terwijl je weg was (eruit gehaald, huishouden verwijderd, aanvraag goedgekeurd
 * of geweigerd). Elk bericht zie je één keer: de database gooit het weg zodra de app het ophaalt.
 */
export function HuishoudenBericht() {
  const { session, household } = useAuth();
  const [berichten, setBerichten] = useState<Bericht[]>([]);
  const sleutel = session ? `${session.user.id}|${household?.id ?? ''}` : '';

  useEffect(() => {
    if (!sleutel) return;
    const ophalen = () =>
      supabase.rpc('take_household_notices').then(({ data }) => {
        if (Array.isArray(data) && data.length) setBerichten((oud) => [...oud, ...(data as Bericht[])]);
      });
    ophalen();
    window.addEventListener(BERICHTEN_OPHALEN, ophalen);
    return () => window.removeEventListener(BERICHTEN_OPHALEN, ophalen);
  }, [sleutel]);

  if (!berichten.length) return null;
  const titel = berichten.some((b) => b.kind === 'toegelaten') && berichten.every((b) => b.kind === 'toegelaten')
    ? t('Goed nieuws')
    : t('Er is iets veranderd');
  return (
    <div className="bericht-achter" role="dialog" aria-modal="true" aria-labelledby="bericht-titel">
      <div className="card stack bericht">
        <h2 id="bericht-titel"><Info size={20} /> {titel}</h2>
        {berichten.map((b, i) => <p key={i}>{berichtTekst(b)}</p>)}
        <button className="primary" onClick={() => setBerichten([])}>{t('Oké')}</button>
      </div>
    </div>
  );
}
