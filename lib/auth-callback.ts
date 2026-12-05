import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

/** Callers pass fixed outcome identifiers, never URLs, errors, tokens or identities. */
export function logCallbackOutcome(flow: 'pkce' | 'email', outcome: string, hasVerifier = false) {
  console.info('[AM3DBR auth]', JSON.stringify({ flow, outcome, hasVerifier }));
}
export function authOrigin(request: Request): string {
  const site = new URL(process.env.SITE_URL || (process.env.NODE_ENV !== 'production' ? request.url : ''));
  if (site.username || site.password || (site.protocol !== 'https:' && !(['localhost','127.0.0.1','[::1]'].includes(site.hostname) && site.protocol === 'http:'))) throw Error('Invalid auth origin');
  return site.origin;
}
export function authNoStore(response: NextResponse) {
  for (const [key,value] of Object.entries({ 'Cache-Control':'private, no-store, max-age=0', 'CDN-Cache-Control':'no-store', 'X-LiteSpeed-Cache-Control':'no-cache', Pragma:'no-cache', Expires:'0', 'Referrer-Policy':'no-referrer', 'X-Robots-Tag':'noindex, nofollow' })) response.headers.set(key,value);
  return response;
}
export function classifyCallbackError(error: unknown): 'auth_link_expired' | 'pkce_missing' | 'auth_failed' {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  if (['otp_expired','flow_state_expired','flow_state_not_found'].includes(String(code))) return 'auth_link_expired';
  if (['bad_code_verifier','bad_code_verifier_format','pkce_verifier_not_found','pkce_code_verifier_not_found'].includes(String(code))) return 'pkce_missing';
  return 'auth_failed';
}
export async function authContext(origin: string) {
  const store = await cookies();
  const pending: Array<{ name: string; value: string; options?: import('@supabase/ssr').CookieOptions }> = [];
  const headers = new Map<string,string>();
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { cookies: {
    getAll: () => store.getAll(),
    setAll(values, extra) {
      values.forEach(value => { store.set(value.name, value.value, value.options); pending.push(value); });
      Object.entries(extra || {}).forEach(([key,value]) => headers.set(key,value));
    },
  } });
  return { client, hasVerifier: store.getAll().some(c => /-code-verifier(?:\.\d+)?$/.test(c.name) && c.value.length > 0),
    redirect(path: string) {
      const response = NextResponse.redirect(new URL(path, origin), 303);
      pending.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      headers.forEach((value,key) => response.headers.set(key,value));
      return authNoStore(response);
    },
  };
}
