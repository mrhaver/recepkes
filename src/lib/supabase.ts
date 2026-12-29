import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Komt de gebruiker binnen via de link uit de "wachtwoord vergeten"-mail? Vastleggen vóór Supabase de link opruimt.
const hash = typeof location === 'undefined' ? '' : location.hash;
export const cameFromRecoveryLink = /[#&]type=recovery\b/.test(hash);
/** Foutmelding uit een verlopen of gebruikte maillink, bv. "otp_expired". */
const linkFout = new URLSearchParams(hash.replace(/^#\/?/, ''));
export const authLinkError = linkFout.get('error_code') ?? linkFout.get('error');
// De foutmelding niet in de adresbalk (en daarmee in de router en de statistieken) laten staan
if (authLinkError) history.replaceState(history.state, '', location.pathname + location.search);

export const isConfigured = Boolean(url && key);

export const supabase = createClient(url || 'http://localhost', key || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true },
});
