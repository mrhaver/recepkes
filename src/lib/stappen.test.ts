import { describe, expect, it } from 'vitest';
import { schaalStap, type StapDeel } from './stappen';

const tekst = (d: StapDeel[]) => d.map((x) => (typeof x === 'string' ? x : `[${x.hoeveelheid}]`)).join('');

describe('schaalStap', () => {
  it('schaalt grammen en lepels mee', () => {
    expect(tekst(schaalStap('Voeg 200 g bloem en 2 el olie toe.', 4, 2))).toBe('Voeg [100 g] bloem en [1 el] olie toe.');
    expect(tekst(schaalStap('Doe er 250gram suiker bij', 2, 3))).toBe('Doe er [375gram] suiker bij');
    expect(tekst(schaalStap('Giet 1,5 l bouillon erbij', 4, 2))).toBe('Giet [¾ l] bouillon erbij');
    expect(tekst(schaalStap('Rasp ½ teentje knoflook', 2, 4))).toBe('Rasp [1 teentje] knoflook');
    expect(tekst(schaalStap('Voeg 100-150 ml melk toe', 2, 4))).toBe('Voeg [200–300 ml] melk toe');
  });
  it('laat tijden, temperaturen en maten met rust', () => {
    const s = 'Bak 10 minuten op 180 °C in een vorm van 24 cm, stap 2.';
    expect(tekst(schaalStap(s, 4, 2))).toBe(s);
    expect(tekst(schaalStap('Snijd in 2 lange repen', 4, 2))).toBe('Snijd in 2 lange repen');
  });
  it('verandert niets bij hetzelfde aantal personen', () => {
    expect(schaalStap('Voeg 200 g bloem toe', 4, 4)).toEqual(['Voeg 200 g bloem toe']);
  });
});
