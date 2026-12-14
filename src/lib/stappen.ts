// Hoeveelheden in de bereidingsstappen meeschalen met het aantal personen ("voeg 200 g bloem toe").
import { formatQuantity, parseQuantity } from './quantity';

export type StapDeel = string | { hoeveelheid: string };

const GETAL = String.raw`(?:\d+[¼⅓½⅔¾]|\d+(?:[.,]\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+|[¼⅓½⅔¾])`;
// Alleen maten en hoeveelheden: geen minuten, graden of centimeters
const EENHEID = [
  'kilogram', 'kilo', 'kg', 'gram', 'gr', 'g', 'mg', 'milliliter', 'ml', 'cl', 'dl', 'liter', 'l',
  'eetlepels', 'eetlepel', 'el', 'theelepels', 'theelepel', 'tl', 'kopjes', 'kopje', 'koppen', 'kop',
  'blikjes', 'blikje', 'blikken', 'blik', 'teentjes', 'teentje', 'tenen', 'stuks', 'snufjes', 'snufje',
].join('|');
const PATROON = new RegExp(String.raw`(^|[^\p{L}\p{N}.,/])(${GETAL})(\s*[-–]\s*(${GETAL}))?(\s?)(${EENHEID})(?![\p{L}\p{N}])`, 'giu');

const leesGetal = (s: string) => parseQuantity(/^\d+[¼⅓½⅔¾]$/.test(s) ? `${s.slice(0, -1)} ${s.slice(-1)}` : s);

/** Splitst een stap in tekst en (geschaalde) hoeveelheden. Bij dezelfde porties blijft de tekst zoals hij is. */
export function schaalStap(stap: string, van: number | null | undefined, naar: number): StapDeel[] {
  if (!van || van <= 0 || van === naar) return [stap];
  const factor = naar / van;
  const delen: StapDeel[] = [];
  let vanaf = 0;
  for (const m of stap.matchAll(PATROON)) {
    const [heel, voor, a, , b, spatie, eenheid] = m;
    const x = leesGetal(a);
    const y = b ? leesGetal(b) : null;
    if (x == null || (b && y == null)) continue;
    const begin = m.index! + voor.length;
    if (begin > vanaf) delen.push(stap.slice(vanaf, begin));
    const getal = formatQuantity(x * factor) + (y != null ? `–${formatQuantity(y * factor)}` : '');
    delen.push({ hoeveelheid: `${getal}${spatie}${eenheid}` });
    vanaf = m.index! + heel.length;
  }
  if (vanaf < stap.length) delen.push(stap.slice(vanaf));
  return delen;
}
