// Feestthema's: kleuren en een rustige decoratie rond feestdagen, vanzelf op datum (lokale tijd).
// Vooruitkijken kan met ?thema=carnaval (of een andere naam, of uit) in het adres; dat geldt tot de app sluit.

import { SLEE } from './slee';
import { BLAADJE, BLAD, HERFST, LENTE, WINTER, ZOMER } from './decor';

/** Paaszondag (gregoriaans, "anonieme" rekenregel). */
export function paaszondag(jaar: number): Date {
  const a = jaar % 19, b = Math.floor(jaar / 100), c = jaar % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const maand = Math.floor((h + l - 7 * m + 114) / 31), dag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(jaar, maand - 1, dag);
}

const dagNr = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
const nr = (jaar: number, maand: number, dag: number) => dagNr(new Date(jaar, maand - 1, dag));

/** De n-de keer dat een weekdag (0 = zondag) in een maand valt, als dagnummer. */
function nde(jaar: number, maand: number, weekdag: number, n: number): number {
  const eerste = new Date(jaar, maand - 1, 1).getDay();
  return nr(jaar, maand, 1 + ((weekdag - eerste + 7) % 7) + (n - 1) * 7);
}

export interface ThemaDef {
  /** Eerste en laatste dag (dagnummers) in een kalenderjaar. */
  periode: (jaar: number) => [number, number][];
  /** Alleen de achtergrond en randen; knoppen en menu blijven altijd groen. */
  bg: string; rand: string;
  /** Wat er valt (leeg = niets); een teken of een eigen tekening. */
  tekens: string[]; kleuren: string[];
  aantal?: number;
  /** Stilstaande versiering (zon, zee, bloemen…) */
  decor?: string;
  /** Kleuren van het vuurwerk (oud en nieuw) */
  vuurwerk?: string[];
}

const pasen = (jaar: number) => dagNr(paaszondag(jaar));

