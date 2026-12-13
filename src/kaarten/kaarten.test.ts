import { describe, expect, it } from 'vitest';
import {
  MERKEN, eanKlopt, echtFormat, geldigheid, leesBedrag, nummerFout, opgebruikt, raadFormat, schoonNummer, sorteer,
  staart, tekstKleur, toonNummer, type Kaart,
} from '../lib/kaarten';

const kaart = (k: Partial<Kaart>): Kaart => ({
  id: 'x', owner_id: 'u', household_id: 'h', kind: 'klantenkaart', brand: null, name: 'Kaart', number: '1', format: 'auto',
  color: null, pin: null, balance_cents: null, expires_on: null, note: null, last_used_at: null, created_at: '2026-01-01', ...k,
});

describe('kaarten', () => {
  it('controleert EAN-13, EAN-8 en UPC', () => {
    expect(eanKlopt('4006381333931')).toBe(true);
    expect(eanKlopt('4006381333932')).toBe(false);
    expect(eanKlopt('96385074')).toBe(true);
    expect(eanKlopt('036000291452')).toBe(true);
  });

  it('raadt de soort code bij het nummer', () => {
    expect(raadFormat('4006 3813 3393 1')).toBe('ean13');
    expect(raadFormat('4006381333932')).toBe('code128'); // 13 cijfers maar controlecijfer klopt niet
    expect(raadFormat('96385074')).toBe('ean8');
    expect(raadFormat('ABC-12345')).toBe('code128');
    expect(raadFormat('x'.repeat(60))).toBe('qr');
    expect(echtFormat({ number: '4006381333931', format: 'code128' })).toBe('code128');
  });

  it('legt uit wat er mis is met een nummer', () => {
    expect(nummerFout('4006381333931', 'ean13')).toBeNull();
    expect(nummerFout('4006381333932', 'ean13')).toBeTruthy();
    expect(nummerFout('123', 'ean13')).toBeTruthy();
    expect(nummerFout('12345', 'itf')).toBeTruthy();
    expect(nummerFout('abc', 'code39')).toBeTruthy();
    expect(nummerFout('ABC 123', 'code39')).toBeNull();
    expect(nummerFout('wat dan ook €', 'qr')).toBeNull();
    expect(nummerFout('', 'ean13')).toBeNull();
  });

  it('maakt nummers schoon en leesbaar', () => {
    expect(schoonNummer(' 2620-1234 5678 9 ')).toBe('2620123456789');
    expect(schoonNummer(' https://x.nl/a b ', 'qr')).toBe('https://x.nl/a b');
    expect(toonNummer('2620123456789')).toBe('2620 1234 5678 9');
    expect(staart('2620 1234 5678 9')).toBe('6789');
  });

  it('leest bedragen in euro', () => {
    expect(leesBedrag('12,50')).toBe(1250);
    expect(leesBedrag('€ 25')).toBe(2500);
    expect(leesBedrag('12.5')).toBe(1250);
    expect(leesBedrag('1.250,00')).toBe(125000);
    expect(leesBedrag('abc')).toBeNull();
    expect(leesBedrag('1,234')).toBeNull();
  });

  it('weet of een kaart verlopen is', () => {
    expect(geldigheid(null, '2026-12-13')).toBeNull();
    expect(geldigheid('2026-12-12', '2026-12-13')).toBe('verlopen');
    expect(geldigheid('2026-12-13', '2026-12-13')).toBe('binnenkort');
    expect(geldigheid('2027-01-10', '2026-12-13')).toBe('binnenkort');
    expect(geldigheid('2027-03-01', '2026-12-13')).toBe('geldig');
  });

  it('zet laatst gebruikte bovenaan en opgebruikte cadeaukaarten onderaan', () => {
    const vandaag = '2026-12-13';
    const leeg = kaart({ id: 'leeg', kind: 'cadeaukaart', balance_cents: 0, last_used_at: '2026-12-12' });
    const oud = kaart({ id: 'oud', name: 'B', last_used_at: '2026-11-01' });
    const nieuw = kaart({ id: 'nieuw', name: 'C', last_used_at: '2026-12-10' });
    const nooit = kaart({ id: 'nooit', name: 'A' });
    expect(opgebruikt(leeg, vandaag)).toBe(true);
    expect(sorteer([nooit, leeg, oud, nieuw], vandaag).map((k) => k.id)).toEqual(['nieuw', 'oud', 'nooit', 'leeg']);
  });

  it('kiest leesbare tekst op de kaartkleur', () => {
    expect(tekstKleur('#fdc513')).toBe('#1f1a14'); // geel: donkere tekst
    expect(tekstKleur('#0050aa')).toBe('#ffffff'); // blauw: witte tekst
  });

  it('heeft unieke bekende kaarten van beide soorten', () => {
    expect(new Set(MERKEN.map((m) => m.id)).size).toBe(MERKEN.length);
    expect(MERKEN.some((m) => m.kind === 'klantenkaart') && MERKEN.some((m) => m.kind === 'cadeaukaart')).toBe(true);
    expect(MERKEN.every((m) => /^#[0-9a-f]{6}$/i.test(m.color))).toBe(true);
  });
});
