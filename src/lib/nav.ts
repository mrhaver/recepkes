// Instelbaar menu onderaan. "Meer" staat er altijd in; de rest kies je zelf (onder Meer → Menu).
import { useSyncExternalStore } from 'react';
import { BookOpen, CalendarDays, Carrot, ChefHat, ReceiptEuro, ShoppingCart, WalletCards, type LucideIcon } from 'lucide-react';
import { t } from '../i18n';

export type NavId = 'chef' | 'recepten' | 'weekmenu' | 'boodschappen' | 'ingredienten' | 'kaarten' | 'uitgaven';

export interface NavItem {
  id: NavId;
  path: string;
  icon: LucideIcon;
  label: () => string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'chef', path: '/chef', icon: ChefHat, label: () => t('Chef') },
  { id: 'recepten', path: '/recepten', icon: BookOpen, label: () => t('Recepten') },
  { id: 'weekmenu', path: '/weekmenu', icon: CalendarDays, label: () => t('Weekmenu') },
  { id: 'boodschappen', path: '/boodschappen', icon: ShoppingCart, label: () => t('Boodschappen') },
  { id: 'ingredienten', path: '/ingredienten', icon: Carrot, label: () => t('Ingrediënten') },
  { id: 'kaarten', path: '/kaarten', icon: WalletCards, label: () => t('Kaarten') },
  { id: 'uitgaven', path: '/uitgaven', icon: ReceiptEuro, label: () => t('Uitgaven') },
];

export const DEFAULT_NAV: NavId[] = ['chef', 'recepten', 'boodschappen'];
export const MAX_NAV = 4; // plus "Meer"
const KEY = 'recepkes-menu';

function read(): NavId[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(v)) {
      const ids = NAV_ITEMS.map((i) => i.id).filter((id) => v.includes(id));
      if (ids.length) return ids.slice(0, MAX_NAV);
    }
  } catch {
    /* standaard */
  }
  return DEFAULT_NAV;
}

let current: NavId[] = typeof localStorage === 'undefined' ? DEFAULT_NAV : read();
const listeners = new Set<() => void>();

export function setNav(ids: NavId[]) {
  current = NAV_ITEMS.map((i) => i.id).filter((id) => ids.includes(id)).slice(0, MAX_NAV);
  if (!current.length) current = DEFAULT_NAV;
  localStorage.setItem(KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

export function useNav(): NavItem[] {
  const ids = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  return NAV_ITEMS.filter((i) => ids.includes(i.id));
}