/** Volgorde telt: vallen twee periodes samen, dan wint de bovenste. */
export const THEMAS = {
  oudennieuw: {
    periode: (j) => [[nr(j, 1, 1), nr(j, 1, 1)], [nr(j, 12, 31), nr(j, 12, 31)]],
    bg: '#f7f8fb', rand: '#e0e3ec',
    // winter met sneeuw, plus vuurwerk
    tekens: ['❄', '❅', '✦', '❆'], kleuren: ['#9fb6cc', '#b9cbdc', '#e0a81e', '#b9cbdc'], decor: WINTER,
    vuurwerk: ['#e0a81e', '#d9467a', '#3b7fd9', '#2f9a57', '#8a5ac8', '#e8662f'],
  },
  kerst: {
    periode: (j) => [[nr(j, 12, 6), nr(j, 12, 30)]],
    bg: '#fbf6ef', rand: '#eadfd2',
    tekens: ['❄', '❅', '❆'], kleuren: ['#9fb6cc', '#9fb6cc', '#c9a24a'],
  },
  carnaval: {
    // zaterdag t/m dinsdag voor Aswoensdag
    periode: (j) => [[pasen(j) - 50, pasen(j) - 47]],
    bg: '#fdfaf0', rand: '#eee3bd',
    tekens: ['■', '●', '▲'], kleuren: ['#d8342b', '#f2c218', '#2f9a47', '#3b74c9'],
  },
  valentijn: {
    periode: (j) => [[nr(j, 2, 10), nr(j, 2, 14)]],
    bg: '#fdf6f7', rand: '#f0dde1',
    tekens: ['♥\uFE0E'], kleuren: ['#e58aa4', '#c9426a'],
  },
  pasen: {
    // Palmzondag t/m Tweede Paasdag
    periode: (j) => [[pasen(j) - 7, pasen(j) + 1]],
    bg: '#fcfaf1', rand: '#ece6cf',
    tekens: ['✿', '❀', '•'], kleuren: ['#f2b8c6', '#f5d77a', '#b9d9a6'],
  },
  koningsdag: {
    // 27 april, op zondag een dag eerder; met de twee dagen ervoor
    periode: (j) => {
      const dag = new Date(j, 3, 27).getDay() === 0 ? nr(j, 4, 26) : nr(j, 4, 27);
      return [[dag - 2, dag]];
    },
    bg: '#fff9f2', rand: '#f3e2cf',
    tekens: ['▼', '★', '●'], kleuren: ['#f28c28', '#f5a94e', '#e86a10'],
  },
  bevrijding: {
    // alleen 5 mei: 4 mei is Dodenherdenking, dan geen feest
    periode: (j) => [[nr(j, 5, 5), nr(j, 5, 5)]],
    bg: '#f9f9fc', rand: '#e1e4ee',
    tekens: ['★'], kleuren: ['#c8303c', '#8aa3d0', '#21468b'],
  },
  moederdag: {
    periode: (j) => [[nde(j, 5, 0, 2) - 2, nde(j, 5, 0, 2)]],
    bg: '#fcf7fa', rand: '#ecdee8',
    tekens: ['✿', '♥\uFE0E', '❀'], kleuren: ['#e79ac0', '#c77db0', '#f2b8c6'],
  },
  pinksteren: {
    periode: (j) => [[pasen(j) + 49, pasen(j) + 50]],
    bg: '#fdf8f5', rand: '#f0e0da',
    tekens: ['✿', '•'], kleuren: ['#e8796b', '#f2b661'],
  },
  vaderdag: {
    periode: (j) => [[nde(j, 6, 0, 3) - 2, nde(j, 6, 0, 3)]],
    bg: '#f7f9fa', rand: '#dce4e9',
    tekens: ['★', '◆'], kleuren: ['#7fa5c0', '#c2a46b'],
  },
  prinsjesdag: {
    // derde dinsdag van september
    periode: (j) => [[nde(j, 9, 2, 3), nde(j, 9, 2, 3)]],
    bg: '#fcf8f2', rand: '#eee1cd',
    tekens: ['♛\uFE0E', '★'], kleuren: ['#d9972b', '#f28c28'],
  },
  dierendag: {
    periode: (j) => [[nr(j, 10, 4), nr(j, 10, 4)]],
    bg: '#fbf8f3', rand: '#e8dfd2',
    tekens: ['🐾'], kleuren: ['#a98a6a'],
  },
  halloween: {
    periode: (j) => [[nr(j, 10, 25), nr(j, 10, 31)]],
    bg: '#fbf7f2', rand: '#e8dfe6',
    tekens: ['🎃', '🦇', '✦'], kleuren: ['#7a5a9e'],
  },
  sintmaarten: {
    periode: (j) => [[nr(j, 11, 9), nr(j, 11, 11)]],
    bg: '#fbf8f0', rand: '#ece3cb',
    tekens: ['🏮', '✦'], kleuren: ['#e0a526'],
  },
  sinterklaas: {
    // vanaf de intocht (zaterdag na Sint-Maarten) t/m pakjesavond
    periode: (j) => {
      const intocht = nr(j, 11, 12) + ((6 - new Date(j, 10, 12).getDay() + 7) % 7);
      return [[intocht, nr(j, 12, 5)]];
    },
    bg: '#fcf7ef', rand: '#eedfcb',
    tekens: ['●', '★', '●'], kleuren: ['#b0773c', '#d4a62a', '#8c5a2b'],
  },
  // De seizoenen staan onderaan: een feestdag gaat altijd voor
  lente: {
    periode: (j) => [[nr(j, 3, 1), nr(j, 5, 31)]],
    bg: '#fbf9f0', rand: '#ebe6d5', tekens: [BLAADJE], kleuren: ['#f2b8c6', '#f6cdd8', '#ffffff'], aantal: 8, decor: LENTE,
  },
  zomer: {
    periode: (j) => [[nr(j, 6, 1), nr(j, 8, 31)]],
    bg: '#fcf8ec', rand: '#eee4ca', tekens: [], kleuren: [], decor: ZOMER,
  },
  herfst: {
    periode: (j) => [[nr(j, 9, 1), nr(j, 11, 30)]],
    bg: '#fbf5eb', rand: '#eddfcc', tekens: [BLAD], kleuren: ['#c96a2b', '#d9972b', '#a8432a', '#8a6a2a'], aantal: 10, decor: HERFST,
  },
  winter: {
    periode: (j) => [[nr(j, 1, 1), nr(j, 3, 1) - 1], [nr(j, 12, 1), nr(j, 12, 31)]],
    bg: '#f7f8fa', rand: '#e2e6ec', tekens: ['❄', '❅', '❆'], kleuren: ['#9fb6cc', '#b9cbdc'], decor: WINTER,
  },
} satisfies Record<string, ThemaDef>;

