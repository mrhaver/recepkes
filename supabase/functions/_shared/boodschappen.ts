// Gesproken of getypte boodschappen ("twee kilo patatten, melk en 6 eieren") omzetten
// naar losse items voor de boodschappenlijst. Gebruikt door de Edge Function "boodschap".

export interface BoodschapItem {
  name: string;
  quantity: number | null;
  unit: string | null;
}

export const MAX_TEKST = 300;
export const MAX_ITEMS = 20;

const GETALLEN: Record<string, number> = {
  een: 1, één: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10,
  elf: 11, twaalf: 12, twintig: 20, half: 0.5, halve: 0.5, anderhalf: 1.5, anderhalve: 1.5,
};

const BREUKEN: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

const EENHEDEN: Record<string, string> = {
  g: 'g', gr: 'g', gram: 'g', grammetjes: 'g', ons: 'ons',
  kg: 'kg', kilo: 'kg', kilos: 'kg', "kilo's": 'kg', kilogram: 'kg',
  ml: 'ml', milliliter: 'ml', dl: 'dl', deciliter: 'dl', l: 'l', liter: 'l', liters: 'l',
  el: 'el', eetlepel: 'el', eetlepels: 'el', tl: 'tl', theelepel: 'tl', theelepels: 'tl',
  stuk: 'stuk', stuks: 'stuk',
  blik: 'blik', blikje: 'blik', blikjes: 'blik', blikken: 'blik',
  pak: 'pak', pakje: 'pak', pakjes: 'pak', pakken: 'pak',
  bos: 'bos', bosje: 'bos', bosjes: 'bos', bossen: 'bos',
  zak: 'zak', zakje: 'zak', zakjes: 'zak', zakken: 'zak',
  fles: 'fles', flesje: 'fles', flesjes: 'fles', flessen: 'fles',
};

function getal(woord: string): number | null {
  const w = woord.toLowerCase();
  if (w in GETALLEN) return GETALLEN[w];
  const s = w.replace(',', '.').replace(/^(\d*)([¼½¾⅓⅔])$/, (_, heel: string, b: string) => String(Number(heel || 0) + BREUKEN[b]));
  if (/^(\d+(\.\d+)?|\.\d+)$/.test(s)) return Number(s);
  const breuk = s.match(/^(\d+)\/(\d+)$/);
  if (breuk && Number(breuk[2]) > 0) return Number(breuk[1]) / Number(breuk[2]);
  return null;
}

const eenheid = (woord = '') => EENHEDEN[woord.toLowerCase()];

