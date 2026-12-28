// Uitgaven uit kassabonnen: opschonen van wat de AI las, optellen per periode en besparingen uitrekenen.
// Gedeeld door de app, de Edge Function "bonnetjes" en de tests; geen imports.

export interface Regel {
  /** Zoals het op de bon staat */
  naam: string;
  /** Algemene productnaam in kleine letters, bv. "halfvolle melk" */
  product: string;
  categorie: string;
  aantal: number;
  /** Wat er voor deze regel betaald is, in euro (korting is negatief) */
  bedrag: number;
}

export interface Bon {
  id?: string;
  winkel: string;
  /** JJJJ-MM-DD */
  datum: string;
  totaal: number;
  regels: Regel[];
}

export type Periode = 'week' | 'maand' | 'jaar';
export type Groep = 'product' | 'categorie' | 'winkel';

export const rond = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const getal = (v: unknown) => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Wat de AI teruggaf controleren. Een onbekende of onmogelijke datum wordt `vandaag`. */
export function schoonBon(raw: unknown, categorieen: string[], vandaag: string): Bon | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const regels: Regel[] = [];
  for (const x of (Array.isArray(r.regels) ? r.regels : []).slice(0, 200) as Record<string, unknown>[]) {
    const bedrag = getal(x?.bedrag);
    const naam = String(x?.naam ?? '').trim().slice(0, 80);
    if (bedrag === null || !naam || Math.abs(bedrag) > 10000) continue;
    const aantal = getal(x.aantal);
    regels.push({
      naam,
      product: (String(x.product ?? '').trim() || naam).toLowerCase().slice(0, 60),
      categorie: categorieen.includes(String(x.categorie)) ? String(x.categorie) : 'Overig',
      aantal: aantal && aantal > 0 && aantal < 1000 ? rond(aantal) : 1,
      bedrag: rond(bedrag),
    });
  }
  if (!regels.length) return null;
  const totaal = getal(r.totaal);
  const d = String(r.datum ?? '');
  const geldig = /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && d <= vandaag && d >= '2000-01-01';
  return {
    winkel: String(r.winkel ?? '').trim().slice(0, 80) || 'Onbekende winkel',
    datum: geldig ? d : vandaag,
    totaal: rond(totaal ?? regels.reduce((s, x) => s + x.bedrag, 0)),
    regels,
  };
}

const dag = (d: string) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Sleutel van de periode waar een datum in valt: maandag van de week, "2026-12" of "2026". */
export function periodeSleutel(datum: string, periode: Periode): string {
  if (periode === 'jaar') return datum.slice(0, 4);
  if (periode === 'maand') return datum.slice(0, 7);
  const d = dag(datum);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return iso(d);
}

/** De laatste `n` periodes tot en met die van vandaag, oudste eerst. */
export function laatstePeriodes(vandaag: string, periode: Periode, n: number): string[] {
  const uit: string[] = [];
  const d = dag(periodeSleutel(vandaag, 'week'));
  const [j, m] = vandaag.split('-').map(Number);
  for (let i = n - 1; i >= 0; i--) {
    if (periode === 'jaar') uit.push(String(j - i));
    else if (periode === 'maand') uit.push(iso(new Date(Date.UTC(j, m - 1 - i, 1))).slice(0, 7));
    else uit.push(iso(new Date(d.getTime() - i * 7 * 864e5)));
  }
  return uit;
}

/** Uitgaven per product, afdeling of winkel, hoogste eerst. */
export function perGroep(bonnen: Bon[], groep: Groep): { naam: string; bedrag: number; aantal: number }[] {
  const uit = new Map<string, { naam: string; bedrag: number; aantal: number }>();
  const tel = (naam: string, bedrag: number, aantal: number) => {
    const sleutel = naam.toLowerCase();
    const t = uit.get(sleutel) ?? { naam, bedrag: 0, aantal: 0 };
    t.bedrag = rond(t.bedrag + bedrag);
    t.aantal = rond(t.aantal + aantal);
    uit.set(sleutel, t);
  };
  for (const b of bonnen) {
    if (groep === 'winkel') tel(b.winkel, b.totaal, 1);
    else for (const r of b.regels) tel(groep === 'product' ? r.product : r.categorie, r.bedrag, r.aantal);
  }
  return [...uit.values()].sort((a, b) => b.bedrag - a.bedrag);
}

export interface ProductVerbruik {
  product: string;
  perMaand: number;
  keer: number;
  /** Gemiddelde prijs per stuk per winkel */
  winkels: { winkel: string; prijs: number }[];
}

