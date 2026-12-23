// Feestthema's: kleuren en een rustige decoratie rond feestdagen, vanzelf op datum (lokale tijd).
// Vooruitkijken kan met ?thema=carnaval (of een andere naam, of uit) in het adres; dat geldt tot de app sluit.

import { SLEE } from './slee';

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
  /** groen = knoppen en links (witte tekst erop), accent = actief tabblad. */
  groen: string; donker: string; zacht: string; bg: string; rand: string; accent: string;
  tekens: string[]; kleuren: string[];
}

const pasen = (jaar: number) => dagNr(paaszondag(jaar));

/** Volgorde telt: vallen twee periodes samen, dan wint de bovenste. */
export const THEMAS = {
  oudennieuw: {
    periode: (j) => [[nr(j, 1, 1), nr(j, 1, 1)], [nr(j, 12, 31), nr(j, 12, 31)]],
    groen: '#27406b', donker: '#1b2d4d', zacht: '#e6ebf5', bg: '#f8f8fb', rand: '#e0e2ec', accent: '#8a6410',
    tekens: ['✦', '✺', '✧'], kleuren: ['#d4a62a', '#c2456b', '#4f7fc4'],
  },
  kerst: {
    periode: (j) => [[nr(j, 1, 2), nr(j, 1, 5)], [nr(j, 12, 6), nr(j, 12, 30)]],
    groen: '#1f5f3f', donker: '#164530', zacht: '#e4efe6', bg: '#fbf6ef', rand: '#eadfd2', accent: '#a61b29',
    tekens: ['❄', '❅', '❆'], kleuren: ['#9fb6cc', '#9fb6cc', '#c9a24a'],
  },
  carnaval: {
    // zaterdag t/m dinsdag voor Aswoensdag
    periode: (j) => [[pasen(j) - 50, pasen(j) - 47]],
    groen: '#2e6b2e', donker: '#1f4d1f', zacht: '#fdf1c7', bg: '#fdfaf0', rand: '#eee3bd', accent: '#b3261e',
    tekens: ['■', '●', '▲'], kleuren: ['#d8342b', '#f2c218', '#2f9a47', '#3b74c9'],
  },
  valentijn: {
    periode: (j) => [[nr(j, 2, 10), nr(j, 2, 14)]],
    groen: '#9d2f4e', donker: '#75213a', zacht: '#fbe6ec', bg: '#fdf6f7', rand: '#f0dde1', accent: '#b0214a',
    tekens: ['♥\uFE0E'], kleuren: ['#e58aa4', '#c9426a'],
  },
  pasen: {
    // Palmzondag t/m Tweede Paasdag
    periode: (j) => [[pasen(j) - 7, pasen(j) + 1]],
    groen: '#3f7a3a', donker: '#2d5a2a', zacht: '#eef6df', bg: '#fcfaf1', rand: '#ece6cf', accent: '#3f7a3a',
    tekens: ['✿', '❀', '•'], kleuren: ['#f2b8c6', '#f5d77a', '#b9d9a6'],
  },
  koningsdag: {
    // 27 april, op zondag een dag eerder; met de twee dagen ervoor
    periode: (j) => {
      const dag = new Date(j, 3, 27).getDay() === 0 ? nr(j, 4, 26) : nr(j, 4, 27);
      return [[dag - 2, dag]];
    },
    groen: '#a94f06', donker: '#803b03', zacht: '#ffedda', bg: '#fff9f2', rand: '#f3e2cf', accent: '#a94f06',
    tekens: ['▼', '★', '●'], kleuren: ['#f28c28', '#f5a94e', '#e86a10'],
  },
  bevrijding: {
    // alleen 5 mei: 4 mei is Dodenherdenking, dan geen feest
    periode: (j) => [[nr(j, 5, 5), nr(j, 5, 5)]],
    groen: '#21468b', donker: '#17336a', zacht: '#e5ebf7', bg: '#f9f9fc', rand: '#e1e4ee', accent: '#a81d2c',
    tekens: ['★'], kleuren: ['#c8303c', '#8aa3d0', '#21468b'],
  },
  moederdag: {
    periode: (j) => [[nde(j, 5, 0, 2) - 2, nde(j, 5, 0, 2)]],
    groen: '#8a3f73', donker: '#672e56', zacht: '#f6e7f2', bg: '#fcf7fa', rand: '#ecdee8', accent: '#8a3f73',
    tekens: ['✿', '♥\uFE0E', '❀'], kleuren: ['#e79ac0', '#c77db0', '#f2b8c6'],
  },
  pinksteren: {
    periode: (j) => [[pasen(j) + 49, pasen(j) + 50]],
    groen: '#a3302a', donker: '#7c221d', zacht: '#fbe8e4', bg: '#fdf8f5', rand: '#f0e0da', accent: '#a3302a',
    tekens: ['✿', '•'], kleuren: ['#e8796b', '#f2b661'],
  },
  vaderdag: {
    periode: (j) => [[nde(j, 6, 0, 3) - 2, nde(j, 6, 0, 3)]],
    groen: '#2b5572', donker: '#1d3d54', zacht: '#e3edf4', bg: '#f7f9fa', rand: '#dce4e9', accent: '#2b5572',
    tekens: ['★', '◆'], kleuren: ['#7fa5c0', '#c2a46b'],
  },
  prinsjesdag: {
    // derde dinsdag van september
    periode: (j) => [[nde(j, 9, 2, 3), nde(j, 9, 2, 3)]],
    groen: '#8f4a0b', donker: '#6b3607', zacht: '#fbecd9', bg: '#fcf8f2', rand: '#eee1cd', accent: '#8f4a0b',
    tekens: ['♛\uFE0E', '★'], kleuren: ['#d9972b', '#f28c28'],
  },
  dierendag: {
    periode: (j) => [[nr(j, 10, 4), nr(j, 10, 4)]],
    groen: '#6d4c2f', donker: '#4f361f', zacht: '#f1e8dc', bg: '#fbf8f3', rand: '#e8dfd2', accent: '#6d4c2f',
    tekens: ['🐾'], kleuren: ['#a98a6a'],
  },
  halloween: {
    periode: (j) => [[nr(j, 10, 25), nr(j, 10, 31)]],
    groen: '#5b3a7e', donker: '#412959', zacht: '#eee7f5', bg: '#fbf7f2', rand: '#e8dfe6', accent: '#a94f06',
    tekens: ['🎃', '🦇', '✦'], kleuren: ['#7a5a9e'],
  },
  sintmaarten: {
    periode: (j) => [[nr(j, 11, 9), nr(j, 11, 11)]],
    groen: '#2f4a6d', donker: '#20354f', zacht: '#fdf0cf', bg: '#fbf8f0', rand: '#ece3cb', accent: '#8a5a06',
    tekens: ['🏮', '✦'], kleuren: ['#e0a526'],
  },
  sinterklaas: {
    // vanaf de intocht (zaterdag na Sint-Maarten) t/m pakjesavond
    periode: (j) => {
      const intocht = nr(j, 11, 12) + ((6 - new Date(j, 10, 12).getDay() + 7) % 7);
      return [[intocht, nr(j, 12, 5)]];
    },
    groen: '#9b1f24', donker: '#74151a', zacht: '#f9e8d8', bg: '#fcf7ef', rand: '#eedfcb', accent: '#9b1f24',
    tekens: ['●', '★', '●'], kleuren: ['#b0773c', '#d4a62a', '#8c5a2b'],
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

const VARS = { '--green': 'groen', '--green-dark': 'donker', '--green-soft': 'zacht', '--bg': 'bg', '--border': 'rand', '--thema-accent': 'accent' } as const;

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
  for (let i = 0; i < 14; i++) {
    const s = document.createElement('span');
    s.textContent = def.tekens[i % def.tekens.length];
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
