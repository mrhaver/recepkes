import { describe, expect, it } from 'vitest';
import { teMelden } from '../../supabase/functions/_shared/nieuws';
import { maakMelding } from '../../supabase/functions/_shared/meldingteksten';
import { laatstePeriodes, maakTips, perGroep, periodeSleutel, schoonBon, seintjeVanaf, uitgavenSeintjes, verbruik, wrappedOpen, type Bon } from '../../supabase/functions/_shared/uitgaven';

const bon = (datum: string, winkel: string, bedrag: number): Bon => ({
  winkel, datum, totaal: bedrag, regels: [{ naam: 'MELK', product: 'melk', categorie: 'Zuivel', aantal: 1, bedrag }],
});

describe('uitgaven', () => {
  it('controleert wat van de bon gelezen is', () => {
    const b = schoonBon({ winkel: ' Jumbo ', datum: '2031-01-01', totaal: null, regels: [
      { naam: 'AH MELK', product: '', categorie: 'Onzin', aantal: 0, bedrag: '1,59' }, { naam: '', bedrag: 2 },
    ] }, ['Zuivel', 'Overig'], '2026-12-28')!;
    expect(b).toEqual({ winkel: 'Jumbo', datum: '2026-12-28', totaal: 1.59, regels: [{ naam: 'AH MELK', product: 'ah melk', categorie: 'Overig', aantal: 1, bedrag: 1.59 }] });
    expect(schoonBon({ regels: [] }, [], '2026-12-28')).toBeNull();
  });
  it('deelt in per week, maand en jaar', () => {
    expect(periodeSleutel('2027-01-03', 'week')).toBe('2026-12-28');
    expect(laatstePeriodes('2027-01-03', 'week', 2)).toEqual(['2026-12-21', '2026-12-28']);
    expect(laatstePeriodes('2027-01-03', 'maand', 3)).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(laatstePeriodes('2027-01-03', 'jaar', 2)).toEqual(['2026', '2027']);
  });
  it('telt op per product en winkel', () => {
    const bonnen = [bon('2026-12-01', 'Jumbo', 1.1), bon('2026-12-02', 'Lidl', 2.2)];
    expect(perGroep(bonnen, 'product')).toEqual([{ naam: 'melk', bedrag: 3.3, aantal: 2 }]);
    expect(perGroep(bonnen, 'winkel').map((w) => w.naam)).toEqual(['Lidl', 'Jumbo']);
  });
  it('rekent besparingen zelf uit', () => {
    const v = verbruik([bon('2026-12-20', 'Jumbo', 8), bon('2026-08-01', 'Jumbo', 100)], '2026-12-28');
    expect(v.bonnen).toBe(1);
    expect(v.producten[0]).toMatchObject({ product: 'melk', perMaand: 8, keer: 1, winkels: [{ winkel: 'Jumbo', prijs: 8 }] });
    const tips = maakTips([
      { product: 'Melk', keuze: 'huismerk', titel: 'a', uitleg: 'b', perMaand: 999 },
      { product: 'melk', keuze: 'minder' }, { product: 'kaas', keuze: 'minder' },
    ], v.producten);
    expect(tips).toEqual([{ product: 'melk', keuze: 'huismerk', titel: 'a', uitleg: 'b', perMaand: 2 }]);
  });
});

describe('seintje en wrapped', () => {
  const rijen = [
    { household_id: 'a', datum: '2026-12-28', totaal: 10 },
    { household_id: 'a', datum: '2026-12-05', totaal: '5.50' },
    { household_id: 'b', datum: '2026-11-30', totaal: 3 },
  ];
  it('alleen op zondag of de laatste dag van de maand', () => {
    expect(uitgavenSeintjes(rijen, '2026-12-30')).toEqual([]);
    expect(uitgavenSeintjes(rijen, '2026-12-31')).toEqual([{ household_id: 'a', week: 0, maand: 15.5 }]);
    expect(uitgavenSeintjes(rijen, '2027-01-03')).toEqual([{ household_id: 'a', week: 10, maand: 0 }]);
    expect(seintjeVanaf('2027-01-03')).toBe('2026-12-28');
    expect(maakMelding('uitgaven', 'nl', { maand: 15.5 }).body).toBe('Deze maand hebben jullie € 15,50 aan boodschappen uitgegeven.');
  });
  it('wrapped staat in de laatste week van het jaar klaar', () => {
    expect([wrappedOpen('2026-12-24'), wrappedOpen('2026-12-25'), wrappedOpen('2027-01-01')]).toEqual([false, true, false]);
  });
});

describe('aankondigingen', () => {
  it('worden alleen de eerste week verstuurd', () => {
    const lijst = [{ id: 'a', datum: '2026-12-28', melding: { brabants: 'b', zeeuws: 'z', nl: 'n' } }];
    expect([teMelden('2026-12-27', lijst), teMelden('2026-12-28', lijst), teMelden('2027-01-04', lijst), teMelden('2027-01-05', lijst)].map((x) => x.length)).toEqual([0, 1, 1, 0]);
    expect(maakMelding('nieuw', 'zeeuws', { tekst: 'z' })).toMatchObject({ body: 'z', url: '#/nieuw' });
  });
});
