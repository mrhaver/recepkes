// Kaarten: klantenkaarten en cadeaukaarten (tabel `cards`). Gedeeld met het huishouden of alleen voor jezelf.
import { supabase } from './supabase';
import { t } from '../i18n';
import { gebruik } from './analytics';
import { statLog } from './api';

export type KaartSoort = 'klantenkaart' | 'cadeaukaart';
export type CodeSoort = 'auto' | 'ean13' | 'ean8' | 'upc' | 'code128' | 'code39' | 'itf' | 'qr' | 'tekst';

export interface Kaart {
  id: string;
  owner_id: string;
  household_id: string | null;
  kind: KaartSoort;
  brand: string | null;
  name: string;
  number: string;
  format: CodeSoort;
  color: string | null;
  pin: string | null;
  balance_cents: number | null;
  expires_on: string | null; // JJJJ-MM-DD
  note: string | null;
  last_used_at: string | null;
  created_at: string;
}

export type KaartInvoer = Omit<Kaart, 'id' | 'owner_id' | 'last_used_at' | 'created_at'>;

/** Bekende kaarten: alleen naam en een kleur (geen logo's). De code-soort raadt de app aan het nummer, of komt van de scan. */
export interface Merk {
  id: string;
  name: string;
  kind: KaartSoort;
  color: string;
}

export const MERKEN: Merk[] = [
  // Klantenkaarten
  { id: 'ah', name: 'Albert Heijn Bonuskaart', kind: 'klantenkaart', color: '#00a0e2' },
  { id: 'jumbo', name: "Jumbo Extra's", kind: 'klantenkaart', color: '#fdc513' },
  { id: 'lidl', name: 'Lidl Plus', kind: 'klantenkaart', color: '#0050aa' },
  { id: 'plus', name: 'PLUS', kind: 'klantenkaart', color: '#5ba52f' },
  { id: 'coop', name: 'Coop', kind: 'klantenkaart', color: '#f37021' },
  { id: 'spar', name: 'SPAR', kind: 'klantenkaart', color: '#d8232a' },
  { id: 'dekamarkt', name: 'DekaMarkt', kind: 'klantenkaart', color: '#c8102e' },
  { id: 'hoogvliet', name: 'Hoogvliet', kind: 'klantenkaart', color: '#0067b1' },
  { id: 'vomar', name: 'Vomar', kind: 'klantenkaart', color: '#e2001a' },
  { id: 'poiesz', name: 'Poiesz', kind: 'klantenkaart', color: '#e30613' },
  { id: 'kruidvat', name: 'Kruidvat', kind: 'klantenkaart', color: '#e3000f' },
  { id: 'etos', name: 'Etos', kind: 'klantenkaart', color: '#003b7e' },
  { id: 'trekpleister', name: 'Trekpleister', kind: 'klantenkaart', color: '#e5007d' },
  { id: 'ikea', name: 'IKEA Family', kind: 'klantenkaart', color: '#0058a3' },
  { id: 'gamma', name: 'GAMMA', kind: 'klantenkaart', color: '#00498f' },
  { id: 'karwei', name: 'KARWEI', kind: 'klantenkaart', color: '#e45d1c' },
  { id: 'praxis', name: 'Praxis', kind: 'klantenkaart', color: '#1d4f91' },
  { id: 'hornbach', name: 'HORNBACH', kind: 'klantenkaart', color: '#f47b20' },
  { id: 'decathlon', name: 'Decathlon', kind: 'klantenkaart', color: '#0082c3' },
  { id: 'douglas', name: 'Douglas', kind: 'klantenkaart', color: '#1f1f1f' },
  { id: 'icipariss', name: 'ICI PARIS XL', kind: 'klantenkaart', color: '#111111' },
  { id: 'bibliotheek', name: 'Bibliotheekpas', kind: 'klantenkaart', color: '#d4145a' },
  // Cadeaukaarten
  { id: 'vvv', name: 'VVV Cadeaukaart', kind: 'cadeaukaart', color: '#e30613' },
  { id: 'bol', name: 'bol cadeaukaart', kind: 'cadeaukaart', color: '#0000a4' },
  { id: 'ah-cadeau', name: 'Albert Heijn cadeaukaart', kind: 'cadeaukaart', color: '#00a0e2' },
  { id: 'jumbo-cadeau', name: 'Jumbo cadeaukaart', kind: 'cadeaukaart', color: '#fdc513' },
  { id: 'hema', name: 'HEMA cadeaukaart', kind: 'cadeaukaart', color: '#e4002b' },
  { id: 'bioscoopbon', name: 'Nationale Bioscoopbon', kind: 'cadeaukaart', color: '#1a1a1a' },
  { id: 'boekenbon', name: 'Boekenbon', kind: 'cadeaukaart', color: '#f39200' },
  { id: 'fashioncheque', name: 'Fashioncheque', kind: 'cadeaukaart', color: '#111111' },
  { id: 'diner', name: 'Diner Cadeau', kind: 'cadeaukaart', color: '#7a1f3d' },
  { id: 'intertoys', name: 'Intertoys', kind: 'cadeaukaart', color: '#e30613' },
  { id: 'coolblue', name: 'Coolblue cadeaukaart', kind: 'cadeaukaart', color: '#0090e3' },
  { id: 'ikea-cadeau', name: 'IKEA cadeaukaart', kind: 'cadeaukaart', color: '#0058a3' },
  { id: 'zalando', name: 'Zalando cadeaubon', kind: 'cadeaukaart', color: '#ff6900' },
];

