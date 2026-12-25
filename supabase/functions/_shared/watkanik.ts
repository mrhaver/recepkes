// "Wat kan ik maken?": recepten van het huishouden vergelijken met wat iemand in huis heeft.
// Vaste rekenregels (geen AI), zodat er geen recepten of ingrediënten verzonnen worden.

export interface ReceptMetIngredienten {
  id: string;
  title: string;
  ingredients: { name: string; category: string }[];
}

export interface ReceptMatch {
  recipe_id: string;
  title: string;
  matched: string[];
  missing: { name: string; category: string }[];
}

// Heeft bijna iedereen in huis: telt niet mee, ook niet als "mist"
const BASIS = new Set(['zout', 'peper', 'water', 'olie', 'olijfolie', 'zonnebloemolie', 'arachideolie']);
// Samenstellingen die nog hetzelfde product zijn: "kip" dekt "kipfilet", maar "ham" niet "hamburger"
const DEEL = /^(filet|filets|haas|dij|dijen|dijfilet|blokje|blokjes|reepje|reepjes|gehakt|plak|plakken|plakje|plakjes|teen|teentje|teentjes)$/;

/** Enkelvoud en meervoud gelijk maken: tomaten/tomaat, uien/ui, eieren/ei, paprika's/paprika. */
export function stam(woord: string): string {
  let w = woord.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]s$/, '');
  if (w === 'eieren') return 'ei';
  if (w.length > 3 && w.endsWith('en')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s')) w = w.slice(0, -1);
  w = w.replace(/tje$|je$/, (m) => (w.length - m.length >= 3 ? '' : m));
  return w.replace(/([aeou])\1/g, '$1').replace(/([b-df-hj-np-tv-z])\1$/, '$1');
}

const woorden = (naam: string) => naam.split(/[^\p{L}'’]+/u).filter(Boolean).map(stam);

/** Heb je dit ingrediënt, gezien wat je opnoemde? */
export function heeft(inHuis: string[], ingredient: string): boolean {
  const nodig = woorden(ingredient);
  return inHuis.some((h) => {
    const mijn = woorden(h);
    if (!mijn.length) return false;
    // alle woorden komen voor ("ui" dekt "rode ui")
    if (mijn.every((m) => nodig.includes(m))) return true;
    return mijn.length === 1 && mijn[0].length >= 3 && nodig.some((n) => n.startsWith(mijn[0]) && DEEL.test(n.slice(mijn[0].length)));
  });
}

/** Beste recepten eerst: het grootste deel in huis, dan de meeste treffers. */
export function watKanIkMaken(inHuis: string[], recepten: ReceptMetIngredienten[], max = 5): ReceptMatch[] {
  return recepten
    .map((r) => {
      const tellen = r.ingredients.filter((i) => !BASIS.has(i.name.trim().toLowerCase()));
      const matched = tellen.filter((i) => heeft(inHuis, i.name)).map((i) => i.name);
      const missing = tellen.filter((i) => !heeft(inHuis, i.name)).map((i) => ({ name: i.name, category: i.category }));
      return { recipe_id: r.id, title: r.title, matched, missing, deel: tellen.length ? matched.length / tellen.length : 0 };
    })
    .filter((m) => m.matched.length >= 2 || (m.matched.length === 1 && m.deel >= 0.25))
    .sort((a, b) => b.deel - a.deel || b.matched.length - a.matched.length || a.title.localeCompare(b.title, 'nl'))
    .slice(0, max)
    .map(({ deel: _, ...m }) => m);
}
