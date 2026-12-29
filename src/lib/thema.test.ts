import { describe, expect, it } from 'vitest';
import { paaszondag, themaOp } from './thema';

const d = (j: number, m: number, dag: number) => new Date(j, m - 1, dag);
const iso = (x: Date) => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;

describe('thema', () => {
  it('rekent Pasen goed uit', () => {
    expect(iso(paaszondag(2026))).toBe('2026-4-5');
    expect(iso(paaszondag(2027))).toBe('2027-3-28');
    expect(iso(paaszondag(2028))).toBe('2028-4-16');
  });
  it('Kerst van 6 t/m 30 december, daarna oud en nieuw en dan winter', () => {
    expect(themaOp(d(2026, 12, 5))).toBe('sinterklaas');
    expect(themaOp(d(2026, 12, 6))).toBe('kerst');
    expect(themaOp(d(2026, 12, 25))).toBe('kerst');
    expect(themaOp(d(2026, 12, 31))).toBe('oudennieuw');
    expect(themaOp(d(2027, 1, 2))).toBe('winter');
    expect(themaOp(d(2027, 1, 6))).toBe('winter');
  });
  it('Pasen van Palmzondag t/m Tweede Paasdag', () => {
    expect(themaOp(d(2027, 3, 20))).toBe('lente');
    expect(themaOp(d(2027, 3, 21))).toBe('pasen');
    expect(themaOp(d(2027, 3, 29))).toBe('pasen');
    expect(themaOp(d(2027, 3, 30))).toBe('lente');
  });
});

describe('alle feestthema\'s', () => {
  it('verschuivende en vaste dagen in 2027', () => {
    const verwacht: [number, number, string | null][] = [
      [1, 1, 'oudennieuw'], [12, 31, 'oudennieuw'], [2, 6, 'carnaval'], [2, 9, 'carnaval'], [2, 10, 'valentijn'],
      [4, 27, 'koningsdag'], [5, 4, 'lente'], [5, 5, 'bevrijding'], [5, 9, 'moederdag'], [5, 16, 'pinksteren'],
      [6, 20, 'vaderdag'], [9, 21, 'prinsjesdag'], [10, 4, 'dierendag'], [10, 31, 'halloween'], [11, 11, 'sintmaarten'],
      [11, 12, 'herfst'], [11, 13, 'sinterklaas'], [12, 5, 'sinterklaas'], [7, 15, 'zomer'], [2, 28, 'winter'], [3, 1, 'lente'], [9, 1, 'herfst'], [12, 1, 'sinterklaas'],
    ];
    for (const [m, dag, thema] of verwacht) expect([m, dag, themaOp(d(2027, m, dag))]).toEqual([m, dag, thema]);
  });
  it('Koningsdag op zaterdag als 27 april een zondag is', () => {
    expect(themaOp(d(2031, 4, 26))).toBe('koningsdag');
    expect(themaOp(d(2031, 4, 27))).toBe('lente');
  });
});