export const STANDAARDKLEUR = '#2f6b4f';

export function merk(id: string | null | undefined): Merk | undefined {
  return id ? MERKEN.find((m) => m.id === id) : undefined;
}

// ---------- Nummers en streepjescodes ----------

/** Controlecijfer van EAN-13, EAN-8 en UPC-A (gewichten 3 en 1 van rechts naar links). */
function controleKlopt(cijfers: string): boolean {
  if (!/^\d+$/.test(cijfers)) return false;
  const d = cijfers.split('').map(Number);
  const check = d.pop()!;
  const som = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (som % 10)) % 10 === check;
}

export const eanKlopt = (n: string) => (n.length === 13 || n.length === 8 || n.length === 12) && controleKlopt(n);

/** Nummer zoals het in de code komt: spaties en streepjes eruit (bij QR alles laten staan). */
export function schoonNummer(nummer: string, format: CodeSoort = 'auto'): string {
  return format === 'qr' || format === 'tekst' ? nummer.trim() : nummer.replace(/[\s-]/g, '');
}

/** Welke code past bij dit nummer? Gebruikt als de soort op 'automatisch' staat. */
export function raadFormat(nummer: string): Exclude<CodeSoort, 'auto'> {
  const n = schoonNummer(nummer);
  if (/^\d{13}$/.test(n) && controleKlopt(n)) return 'ean13';
  if (/^\d{8}$/.test(n) && controleKlopt(n)) return 'ean8';
  if (/^\d{12}$/.test(n) && controleKlopt(n)) return 'upc';
  if (n.length > 48 || /[^\x20-\x7e]/.test(n)) return 'qr';
  return 'code128';
}

export function echtFormat(k: Pick<Kaart, 'number' | 'format'>): Exclude<CodeSoort, 'auto'> {
  return k.format === 'auto' ? raadFormat(k.number) : k.format;
}

/** Klopt het nummer voor deze code-soort? Anders een uitleg in de taal van de app. */
export function nummerFout(nummer: string, format: CodeSoort): string | null {
  const n = schoonNummer(nummer, format);
  if (!n) return null;
  switch (format) {
    case 'ean13':
      return !/^\d{13}$/.test(n) ? t('EAN-13 heeft precies 13 cijfers.') : controleKlopt(n) ? null : t('Het laatste cijfer (controlecijfer) klopt niet. Kijk het nummer nog eens na.');
    case 'ean8':
      return !/^\d{8}$/.test(n) ? t('EAN-8 heeft precies 8 cijfers.') : controleKlopt(n) ? null : t('Het laatste cijfer (controlecijfer) klopt niet. Kijk het nummer nog eens na.');
    case 'upc':
      return !/^\d{12}$/.test(n) ? t('UPC heeft precies 12 cijfers.') : controleKlopt(n) ? null : t('Het laatste cijfer (controlecijfer) klopt niet. Kijk het nummer nog eens na.');
    case 'itf':
      return /^\d+$/.test(n) && n.length % 2 === 0 ? null : t('ITF werkt alleen met een even aantal cijfers.');
    case 'code39':
      return /^[0-9A-Z .$/+%-]+$/.test(n) ? null : t('Code 39 kent alleen cijfers, hoofdletters en een paar tekens.');
    case 'code128':
      return /^[\x20-\x7e]+$/.test(n) ? null : t('Dit nummer bevat tekens die niet in een streepjescode passen. Kies QR-code.');
    default:
      return null;
  }
}

