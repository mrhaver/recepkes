// Gedeeld vanuit een andere app (Android-deelmenu, share_target in vite.config.ts): de app opent dan met
// ?url=…&text=…&title=… in het adres. Zit daar een link in, dan gaan we naar "Nieuw recept van link".
import { gebruik } from './analytics';

/** De eerste link uit wat er gedeeld is, of null. */
export function gedeeldeLink(search: string): string | null {
  const p = new URLSearchParams(search);
  for (const v of [p.get('url'), p.get('text'), p.get('title')]) {
    const m = v?.match(/https?:\/\/[^\s<>"]+/i);
    if (m) return m[0];
  }
  return null;
}

/** Bij het opstarten: gedeelde link omzetten naar de pagina Nieuw recept (en het adres weer opschonen). */
export function verwerkGedeeld() {
  if (typeof location === 'undefined' || !location.search) return;
  const link = gedeeldeLink(location.search);
  const p = new URLSearchParams(location.search);
  if (!link && !p.has('url') && !p.has('text') && !p.has('title')) return;
  const hash = link ? `#/recepten/nieuw?via=link&auto=1&url=${encodeURIComponent(link)}` : '#/recepten/nieuw';
  if (link) gebruik('Recept gedeeld vanuit andere app');
  history.replaceState(null, '', location.pathname + hash);
}
