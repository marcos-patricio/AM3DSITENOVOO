import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { safeAuthNext, accountHref } from '@/lib/auth-redirect';
import { isAdminUser } from '@/lib/supabase-server';
import { recordVerifiedAdminLogin } from '@/lib/auth-audit';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeAuthNext(url.searchParams.get('next'));
  let origin: string;
  try {
    const site = new URL(process.env.SITE_URL || (process.env.NODE_ENV !== 'production' ? url.origin : ''));
    if (site.username || site.password || (site.protocol !== 'https:' && !(['localhost','127.0.0.1','[::1]'].includes(site.hostname) && site.protocol === 'http:'))) throw Error();
    origin = site.origin;
  } catch { return NextResponse.json({ error: 'Origem do site não configurada.' }, { status: 503 }); }
  const pending: Array<{ name: string; value: string; options?: import('@supabase/ssr').CookieOptions }> = [];
  const authHeaders = new Map<string,string>();
  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin), 303);
    pending.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    authHeaders.forEach((value,key) => response.headers.set(key,value));
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  };
  const failed = `${accountHref(next)}&error=${url.searchParams.get('error') === 'access_denied' ? 'oauth_cancelled' : 'auth_failed'}`;
  if (!url.searchParams.get('code') || url.searchParams.has('error')) return redirect(failed);
  const store = await cookies();
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { cookies: {
    getAll: () => store.getAll(),
    setAll(values, headers) { values.forEach(value => { store.set(value.name, value.value, value.options); pending.push(value); }); Object.entries(headers || {}).forEach(([key,value]) => authHeaders.set(key,value)); },
  } });
  try {
    const { error } = await client.auth.exchangeCodeForSession(url.searchParams.get('code')!);
    if (error) return redirect(failed);
    const { data: { user }, error: identityError } = await client.auth.getUser();
    if (identityError || !user) return redirect(failed);
    if ((next === '/admin' || next.startsWith('/admin/')) && !isAdminUser(user)) return redirect('/conta?error=admin_forbidden');
    if (isAdminUser(user)) await recordVerifiedAdminLogin(user, 'pkce_callback');
    return redirect(next);
  } catch { return redirect(failed); }
}