/** "2620123456789" → "2620 1234 5678 9" (makkelijk voorlezen aan de kassa). */
export function toonNummer(nummer: string): string {
  const n = nummer.trim();
  if (/\s/.test(n) || n.length > 24) return n;
  return n.replace(/(.{4})(?=.)/g, '$1 ');
}

/** Laatste vier tekens, voor op het kaartje in het overzicht. */
export const staart = (nummer: string) => schoonNummer(nummer).slice(-4);

// ---------- Saldo en vervaldatum ----------

/** "12,50", "€ 12.5", "12" → 1250 cent; ongeldig → null */
export function leesBedrag(tekst: string): number | null {
  const t = tekst.replace(/[€\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

export const toonBedrag = (cent: number) =>
  (cent / 100).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' });

export type Geldigheid = 'verlopen' | 'binnenkort' | 'geldig';

/** Verlopen, binnenkort (binnen 30 dagen) of nog geldig. `vandaag` als JJJJ-MM-DD. */
export function geldigheid(verloopt: string | null, vandaag: string): Geldigheid | null {
  if (!verloopt) return null;
  if (verloopt < vandaag) return 'verlopen';
  const dagen = (Date.parse(verloopt) - Date.parse(vandaag)) / 86400000;
  return dagen <= 30 ? 'binnenkort' : 'geldig';
}

export const vandaagISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Een cadeaukaart die niets meer waard is (verlopen of leeg) komt onderaan, grijs. */
export const opgebruikt = (k: Kaart, vandaag: string) =>
  k.kind === 'cadeaukaart' && (k.balance_cents === 0 || geldigheid(k.expires_on, vandaag) === 'verlopen');

/** Lichte of donkere tekst op een gekleurde kaart. */
export function tekstKleur(hex: string): string {
  const m = hex.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return '#ffffff';
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#1f1a14' : '#ffffff';
}

/** Volgorde: laatst gebruikt bovenaan, dan op naam; opgebruikte cadeaukaarten onderaan. */
export function sorteer(kaarten: Kaart[], vandaag: string): Kaart[] {
  return [...kaarten].sort(
    (a, b) =>
      Number(opgebruikt(a, vandaag)) - Number(opgebruikt(b, vandaag)) ||
      (b.last_used_at ?? '').localeCompare(a.last_used_at ?? '') ||
      a.name.localeCompare(b.name, 'nl'),
  );
}

// ---------- Database ----------

const VELDEN = 'id,owner_id,household_id,kind,brand,name,number,format,color,pin,balance_cents,expires_on,note,last_used_at,created_at';

function check<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

export async function lijstKaarten(): Promise<Kaart[]> {
  return check(await supabase.from('cards').select(VELDEN));
}

export async function haalKaart(id: string): Promise<Kaart | null> {
  gebruik('Kaart getoond');
  statLog('kaart_getoond', id);
  return check(await supabase.from('cards').select(VELDEN).eq('id', id).maybeSingle());
}

export async function bewaarKaart(invoer: KaartInvoer, id?: string): Promise<Kaart> {
  gebruik(id ? 'Kaart aangepast' : 'Kaart toegevoegd');
  const rij = { ...invoer, number: invoer.format === 'qr' || invoer.format === 'tekst' ? invoer.number.trim() : schoonNummer(invoer.number) };
  return id
    ? check(await supabase.from('cards').update(rij).eq('id', id).select(VELDEN).single())
    : check(await supabase.from('cards').insert(rij).select(VELDEN).single());
}

export async function zetSaldo(id: string, cent: number): Promise<void> {
  check(await supabase.from('cards').update({ balance_cents: cent }).eq('id', id));
}

export async function gebruikt(id: string): Promise<void> {
  await supabase.from('cards').update({ last_used_at: new Date().toISOString() }).eq('id', id);
}

export async function verwijderKaart(id: string): Promise<void> {
  check(await supabase.from('cards').delete().eq('id', id));
}
