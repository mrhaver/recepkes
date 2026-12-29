// Gebruiksstatistieken: welke pagina's en functies worden gebruikt (alleen ingelogd, zonder inhoud).
// Gebeurtenissen gaan in kleine pakketjes naar de database (functie log_events); alleen app-beheerders zien de totalen.
import { supabase } from './supabase';

type Gebeurtenis = { soort: 'pagina' | 'functie'; naam: string };

const PAGINAS: [RegExp, string][] = [
  [/^(\/|\/chef)$/, 'Chefke'],
  [/^\/uitgaven$/, 'Uitgaven'],
  [/^\/wrapped$/, 'Wrapped'],
  [/^\/afdelingen$/, 'Afdelingen'],
  [/^\/nieuw$/, 'Wat is er nieuw'],
  [/^\/aanbiedingen$/, 'Aanbiedingen'],
  [/^\/recepten$/, 'Recepten'],
  [/^\/recepten\/nieuw$/, 'Nieuw recept'],
  [/^\/recepten\/[^/]+\/bewerken$/, 'Recept bewerken'],
  [/^\/recepten\/[^/]+$/, 'Recept bekijken'],
  [/^\/ingredienten$/, 'Ingrediënten'],
  [/^\/boodschappen$/, 'Boodschappen'],
  [/^\/weekmenu$/, 'Weekmenu'],
  [/^\/instellingen$/, 'Meer'],
  [/^\/beheer(\/.*)?$/, 'Beheer'],
  [/^\/koppelingen$/, 'Koppelingen'],
  [/^\/abonnement$/, 'Abonnement'],
  [/^\/kaarten$/, 'Kaarten'],
  [/^\/kaarten\/nieuw$/, 'Kaart toevoegen'],
  [/^\/kaarten\/[^/]+\/bewerken$/, 'Kaart bewerken'],
  [/^\/kaarten\/[^/]+$/, 'Kaart bekijken'],
  [/^\/gedeeld\/[^/]+$/, 'Gedeeld recept'],
  [/^\/meedoen(\/.*)?$/, 'Meedoen met huishouden'],
];

/** "/recepten/3f2c…" → "Recept bekijken". Onbekende paden niet bewaren: daar kan van alles in staan (maillinks). */
export function paginaNaam(pad: string): string {
  const schoon = pad.split('?')[0].replace(/\/+$/, '') || '/';
  for (const [re, naam] of PAGINAS) if (re.test(schoon)) return naam;
  return 'Onbekende pagina';
}

let wachtrij: Gebeurtenis[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let vorigePagina = '';

function verstuur() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!wachtrij.length) return;
  const pakket = wachtrij.slice(0, 50);
  wachtrij = wachtrij.slice(50);
  supabase.rpc('log_events', { p_events: pakket }).then(() => {}, () => {});
  if (wachtrij.length) verstuur();
}

function zet(g: Gebeurtenis) {
  if (import.meta.env.MODE === 'test') return;
  wachtrij.push(g);
  if (wachtrij.length >= 20) return verstuur();
  if (!timer) timer = setTimeout(verstuur, 5000);
}

if (typeof document !== 'undefined') {
  // App weer geopend na een tijdje (uit de achtergrond, zelfde pagina): telt opnieuw als bezoek,
  // anders lijkt iemand die de app elke dag op dezelfde pagina openzet niet actief.
  let weg = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      weg = Date.now();
      verstuur();
    } else if (weg && Date.now() - weg > 30 * 60_000) {
      if (vorigePagina) zet({ soort: 'pagina', naam: vorigePagina });
    }
  });
}

export function paginaBezocht(pad: string) {
  const naam = paginaNaam(pad);
  if (naam === vorigePagina) return;
  vorigePagina = naam;
  zet({ soort: 'pagina', naam });
}

/** Een functie is gebruikt, bv. gebruik('Recept van foto'). */
export function gebruik(naam: string) {
  zet({ soort: 'functie', naam });
}
