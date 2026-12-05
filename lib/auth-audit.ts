import 'server-only';
import type { User } from '@supabase/supabase-js';
import { createSupabaseAdminClient, isAdminUser } from '@/lib/supabase-server';

/** The identity comes from server-side getUser, never from a request payload. */
export async function recordVerifiedAdminLogin(user: User | null, source: 'pkce_callback' | 'authenticated_admin_request'): Promise<boolean> {
  if (!isAdminUser(user)) return false;
  try {
    const db = createSupabaseAdminClient();
    if (!db) return false;
    const { error } = await db.from('login_logs').insert({
      email: user.email,
      success: true,
      attempt_type: source === 'pkce_callback' ? 'auth_callback' : 'session_check',
      ip_address: 'redacted',
      user_agent: source === 'pkce_callback' ? 'Verified Supabase PKCE callback' : 'Verified administrative session',
    }).abortSignal(AbortSignal.timeout(2500));
    if (error) throw Error('Audit unavailable');
    return true;
  } catch {
    console.warn('[AM3DBR auth audit] Registro temporariamente indisponível.');
    return false;
  }
}
