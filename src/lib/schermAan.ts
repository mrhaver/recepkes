import { useEffect, useState } from 'react';

interface Slot {
  release: () => Promise<void>;
}
type MetWakeLock = Navigator & { wakeLock?: { request: (s: 'screen') => Promise<Slot> } };

/** Kan deze browser het scherm aan houden? (Screen Wake Lock API) */
export const kanSchermAan = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator;

/**
 * Scherm aan houden zolang de pagina open is (recept koken, kaart aan de kassa). De browser laat het slot los als je
 * de app wegzet; komt hij terug in beeld, dan vragen we het opnieuw. Geeft terug of het scherm nu aan blijft.
 */
export function useSchermAan(aan = true): boolean {
  const [actief, setActief] = useState(false);
  useEffect(() => {
    if (!aan || !kanSchermAan()) return;
    let slot: Slot | null = null;
    let weg = false;
    const vraag = async () => {
      try {
        const s = await (navigator as MetWakeLock).wakeLock!.request('screen');
        if (weg) return void s.release().catch(() => {});
        slot = s;
        setActief(true);
        (s as Slot & EventTarget).addEventListener?.('release', () => setActief(false));
      } catch {
        setActief(false); // niet toegestaan (bv. batterijbesparing)
      }
    };
    vraag();
    const zichtbaar = () => document.visibilityState === 'visible' && vraag();
    document.addEventListener('visibilitychange', zichtbaar);
    return () => {
      weg = true;
      document.removeEventListener('visibilitychange', zichtbaar);
      slot?.release().catch(() => {});
      setActief(false);
    };
  }, [aan]);
  return actief;
}
