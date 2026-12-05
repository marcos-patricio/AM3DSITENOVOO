import { authDiagnostic, authFailure, authNoStore } from '@/lib/auth-callback';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { safeAuthNext, accountHref } from '@/lib/auth-redirect';
import { isAdminUser } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeAuthNext(url.searchParams.get('next'));
  let origin: string;
  try {
    const site = new URL(process.env.SITE_URL || (process.env.NODE_ENV !== 'production' ? url.origin : ''));
    if (site.username || site.password || (site.protocol !== 'https:' && !(['localhost','127.0.0.1','[::1]'].includes(site.hostname) && site.protocol === 'http:'))) throw Error();
    origin = site.origin;
  } catch { return authNoStore(NextResponse.json({ error: 'Origem do site não configurada.' }, { status: 503 })); }
  const pending: Array<{ name: string; value: string; options?: import('@supabase/ssr').CookieOptions }> = [];
  const authHeaders = new Map<string,string>();
  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin), 303);
    pending.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    authHeaders.forEach((value,key) => response.headers.set(key,value));
    return authNoStore(response);
  };
  const failed = `${accountHref(next)}&error=auth_failed`;
  if (url.searchParams.has('error')) {
    const reason = url.searchParams.get('error') === 'access_denied' ? 'oauth_cancelled' : authFailure({ code: url.searchParams.get('error_code') });
    authDiagnostic('pkce', reason); return redirect(`${accountHref(next)}&error=${reason}`);
  }
  if (!url.searchParams.get('code')) { authDiagnostic('pkce', 'missing_code'); return redirect(`${accountHref(next)}&error=auth_link_invalid`); }
  const store = await cookies();
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { cookies: {
    getAll: () => store.getAll(),
    setAll(values, headers) { values.forEach(value => { store.set(value.name, value.value, value.options); pending.push(value); }); Object.entries(headers || {}).forEach(([key,value]) => authHeaders.set(key,value)); },
  } });
  try {
    const hasVerifier = store.getAll().some(c => /-code-verifier(?:\.\d+)?$/.test(c.name) && c.value.length > 0);
    if (!hasVerifier) { authDiagnostic('pkce', 'pkce_missing'); return redirect(`${accountHref(next)}&error=pkce_missing`); }
    const { error } = await client.auth.exchangeCodeForSession(url.searchParams.get('code')!);
    if (error) { const reason = authFailure(error); authDiagnostic('pkce', reason, true); return redirect(`${accountHref(next)}&error=${reason}`); }
    const { data: { user }, error: identityError } = await client.auth.getUser();
    if (identityError || !user) return redirect(failed);
    authDiagnostic('pkce', 'success', true);
    if ((next === '/admin' || next.startsWith('/admin/')) && !isAdminUser(user)) return redirect('/conta?error=admin_forbidden');
    return redirect(next);
  } catch { authDiagnostic('pkce', 'unexpected_failure'); return redirect(failed); }
}