export type Thema = keyof typeof THEMAS;

const isThema = (naam: string): naam is Thema => Object.hasOwn(THEMAS, naam);

/** Welk thema hoort bij deze dag? */
export function themaOp(datum: Date): Thema | null {
  const vandaag = dagNr(datum);
  const jaar = datum.getFullYear();
  for (const naam of Object.keys(THEMAS) as Thema[]) {
    if (THEMAS[naam].periode(jaar).some(([van, tot]) => vandaag >= van && vandaag <= tot)) return naam;
  }
  return null;
}

const VARS = { '--bg': 'bg', '--border': 'rand' } as const;

const kies = <T>(lijst: T[]) => lijst[Math.floor(Math.random() * lijst.length)];

/** Een vuurpijl: stijgt op en spat uiteen in twee ringen met vallende vonken. */
function vuurpijl(laag: HTMLElement, kleuren: string[]) {
  const x = (0.1 + Math.random() * 0.8) * window.innerWidth;
  const y = (0.08 + Math.random() * 0.55) * window.innerHeight;
  const kleur = kies(kleuren), tweede = kies(kleuren);
  const deeltje = (klasse: string, achtergrond: string) => {
    const el = document.createElement('i');
    el.className = klasse;
    el.style.cssText = `left:${x}px;top:${y}px;background:${achtergrond}`;
    laag.appendChild(el);
    return el;
  };
  const pijl = deeltje('pijl', kleur);
  pijl.animate([
    { transform: `translateY(${window.innerHeight - y}px)`, opacity: 0.2 },
    { transform: 'translateY(0)', opacity: 0.9 },
  ], { duration: 700, easing: 'ease-out' }).onfinish = () => {
    pijl.remove();
    const straal = 60 + Math.random() * 50;
    for (let i = 0; i < 40; i++) {
      const buiten = i % 2 === 0;
      const vonk = deeltje('vonk', buiten ? kleur : tweede);
      const hoek = (i / 40) * 2 * Math.PI, ver = buiten ? straal : straal * 0.55;
      const dx = Math.cos(hoek) * ver, dy = Math.sin(hoek) * ver;
      vonk.animate([
        { transform: 'translate(0,0) scale(1.4)', opacity: 0 },
        { transform: `translate(${dx * 0.8}px,${dy * 0.8}px) scale(1.2)`, opacity: 0.95, offset: 0.3 },
        { transform: `translate(${dx}px,${dy + 45}px) scale(0.3)`, opacity: 0 },
      ], { duration: 2000, easing: 'ease-out' }).onfinish = () => vonk.remove();
    }
  };
}

/** Geregeld vuurwerk, soms twee pijlen vlak na elkaar. Stopt als de laag weg is. */
function planVuurwerk(laag: HTMLElement, kleuren: string[], wacht: number) {
  setTimeout(() => {
    if (!laag.isConnected) return;
    if (document.visibilityState === 'visible' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      vuurpijl(laag, kleuren);
      if (Math.random() < 0.4) setTimeout(() => laag.isConnected && vuurpijl(laag, kleuren), 350);
    }
    planVuurwerk(laag, kleuren, 1200 + Math.random() * 2000);
  }, wacht);
}

