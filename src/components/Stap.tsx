import { schaalStap } from '../lib/stappen';

/** Een bereidingsstap waarin hoeveelheden (200 g, 2 el …) meeschalen met het aantal personen. */
export function Stap({ tekst, van, naar }: { tekst: string; van: number | null | undefined; naar: number }) {
  return (
    <>
      {schaalStap(tekst, van, naar).map((d, i) =>
        typeof d === 'string' ? d : <strong key={`${i}-${naar}`} className="stap-hoeveelheid bump">{d.hoeveelheid}</strong>)}
    </>
  );
}
