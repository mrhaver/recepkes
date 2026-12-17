import { t } from '../i18n';

/** Link en tekst voor een bron. Instagram: rechtstreeks naar het bericht, zonder volgcodes (?igsh=…). */
export function bronLink(ruw: string): { href: string; label: string } | null {
  let url: URL;
  try {
    url = new URL(ruw.replace(/[.,)]+$/, ''));
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'instagram.com' || host === 'instagr.am') {
    const m = url.pathname.match(/\/(p|reels?|tv)\/([\w-]+)/);
    if (m) {
      const soort = m[1] === 'reels' ? 'reel' : m[1];
      return { href: `https://www.instagram.com/${soort}/${m[2]}/`, label: t('Instagram-bericht') };
    }
  }
  return { href: url.toString(), label: host };
}
