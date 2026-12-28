// Pushmeldingen in de app: aanmelden van dit toestel, voorkeuren, en afmelden bij uitloggen of een verlopen sessie.
// Versturen gebeurt in de Edge Function 'meldingen' (zie supabase/functions/meldingen).
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { getLang } from '../i18n';
import { gebruik } from './analytics';

export const SOORTEN = ['recept', 'boodschappen', 'afgevinkt', 'weekmenu', 'huisgenoot', 'vandaag', 'herinnering', 'aanvraag', 'uitgaven', 'nieuw'] as const;
export type Soort = (typeof SOORTEN)[number];

export interface Voorkeuren {
  off: Soort[];
  herinnering_dagen: number;
}

export const pushOndersteund = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** De service worker, of null als die er (nog) niet is (bv. tijdens ontwikkelen). */
async function registratie(): Promise<ServiceWorkerRegistration | null> {
  if (!pushOndersteund()) return null;
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
}

export async function huidigAbonnement(): Promise<PushSubscription | null> {
  const reg = await registratie();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

function sleutelBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function bewaar(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await supabase.rpc('push_subscribe', {
    p_endpoint: sub.endpoint,
    p_p256dh: j.keys?.p256dh ?? '',
    p_auth: j.keys?.auth ?? '',
    p_lang: getLang(),
  });
  if (error) throw error;
}

export type AanResultaat = 'aan' | 'geweigerd' | 'niet-ingesteld' | 'niet-ondersteund';

/** Meldingen op dit toestel aanzetten (vraagt toestemming; moet vanuit een tik gebeuren). */
export async function zetAan(): Promise<AanResultaat> {
  gebruik('Meldingen aangezet');
  if (!pushOndersteund()) return 'niet-ondersteund';
  const toestemming = await Notification.requestPermission();
  if (toestemming !== 'granted') return 'geweigerd';
  const { data, error } = await supabase.functions.invoke('meldingen', { body: { action: 'sleutel' } });
  if (error || !data?.key) return 'niet-ingesteld';
  const reg = await registratie();
  if (!reg) return 'niet-ondersteund';
  let sub = await reg.pushManager.getSubscription();
  // Andere sleutel (bv. na een nieuwe installatie van de server)? Dan opnieuw aanmelden.
  const huidige = sub?.options.applicationServerKey;
  if (sub && huidige && btoa(String.fromCharCode(...new Uint8Array(huidige))) !== btoa(String.fromCharCode(...sleutelBytes(data.key)))) {
    await sub.unsubscribe();
    sub = null;
  }
  try {
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: sleutelBytes(data.key) });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotAllowedError') return 'geweigerd';
    throw e;
  }
  await bewaar(sub);
  return 'aan';
}

/** Meldingen op dit toestel uitzetten (ook bij uitloggen). */
export async function zetUit() {
  const sub = await huidigAbonnement().catch(() => null);
  if (!sub) return;
  await supabase.rpc('push_unsubscribe', { p_endpoint: sub.endpoint });
  await sub.unsubscribe().catch(() => {});
}

/** Uitloggen: eerst dit toestel afmelden, dan pas de sessie weg. */
export async function uitloggen() {
  await zetUit().catch(() => {});
  await supabase.auth.signOut();
}

/**
 * Bij het openen van de app en bij in- of uitloggen:
 * - ingelogd: "laatst actief" bijwerken en het abonnement verversen (taal, sessie, nieuw adres van de pushdienst);
 * - niet (meer) ingelogd, bv. sessie verlopen: dit toestel afmelden.
 */
export async function bijOpstarten(session: Session | null) {
  try {
    if (session) {
      await supabase.rpc('push_seen');
      if (pushOndersteund() && Notification.permission === 'granted') {
        const sub = await huidigAbonnement();
        if (sub) await bewaar(sub);
      }
    } else {
      await zetUit();
    }
  } catch {
    /* meldingen mogen de app nooit tegenhouden */
  }
}

export async function haalVoorkeuren(): Promise<Voorkeuren> {
  const { data } = await supabase.from('push_prefs').select('off,herinnering_dagen').maybeSingle();
  return { off: (data?.off ?? []) as Soort[], herinnering_dagen: data?.herinnering_dagen ?? 5 };
}

export async function bewaarVoorkeuren(v: Voorkeuren) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.from('push_prefs').upsert({ user_id: user.id, off: v.off, herinnering_dagen: v.herinnering_dagen });
  if (error) throw error;
}

export async function proefmelding(): Promise<number> {
  const { data, error } = await supabase.functions.invoke('meldingen', { body: { action: 'test', lang: getLang() } });
  if (error) throw error;
  return data?.sent ?? 0;
}

/** Tik op een melding terwijl de app al open is: de service worker vraagt ons naar die pagina te gaan. */
export function luisterNaarMeldingen() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'recepkes-open' && typeof e.data.url === 'string') {
      const hash = new URL(e.data.url).hash;
      if (hash) location.hash = hash;
    }
  });
}
