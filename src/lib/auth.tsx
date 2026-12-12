import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { cameFromRecoveryLink, supabase } from './supabase';
import type { Household } from './types';
import { getLang, t } from '../i18n';
import { bijOpstarten } from './push';
import { volg } from './traag';

interface AuthState {
  loading: boolean;
  session: Session | null;
  household: Household | null;
  displayName: string | null;
  error: string | null;
  /** Binnengekomen via de herstellink: eerst een nieuw wachtwoord kiezen */
  recovery: boolean;
  endRecovery: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  loading: true,
  session: null,
  household: null,
  displayName: null,
  error: null,
  recovery: false,
  endRecovery: () => {},
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(cameFromRecoveryLink);

  const loadHousehold = useCallback(async (s: Session | null) => {
    if (!s) {
      setHousehold(null);
      setLoading(false);
      return;
    }
    const { data, error } = await volg(
      Promise.resolve(
        supabase
          .from('household_members')
          .select('display_name, household:households(id,name,invite_code)')
          .eq('user_id', s.user.id)
          .maybeSingle(),
      ),
    );
    setError(error ? t('Huishouden kon niet geladen worden: {error}', { error: error.message }) : null);
    setHousehold((data?.household as unknown as Household) ?? null);
    setDisplayName(data?.display_name ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    volg(supabase.auth.getSession()).then(({ data }) => {
      setSession(data.session);
      loadHousehold(data.session);
      // Pushmeldingen: laatst actief bijwerken, of dit toestel afmelden als de sessie weg is
      bijOpstarten(data.session);
      // Taal bij het account bewaren, zodat mails (bv. wachtwoord vergeten) in dezelfde taal komen
      if (data.session && data.session.user.user_metadata?.lang !== getLang()) {
        supabase.auth.updateUser({ data: { lang: getLang() } }).catch(() => {});
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') bijOpstarten(s);
      setSession(s);
      loadHousehold(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadHousehold]);

  const refresh = useCallback(() => loadHousehold(session), [loadHousehold, session]);

  return (
    <AuthContext.Provider value={{ loading, session, household, displayName, error, recovery, endRecovery: () => setRecovery(false), refresh }}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

/** Huishouden-id voor ingelogde pagina's (App toont die pagina's pas als het huishouden bekend is). */
export function useHouseholdId(): string {
  const { household } = useAuth();
  if (!household) throw new Error('Geen huishouden geladen');
  return household.id;
}