/** Eén artikel met eventueel een hoeveelheid, voor of achter de naam: "2 liter melk", "melk 2l", "eieren 6x". */
export function parseRegel(regel: string): BoodschapItem | null {
  // "melk (2 liter)", "melk - 2", "melk: 2" en "2kg" / "6x" uit elkaar halen
  const woorden = regel
    .replace(/[()]/g, ' ')
    .replace(/\s[-–:]\s|:\s/g, ' ')
    .replace(/(^|\s)(\d+(?:[.,]\d+)?|\d*[¼½¾⅓⅔])\s?([a-z']+)(?=\s|$)/gi, (heel, voor: string, n: string, w: string) =>
      eenheid(w) || w.toLowerCase() === 'x' ? `${voor}${n} ${w}` : heel)
    .replace(/(^|\s)x(\d+)(?=\s|$)/gi, '$1$2 x')
    .split(/\s+/)
    .filter(Boolean);
  if (!woorden.length) return null;
  let quantity: number | null = null;
  let unit: string | null = null;

  // Vooraan: "2 kg aardappels", "twee melk", "1 1/2 liter melk". Niet bij "half om half gehakt".
  if (woorden.length > 1 && woorden[1].toLowerCase() !== 'om') {
    const n = getal(woorden[0]);
    if (n !== null) {
      quantity = n;
      woorden.shift();
      const rest = woorden.length > 1 ? getal(woorden[0]) : null;
      if (rest !== null && rest < 1) {
        // "een halve" = 0,5; "1 1/2" = 1,5
        quantity = /^(een|één)$/i.test(regel.trim().split(' ')[0]) ? rest : n + rest;
        woorden.shift();
      }
      if (woorden.length > 1 && woorden[0].toLowerCase() === 'x') woorden.shift();
    }
  }
  if (woorden.length > 1 && eenheid(woorden[0])) {
    unit = eenheid(woorden.shift()!);
    quantity ??= 1;
    if (woorden.length > 1 && woorden[0].toLowerCase() === 'van') woorden.shift(); // "een zak van chips"
  }

  // Achteraan: "melk 2 liter", "eieren 6", "eieren 6 x"
  if (quantity === null && woorden.length > 1) {
    let eind = woorden.length;
    const laatste = woorden[eind - 1].toLowerCase();
    const e = eenheid(laatste);
    if (e || laatste === 'x') eind--;
    const woord = woorden[eind - 1];
    const n = eind > 1 ? getal(woord) : null;
    // uitgeschreven getallen alleen met een eenheid erachter ("melk twee liter")
    if (n !== null && n > 0 && (e || /^[\d.,/¼½¾⅓⅔]+$/.test(woord))) {
      quantity = n;
      unit = e ?? null;
      woorden.length = eind - 1;
    }
  }

  // "een ons" → 100 g
  if (unit === 'ons') {
    unit = 'g';
    quantity = (quantity ?? 1) * 100;
  }
  // "een melk" → geen aantal; "1 melk" mag wel
  if (quantity === 1 && unit === null && /^(een|één)$/i.test(regel.trim().split(' ')[0])) quantity = null;
  if (quantity === 0) quantity = null;

  const name = woorden.join(' ').replace(/^(de|het)\s+/i, '').replace(/[\s,;]+$/, '').trim().slice(0, 60);
  if (!name || !/\p{L}/u.test(name) || /^(en|plus|and|ook)$/i.test(name)) return null;
  return { name, quantity, unit };
}

/** Zet de tekst om in items. Lege of onzinnige stukken worden overgeslagen. */
export function parseBoodschappen(tekst: string): BoodschapItem[] {
  let s = (tekst ?? '').slice(0, MAX_TEKST).replace(/\s+/g, ' ').trim();
  // "Zet melk op de boodschappenlijst" → "melk"
  s = s.replace(/^(zet|doe|schrijf)\s+/i, '');
  s = s.replace(/[.!?]+$/, '');
  s = s.replace(/\s+(op|aan|bij)\s+(de|mijn|ons|onze|m'n)?\s*(boodschappen)?(lijst|lijstje)\s*$/i, '');

  // een komma tussen cijfers ("1,5 liter") scheidt niets
  const delen = s.split(/\s*(?:[;\n+]|(?<!\d),|,(?!\d))\s*|\s+(?:en|plus|and)\s+/i);
  const items: BoodschapItem[] = [];
  for (const deel of delen) {
    const item = parseRegel(deel.trim());
    if (!item) continue;
    items.push(item);
    if (items.length >= MAX_ITEMS) break;
  }
  return items;
}

// ---------------------------------------------------------------
// Boodschappen die de AI uit lange tekst of een foto haalt: controleren en koppelen aan bestaande ingrediënten
// ---------------------------------------------------------------
export const MAX_AI_ITEMS = 60;

export interface AiBoodschap {
  name: string;
  quantity: number | null;
  unit: string | null;
  category: string;
  ingredient_id: string | null;
}

type Bekend = { id: string; name: string; category: string };

/** Alleen geldige regels, met een toegestane eenheid en afdeling; bekende ingrediënten krijgen hun naam en afdeling. */
export function schoonAiBoodschappen(raw: unknown, units: string[], categories: string[], bekend: Bekend[]): AiBoodschap[] {
  if (!Array.isArray(raw)) return [];
  const byName = new Map(bekend.map((b) => [b.name.trim().toLowerCase(), b]));
  const out: AiBoodschap[] = [];
  for (const r of raw) {
    const name = typeof r?.name === 'string' ? r.name.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    if (!name) continue;
    const q = typeof r.quantity === 'number' && Number.isFinite(r.quantity) && r.quantity > 0 && r.quantity < 100000 ? r.quantity : null;
    const unit = typeof r.unit === 'string' && units.includes(r.unit) && r.unit !== '' ? r.unit : null;
    const claimed = typeof r.existing_ingredient === 'string' ? byName.get(r.existing_ingredient.trim().toLowerCase()) : undefined;
    const known = claimed ?? byName.get(name.toLowerCase());
    const category = known?.category ?? (typeof r.category === 'string' && categories.includes(r.category) ? r.category : 'Overig');
    out.push({
      name: known?.name ?? name.charAt(0).toLocaleUpperCase('nl') + name.slice(1),
      quantity: q,
      unit: q == null ? null : unit,
      category,
      ingredient_id: known?.id ?? null,
    });
    if (out.length >= MAX_AI_ITEMS) break;
  }
  return out;
}
