// Eigen tekeningen voor de thema's (seizoenen); staan stil of bewegen heel rustig achter de inhoud, zie thema.ts.

const svg = (vak: string, inhoud: string) => `<svg viewBox="${vak}" xmlns="http://www.w3.org/2000/svg">${inhoud}</svg>`;

/** Herfstblad; kleurt mee met `color`. */
export const BLAD = svg('0 0 24 24', '<path fill="currentColor" d="M12 1l2.2 4.6 3-1.4-.8 5 4.6-.9-1.6 3.4 3 1.9-5.4 3.3 1 2.6-5-1-.3 4.5h-1.4l-.3-4.5-5 1 1-2.6-5.4-3.3 3-1.9L3 8.3l4.6.9-.8-5 3 1.4z"/>');
/** Bloemblaadje. */
export const BLAADJE = svg('0 0 24 24', '<path fill="currentColor" d="M12 2c7 4 8 13 0 20C4 15 5 6 12 2z"/>');

const bloem = (x: number, hoogte: number, kleur: string, i: number) => {
  const y = 70 - hoogte;
  const blaadjes = [0, 72, 144, 216, 288].map((h) => `<ellipse cx="${x}" cy="${y - 6}" rx="4" ry="6" fill="${kleur}" transform="rotate(${h} ${x} ${y})"/>`).join('');
  return `<g class="bloei" style="animation-delay:${i * 0.35}s"><path d="M${x} 70Q${x + 4} ${70 - hoogte / 2} ${x} ${y}" fill="none" stroke="#6f9a58" stroke-width="2"/>`
    + `<ellipse cx="${x + 5}" cy="${70 - hoogte / 3}" rx="6" ry="2.6" fill="#8fb874" transform="rotate(-30 ${x + 5} ${70 - hoogte / 3})"/>${blaadjes}<circle cx="${x}" cy="${y}" r="3.2" fill="#f0c33c"/></g>`;
};
const gras = (x: number) => `<path d="M${x} 70q1-9-3-13 6 3 5 13 1-12 6-15-3 7-1 15z" fill="#8fb874"/>`;

// Een klein figuurtje per seizoen dat af en toe voorbijkomt (beweging in styles.css)
const VLINDER = '<g class="vlinder"><g class="flap"><path d="M0 0C-4-13-17-12-14-3c-6 4 2 14 14 3z" fill="#e8933c"/><path d="M0 0C4-13 17-12 14-3c6 4-2 14-14 3z" fill="#e8933c"/><circle cx="-8" cy="-5" r="2" fill="#fbe3b0"/><circle cx="8" cy="-5" r="2" fill="#fbe3b0"/></g><path d="M0-6v11M0-6l-3-4M0-6l3-4" stroke="#5a3a22" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>';
const VIS = '<g class="vis"><path d="M9 0C4-7-6-6-10 0c4 6 14 7 19 0z" fill="#e9804d"/><path d="M-9 0l-8-6v12z" fill="#e9804d"/><circle cx="4" cy="-1.5" r="1.3" fill="#333"/></g>';
const EGEL = '<g class="egel"><g class="trippel"><path d="M2 68c-2-10 4-20 16-20 9 0 15 6 17 13l8 5-9 3z" fill="#c99b6d"/><path d="M2 68l-3-6 5 1-3-8 6 3 0-9 6 6 3-9 4 8 6-7 1 9 7-3-3 8c-5 0-8 3-9 8z" fill="#7a5436"/><circle cx="33" cy="61" r="1.4" fill="#2b1d12"/><circle cx="43" cy="66" r="2" fill="#2b1d12"/><path d="M10 69v2M26 69v2" stroke="#5a3a22" stroke-width="3" stroke-linecap="round"/></g></g>';
const ROODBORST = '<g class="roodborst"><g class="hup"><path d="M12 58l13-7-4 11z" fill="#7a5a40"/><ellipse cx="8" cy="60" rx="10" ry="8.5" fill="#8a6a4c"/><path d="M-1 58c0 9 9 11 14 7-2-6-7-9-14-7z" fill="#e0662f"/><circle cx="2" cy="53" r="6" fill="#8a6a4c"/><path d="M-3 53c1 5 6 6 9 3-1-3-4-4-9-3z" fill="#e0662f"/><circle cx="0" cy="52" r="1.2" fill="#222"/><path d="M-4 52l-5 2 5 1z" fill="#c9962f"/><path d="M5 68v3M11 68v3" stroke="#5a3a22" stroke-width="1.6"/></g></g>';

