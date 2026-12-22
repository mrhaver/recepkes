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
  it('Kerst van 6 december t/m 5 januari', () => {
    expect(themaOp(d(2026, 12, 5))).toBeNull();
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