/** Gemiddeld per maand over (hooguit) de laatste 90 dagen; met minder dan een maand aan bonnen rekenen we voorzichtig. */
export function verbruik(bonnen: Bon[], vandaag: string): { producten: ProductVerbruik[]; dagen: number; bonnen: number } {
  const sinds = iso(new Date(dag(vandaag).getTime() - 89 * 864e5));
  const recent = bonnen.filter((b) => b.datum >= sinds && b.datum <= vandaag);
  const eerste = recent.reduce((a, b) => (b.datum < a ? b.datum : a), vandaag);
  const dagen = recent.length ? Math.round((dag(vandaag).getTime() - dag(eerste).getTime()) / 864e5) + 1 : 0;
  const maanden = Math.max(1, dagen / 30.4);
  const producten = perGroep(recent, 'product').filter((p) => p.bedrag > 0).slice(0, 40).map((p) => {
    const prijzen = new Map<string, { som: number; aantal: number }>();
    let keer = 0;
    for (const b of recent) {
      for (const r of b.regels) {
        if (r.product !== p.naam || r.bedrag <= 0) continue;
        keer++;
        const t = prijzen.get(b.winkel) ?? { som: 0, aantal: 0 };
        prijzen.set(b.winkel, { som: t.som + r.bedrag, aantal: t.aantal + r.aantal });
      }
    }
    return {
      product: p.naam,
      perMaand: rond(p.bedrag / maanden),
      keer,
      winkels: [...prijzen].map(([winkel, t]) => ({ winkel, prijs: rond(t.som / t.aantal) })),
    };
  });
  return { producten, dagen, bonnen: recent.length };
}

export const KEUZES = ['huismerk', 'aanbieding', 'minder', 'zelf_maken', 'andere_winkel'] as const;
export type Keuze = (typeof KEUZES)[number];

/** Aannames voor de schatting: welk deel van wat je nu aan dat product uitgeeft je bespaart. */
export const AANDEEL: Record<Keuze, number> = { huismerk: 0.25, aanbieding: 0.2, minder: 0.5, zelf_maken: 0.4, andere_winkel: 0.1 };

export interface Tip {
  product: string;
  keuze: Keuze;
  titel: string;
  uitleg: string;
  perMaand: number;
}

/** De AI kiest product en soort tip; het bedrag rekenen we zelf uit. Eén tip per product. */
export function maakTips(raw: unknown, producten: ProductVerbruik[]): Tip[] {
  const uit: Tip[] = [];
  for (const x of (Array.isArray(raw) ? raw : []) as Record<string, unknown>[]) {
    const p = producten.find((v) => v.product === String(x?.product ?? '').toLowerCase());
    const keuze = KEUZES.find((k) => k === x?.keuze);
    if (!p || !keuze || uit.some((t) => t.product === p.product)) continue;
    const perMaand = rond(p.perMaand * AANDEEL[keuze]);
    if (perMaand < 0.1) continue;
    uit.push({ product: p.product, keuze, titel: String(x.titel ?? '').slice(0, 80), uitleg: String(x.uitleg ?? '').slice(0, 300), perMaand });
  }
  return uit.sort((a, b) => b.perMaand - a.perMaand).slice(0, 6);
}

/** Voor de melding: is het vandaag zondag of de laatste dag van de maand, wat is er dan per huishouden uitgegeven? */
export function uitgavenSeintjes(rijen: { household_id: string; datum: string; totaal: number | string }[], vandaag: string) {
  const zondag = dag(vandaag).getUTCDay() === 0;
  const maandEind = iso(new Date(dag(vandaag).getTime() + 864e5)).slice(8) === '01';
  const uit = new Map<string, { week: number; maand: number }>();
  for (const r of rijen) {
    if (r.datum > vandaag) continue;
    const t = uit.get(r.household_id) ?? { week: 0, maand: 0 };
    if (zondag && periodeSleutel(r.datum, 'week') === periodeSleutel(vandaag, 'week')) t.week = rond(t.week + Number(r.totaal));
    if (maandEind && r.datum.slice(0, 7) === vandaag.slice(0, 7)) t.maand = rond(t.maand + Number(r.totaal));
    uit.set(r.household_id, t);
  }
  return [...uit].filter(([, t]) => t.week > 0 || t.maand > 0).map(([household_id, t]) => ({ household_id, ...t }));
}

/** Vanaf welke datum de bonnen nodig zijn (begin van de week of van de maand, wat het eerst was). */
export const seintjeVanaf = (vandaag: string) => [periodeSleutel(vandaag, 'week'), `${vandaag.slice(0, 7)}-01`].sort()[0];

/** Recepkes Wrapped staat in de laatste week van het jaar klaar. */
export const wrappedOpen = (vandaag: string) => vandaag.slice(5) >= '12-25';
