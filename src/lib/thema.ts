// Feestthema's: kleuren en een rustige decoratie rond feestdagen, vanzelf op datum (lokale tijd).
// Vooruitkijken kan met ?thema=pasen (of kerst/uit) in het adres; dat geldt tot de app sluit.

export type Thema = 'kerst' | 'pasen';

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

/** Welk thema hoort bij deze dag? Kerst: 6 december t/m 5 januari (na Sinterklaas). Pasen: Palmzondag t/m Tweede Paasdag. */
export function themaOp(datum: Date): Thema | null {
  const m = datum.getMonth(), d = datum.getDate();
  if ((m === 11 && d >= 6) || (m === 0 && d <= 5)) return 'kerst';
  const pasen = dagNr(paaszondag(datum.getFullYear()));
  const vandaag = dagNr(datum);
  if (vandaag >= pasen - 7 && vandaag <= pasen + 1) return 'pasen';
  return null;
}

const DECORATIE: Record<Thema, { tekens: string[]; aantal: number }> = {
  kerst: { tekens: ['❄', '❅', '❆'], aantal: 14 },
  pasen: { tekens: ['✿', '❀', '•'], aantal: 12 },
};

/** Thema op de pagina zetten: data-thema op <html> en een laag met vallende sneeuw of bloesem achter de inhoud. */
export function zetThema(nu = new Date()) {
  const vraag = new URLSearchParams(location.search).get('thema');
  if (vraag) sessionStorage.setItem('recepkes-thema', vraag);
  const gekozen = sessionStorage.getItem('recepkes-thema');
  const thema: Thema | null =
    gekozen === 'uit' ? null : gekozen === 'kerst' || gekozen === 'pasen' ? gekozen : themaOp(nu);
  if (!thema) return;
  document.documentElement.dataset.thema = thema;

  const laag = document.createElement('div');
  laag.className = 'thema-laag';
  laag.setAttribute('aria-hidden', 'true');
  const { tekens, aantal } = DECORATIE[thema];
  for (let i = 0; i < aantal; i++) {
    const s = document.createElement('span');
    s.textContent = tekens[i % tekens.length];
    // vaste spreiding (geen toeval): elke keer hetzelfde rustige beeld
    s.style.left = `${(i * 37 + 5) % 100}%`;
    s.style.animationDuration = `${14 + ((i * 7) % 10)}s`;
    s.style.animationDelay = `-${(i * 3.1) % 20}s`;
    s.style.fontSize = `${10 + ((i * 5) % 9)}px`;
    laag.appendChild(s);
  }
  document.body.prepend(laag);
}
