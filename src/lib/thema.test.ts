import { describe, expect, it } from 'vitest';
import { THEMAS, paaszondag, themaOp } from './thema';

const d = (j: number, m: number, dag: number) => new Date(j, m - 1, dag);
const iso = (x: Date) => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;

describe('thema', () => {
  it('rekent Pasen goed uit', () => {
    expect(iso(paaszondag(2026))).toBe('2026-4-5');
    expect(iso(paaszondag(2027))).toBe('2027-3-28');
    expect(iso(paaszondag(2028))).toBe('2028-4-16');
  });
  it('Kerst van 6 december t/m 5 januari', () => {
    expect(themaOp(d(2026, 12, 5))).toBe('sinterklaas');
    expect(themaOp(d(2026, 12, 6))).toBe('kerst');
    expect(themaOp(d(2026, 12, 25))).toBe('kerst');
    expect(themaOp(d(2027, 1, 5))).toBe('kerst');
    expect(themaOp(d(2027, 1, 6))).toBeNull();
  });
  it('Pasen van Palmzondag t/m Tweede Paasdag', () => {
    expect(themaOp(d(2027, 3, 20))).toBeNull();
    expect(themaOp(d(2027, 3, 21))).toBe('pasen');
    expect(themaOp(d(2027, 3, 29))).toBe('pasen');
    expect(themaOp(d(2027, 3, 30))).toBeNull();
  });
});

describe('alle feestthema\'s', () => {
  it('verschuivende en vaste dagen in 2027', () => {
    const verwacht: [number, number, string | null][] = [
      [1, 1, 'oudennieuw'], [12, 31, 'oudennieuw'], [2, 6, 'carnaval'], [2, 9, 'carnaval'], [2, 10, 'valentijn'],
      [4, 27, 'koningsdag'], [5, 4, null], [5, 5, 'bevrijding'], [5, 9, 'moederdag'], [5, 16, 'pinksteren'],
      [6, 20, 'vaderdag'], [9, 21, 'prinsjesdag'], [10, 4, 'dierendag'], [10, 31, 'halloween'], [11, 11, 'sintmaarten'],
      [11, 12, null], [11, 13, 'sinterklaas'], [12, 5, 'sinterklaas'], [7, 15, null],
    ];
    for (const [m, dag, thema] of verwacht) expect([m, dag, themaOp(d(2027, m, dag))]).toEqual([m, dag, thema]);
  });
  it('Koningsdag op zaterdag als 27 april een zondag is', () => {
    expect(themaOp(d(2031, 4, 26))).toBe('koningsdag');
    expect(themaOp(d(2031, 4, 27))).toBeNull();
  });
  it('witte tekst op de knoppen blijft leesbaar', () => {
    const licht = (hex: string) => [1, 3, 5].reduce((som, i, k) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return som + [0.2126, 0.7152, 0.0722][k] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
    for (const [naam, t] of Object.entries(THEMAS)) {
      expect(1.05 / (licht(t.groen) + 0.05), naam).toBeGreaterThan(4.5);
      expect(1.05 / (licht(t.accent) + 0.05), naam).toBeGreaterThan(4.5);
    }
  });
});