/** Thema op de pagina zetten (of weghalen): kleuren op <html> en een laag met vallende figuurtjes achter de inhoud. */
/** Af en toe (eerst na een halve minuut, daarna ongeveer elke minuut) vliegt de slee voorbij. Stopt als de laag weg is. */
function planSlee(laag: HTMLElement, wacht: number) {
  setTimeout(() => {
    if (!laag.isConnected) return;
    if (document.visibilityState === 'visible') {
      // Eén kant bovenaan (daar is hij naast de titel goed te zien), de andere kant wat lager; willekeurig welke
      const hoog = Math.random() * 0.1 * window.innerHeight;
      const laagte = (0.12 + Math.random() * 0.23) * window.innerHeight;
      const [y0, y1] = Math.random() < 0.5 ? [hoog, laagte] : [laagte, hoog];
      const slee = document.createElement('div');
      const terug = Math.random() < 0.5;
      slee.className = terug ? 'thema-slee terug' : 'thema-slee';
      slee.innerHTML = SLEE;
      laag.appendChild(slee);
      // Slingerroute: een golf bovenop de schuine lijn, met willekeurige hoogte, aantal bochten en beginpunt
      const breedte = window.innerWidth + 240;
      const golf = 20 + Math.random() * 22, bochten = 1.2 + Math.random() * 0.7, fase = Math.random() * 2 * Math.PI;
      const punten = Array.from({ length: 41 }, (_, i) => {
        const p = i / 40, hoek = 2 * Math.PI * bochten * p + fase;
        const y = y0 + (y1 - y0) * p + golf * Math.sin(hoek);
        // de neus volgt de bocht (niet steiler dan ongeveer 25 graden)
        const helling = (y1 - y0 + golf * 2 * Math.PI * bochten * Math.cos(hoek)) / breedte;
        const draai = Math.max(-0.45, Math.min(0.45, Math.atan(helling)));
        return { transform: `translate3d(${(p * breedte - 220).toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${draai.toFixed(3)}rad)` };
      });
      const vlucht = slee.animate(punten, { duration: 12_000, fill: 'both', direction: terug ? 'reverse' : 'normal' });
      vlucht.onfinish = () => slee.remove();
    }
    planSlee(laag, (50 + Math.random() * 20) * 1000);
  }, wacht);
}

function pasToe(thema: Thema | null) {
  const html = document.documentElement;
  if ((html.dataset.thema ?? null) === thema) return;
  document.querySelector('.thema-laag')?.remove();
  for (const v of Object.keys(VARS)) html.style.removeProperty(v);
  delete html.dataset.thema;
  if (!thema) return;

  const def: ThemaDef = THEMAS[thema];
  html.dataset.thema = thema;
  for (const [v, sleutel] of Object.entries(VARS)) html.style.setProperty(v, def[sleutel]);

  const laag = document.createElement('div');
  laag.className = 'thema-laag';
  laag.setAttribute('aria-hidden', 'true');
  laag.innerHTML = def.decor ?? '';
  for (let i = 0; i < (def.tekens.length ? (def.aantal ?? 14) : 0); i++) {
    const s = document.createElement('span');
    const teken = def.tekens[i % def.tekens.length];
    if (teken.startsWith('<svg')) s.innerHTML = teken;
    else s.textContent = teken;
    s.style.color = def.kleuren[i % def.kleuren.length];
    // vaste spreiding (geen toeval): elke keer hetzelfde rustige beeld
    s.style.left = `${(i * 37 + 5) % 100}%`;
    s.style.animationDuration = `${14 + ((i * 7) % 10)}s`;
    s.style.animationDelay = `-${(i * 3.1) % 20}s`;
    s.style.fontSize = `${10 + ((i * 5) % 9)}px`;
    laag.appendChild(s);
  }
  document.body.prepend(laag);
  if (thema === 'kerst') planSlee(laag, 30_000);
  if (def.vuurwerk) planVuurwerk(laag, def.vuurwerk, 400);
}

export function zetThema() {
  const vraag = new URLSearchParams(location.search).get('thema');
  if (vraag) sessionStorage.setItem('recepkes-thema', vraag);
  const kies = () => {
    const gekozen = sessionStorage.getItem('recepkes-thema');
    pasToe(gekozen === 'uit' ? null : gekozen && isThema(gekozen) ? gekozen : themaOp(new Date()));
  };
  kies();
  // De app blijft op de telefoon vaak dagen open: bij terugkomen opnieuw naar de datum kijken
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kies(); });
}
