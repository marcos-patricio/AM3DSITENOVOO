'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { safeAuthNext } from '@/lib/auth-redirect';

type Status = 'loading' | 'authenticated' | 'anonymous' | 'error';
type Profile = { displayName: string; avatarUrl: string | null; avatarExpiresAt: number | null; isAdmin: boolean };
type Auth = { user: User | null; status: Status; profile: Profile | null; profileError: boolean; refresh: () => Promise<void>; refreshProfile: () => Promise<void>; signOut: () => Promise<void>; google: (next?: string) => Promise<void> };
const Context = createContext<Auth | null>(null);

export function AuthProvider({ initialUser, children }: { initialUser: User | null; children: React.ReactNode }) {
  const [user, setUser] = useState(initialUser);
  const [status, setStatus] = useState<Status>(initialUser ? 'authenticated' : 'loading');
  const epoch = useRef(0);
  const queryClient = useQueryClient();
  const refresh = useCallback(async () => {
    const generation = ++epoch.current;
    try {
      const { data, error } = await supabase.auth.getUser();
      if (generation !== epoch.current) return;
      if (error && error.name !== 'AuthSessionMissingError') { setStatus('error'); return; }
      setUser(data.user); setStatus(data.user ? 'authenticated' : 'anonymous');
    } catch { if (generation === epoch.current) setStatus('error'); }
  }, []);
  useEffect(() => {
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      ++epoch.current;
      setUser(session?.user || null); setStatus(session?.user ? 'authenticated' : 'anonymous');
      if (event === 'SIGNED_OUT') {
        void queryClient.cancelQueries({ predicate: q => ['auth-profile','studio-library','studio-projects'].includes(String(q.queryKey[0])) });
        queryClient.removeQueries({ predicate: q => ['auth-profile','studio-library','studio-projects'].includes(String(q.queryKey[0])) });
      }
    });
    void refresh();
    const cancelPending = () => { ++epoch.current; };
    return () => { active = false; cancelPending(); data.subscription.unsubscribe(); };
  }, [refresh, queryClient]);
  const profileQuery = useQuery<Profile>({
    queryKey: ['auth-profile', user?.id], enabled: status === 'authenticated' && !!user,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/auth/session', { cache: 'no-store', signal });
      if (!response.ok) throw Error('Não foi possível atualizar seu perfil.');
      return response.json();
    },
    staleTime: 60_000, refetchInterval: 8 * 60_000, refetchOnWindowFocus: true, retry: 1,
  });
  const refreshProfile = useCallback(async () => { await queryClient.invalidateQueries({ queryKey: ['auth-profile'] }); }, [queryClient]);
  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw Error('Não foi possível encerrar a sessão. Tente novamente.');
    ++epoch.current; setUser(null); setStatus('anonymous');
    queryClient.removeQueries({ queryKey: ['auth-profile'] });
    try { sessionStorage.removeItem('am3d-studio-pending'); } catch { /* Embedded browser storage may be unavailable. */ }
  }, [queryClient]);
  const google = useCallback(async (next?: string) => {
    const target = safeAuthNext(next || `${window.location.pathname}${window.location.search}`);
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}` } });
    if (error) throw Error('Não foi possível abrir o Google. Tente no navegador externo.');
  }, []);
  return <Context.Provider value={{ user, status, profile: status === 'authenticated' ? profileQuery.data || null : null, profileError: profileQuery.isError, refresh, refreshProfile, signOut, google }}>{children}</Context.Provider>;
}

export function useAuth() {
  const value = useContext(Context);
  if (!value) throw Error('AuthProvider não encontrado.');
  return value;
}
