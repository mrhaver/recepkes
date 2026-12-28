// Aankondigingen van grote nieuwe functies. Een nieuwe bovenaan zetten = één pushmelding (soort 'nieuw') bij de
// eerstvolgende dagelijkse ronde; de uitleg staat in de app op #/nieuw (src/pages/Nieuw.tsx).
import type { Lang } from './taal.ts';

export interface Nieuws {
  /** Uniek; hiermee wordt onthouden dat de melding al verstuurd is */
  id: string;
  /** JJJJ-MM-DD van de uitrol; na een week wordt hij niet meer verstuurd */
  datum: string;
  melding: Record<Lang, string>;
}

export const NIEUWS: Nieuws[] = [
  {
    id: 'eigen-afdelingen',
    datum: '2026-12-28',
    melding: {
      brabants: 'Nieuw: deel oew boodschappenlijst in mee oew eigen afdelingen en volgorde. Tik om te kijken.',
      zeeuws: 'Nieuw: deel je boodschappenlieste in mie je eigen ofdeliengen en volgorde. Tik om te kieken.',
      nl: 'Nieuw: deel je boodschappenlijst in met je eigen afdelingen en volgorde. Tik om te kijken.',
    },
  },
  {
    id: 'uitgaven-wrapped',
    datum: '2026-12-28',
    melding: {
      brabants: 'Nieuw: bonnetjes scannen, zien wa ge uitgeeft en oew Recepkes Wrapped. Tik om te kijken.',
      zeeuws: 'Nieuw: bonnetjes scannen, zieë wa je uutgeeft en je Recepkes Wrapped. Tik om te kieken.',
      nl: 'Nieuw: bonnetjes scannen, zien wat je uitgeeft en je Recepkes Wrapped. Tik om te kijken.',
    },
  },
];

/** Wat nu verstuurd mag worden: van de afgelopen week. */
export const teMelden = (vandaag: string, lijst: Nieuws[] = NIEUWS) =>
  lijst.filter((n) => n.datum <= vandaag && Date.parse(vandaag) - Date.parse(n.datum) <= 7 * 864e5);
