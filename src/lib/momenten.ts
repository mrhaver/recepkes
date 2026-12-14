// Momenten van de dag in het weekmenu. Het diner is de standaard (en waar de dagelijkse melding naar kijkt).
import { t } from '../i18n';

export const MOMENTEN = ['ontbijt', 'tussendoor', 'lunch', 'diner', 'snack', 'toetje'] as const;
export type Moment = (typeof MOMENTEN)[number];
export const STANDAARD_MOMENT: Moment = 'diner';

export function momentLabel(m: Moment | string | undefined): string {
  switch (m) {
    case 'ontbijt': return t('Ontbijt');
    case 'tussendoor': return t('Tussendoor');
    case 'lunch': return t('Lunch');
    case 'snack': return t('Snack');
    case 'toetje': return t('Toetje');
    default: return t('Diner');
  }
}

export const momentVolgorde = (m: string | undefined) => {
  const i = MOMENTEN.indexOf((m ?? STANDAARD_MOMENT) as Moment);
  return i < 0 ? MOMENTEN.indexOf(STANDAARD_MOMENT) : i;
};
