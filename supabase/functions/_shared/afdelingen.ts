// Afdelingen per huishouden: die van Recepkes, of een eigen lijst (namen en volgorde). Gedeeld door app en
// Edge Functions; geen imports. Wat bij een product bewaard is blijft staan; we vertalen alleen bij het tonen.

export interface Afdeling {
  naam: string;
  /** De Recepkes-afdeling waar deze uit voortkomt (ook na hernoemen), anders null */
  bron: string | null;
}

export interface Indeling {
  eigen: boolean;
  lijst: Afdeling[];
}

export const GEEN_INDELING: Indeling = { eigen: false, lijst: [] };
export const REST = 'Overig';

/** De afdelingen die dit huishouden ziet, in volgorde. */
export const namenVan = (i: Indeling, standaard: string[]): string[] =>
  i.eigen && i.lijst.length ? i.lijst.map((a) => a.naam) : standaard;

/** Onder welke afdeling iets met de bewaarde categorie `opgeslagen` nu valt. */
export function toonAfdeling(i: Indeling, standaard: string[], opgeslagen: string): string {
  const namen = namenVan(i, standaard);
  if (namen.includes(opgeslagen)) return opgeslagen;
  const kandidaat = i.eigen
    ? i.lijst.find((a) => a.bron === opgeslagen)?.naam
    : i.lijst.find((a) => a.naam === opgeslagen)?.bron;
  return kandidaat && namen.includes(kandidaat) ? kandidaat : REST;
}

/** Terug naar de Recepkes-naam (voor het raden en filteren op soort product). */
export const bronAfdeling = (i: Indeling, opgeslagen: string): string =>
  i.lijst.find((a) => a.naam === opgeslagen)?.bron ?? opgeslagen;
