// Houdt bij wat er aan het laden is. Duurt iets langer dan TRAAG_MS, dan toont de app een melding
// om opnieuw op te starten (components/TraagMelding.tsx). Zie je die vaak: dan hangt er iets (bv. een oude versie).
export const TRAAG_MS = 10_000;

const bezig = new Map<number, number>(); // id → starttijd
let volgende = 0;

/** Laat een laad-belofte meetellen voor de "duurt lang"-melding. */
export function volg<T>(p: Promise<T>): Promise<T> {
  const id = volgende++;
  bezig.set(id, Date.now());
  return p.finally(() => bezig.delete(id));
}

/** Laadt er iets langer dan TRAAG_MS? */
export function isTraag(nu = Date.now()): boolean {
  for (const start of bezig.values()) if (nu - start > TRAAG_MS) return true;
  return false;
}

/** Opnieuw starten: een klaarstaande nieuwe versie meteen laten overnemen, dan herladen. */
export async function herstart() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg?.waiting) {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => location.reload(), 3000);
      return;
    }
  } catch {
    /* gewoon herladen */
  }
  location.reload();
}