export const LENTE = [
  `<div class="decor onder">${svg('0 0 390 70', [8, 66, 150, 232, 318, 370].map(gras).join('')
    + ([[24, 34, '#e98ba6'], [52, 22, '#f3d25c'], [88, 44, '#b79be0'], [318, 40, '#f2a1b6'], [346, 24, '#ffffff'], [370, 34, '#e98ba6']] as const)
      .map(([x, h, k], i) => bloem(x, h, k, i)).join('') + VLINDER)}</div>`,
].join('');

const golf = (y: number) => `M-60 ${y}${'q15-9 30 0t30 0'.repeat(9)}V70H-60z`;

export const ZOMER = [
  `<div class="decor zon">${svg('0 0 100 100', '<g class="stralen" stroke="#f2b632" stroke-width="3" stroke-linecap="round">'
    + Array.from({ length: 12 }, (_, i) => `<path d="M50 6v11" transform="rotate(${i * 30} 50 50)"/>`).join('')
    + '</g><circle cx="50" cy="50" r="24" fill="#f7c948"/>')}</div>`,
  `<div class="decor onder">${svg('0 0 390 70',
    // zeilbootje, zee, strand, parasol en een meeuw
    '<g class="dobber"><path d="M82 40V16l18 22z" fill="#fff" stroke="#c9d3da"/><path d="M80 40V22L68 39z" fill="#e8796b"/><path d="M64 42h40l-7 8H72z" fill="#8a5a2b"/></g>'
    + `<g class="deining"><path d="${golf(48)}" fill="#7fc4d8"/></g><g class="deining terug"><path d="${golf(56)}" fill="#a9dbe6"/></g>`
    + '<path d="M180 70q70-20 130-14t80 2v12z" fill="#ecd7a4"/>'
    + '<path d="M338 58l-8-34" stroke="#8a5a2b" stroke-width="2.4"/><path d="M306 30c6-18 34-24 48-8-8-2-12 0-14 4-4-4-10-3-13 2-4-3-10-2-12 3-3-3-6-3-9-1z" fill="#e8796b"/>'
    + '<circle cx="362" cy="61" r="6" fill="#f7c948"/><path d="M356 61h12M362 55v12" stroke="#e8796b" stroke-width="1.6"/>' + VIS)}</div>`,
  `<div class="decor meeuw">${svg('0 0 40 16', '<path d="M2 12q9-12 18-2 9-10 18 2" fill="none" stroke="#8a98a5" stroke-width="2" stroke-linecap="round"/>')}</div>`,
].join('');

const ligblad = (x: number, y: number, draai: number, kleur: string) =>
  `<g transform="translate(${x} ${y}) rotate(${draai} 12 12)" color="${kleur}">${BLAD.replace('<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">', '').replace('</svg>', '')}</g>`;

export const HERFST = `<div class="decor onder">${svg('0 0 390 70',
  ([[4, 46, -70, '#c96a2b'], [22, 50, 60, '#d9972b'], [44, 48, 100, '#a8432a'], [318, 50, -110, '#d9972b'], [340, 46, 80, '#c96a2b'], [364, 50, -50, '#a8432a']] as const)
    .map(([x, y, d, k]) => ligblad(x, y, d, k)).join('')
  // paddenstoelen
  + '<path d="M86 70v-12h7v12z" fill="#efe3cf"/><path d="M76 60c1-16 26-16 27 0z" fill="#b9472f"/><circle cx="85" cy="54" r="2" fill="#fff"/><circle cx="95" cy="52" r="1.6" fill="#fff"/>'
  + '<path d="M106 70v-7h5v7z" fill="#efe3cf"/><path d="M99 64c1-10 18-10 19 0z" fill="#b9472f"/>' + EGEL)}</div>`;

export const WINTER = `<div class="decor onder">${svg('0 0 390 70',
  '<path d="M0 70V56q50-16 110-4t120 4q80-14 160-2v16z" fill="#e3ecf4"/>'
  // sneeuwpop
  + '<circle cx="344" cy="46" r="13" fill="#fff" stroke="#cfdbe6"/><circle cx="344" cy="27" r="9" fill="#fff" stroke="#cfdbe6"/><path d="M336 34q8 4 16 0" stroke="#b9472f" stroke-width="3" fill="none"/>'
  + '<circle cx="341" cy="25" r="1.2" fill="#333"/><circle cx="347" cy="25" r="1.2" fill="#333"/><path d="M344 28l8 2-8 1z" fill="#e8892b"/><path d="M336 19h16M339 19v-8h10v8" stroke="#46545f" stroke-width="3" fill="#46545f"/>'
  // dennetjes
  + '<path d="M36 62l12-30 12 30zM58 64l9-22 9 22z" fill="#8fb0a0"/>' + ROODBORST)}</div>`;
