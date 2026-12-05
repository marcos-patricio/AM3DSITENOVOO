import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedMutation } from '@/lib/request-origin';
import { commercialPath } from '@/lib/store-mode-paths';

export async function middleware(request: NextRequest) {
  if (process.env.SITE_URL) {
    const canonical = new URL(process.env.SITE_URL);
    const hosts = ['am3dimpressoes.com.br','www.am3dimpressoes.com.br'];
    if (hosts.includes(request.nextUrl.hostname) && hosts.includes(canonical.hostname) && canonical.hostname !== request.nextUrl.hostname) {
      const target = new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, canonical.origin);
      return NextResponse.redirect(target, 307);
    }
  }
  if (!isAllowedMutation(request)) return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403 });
  const pathname = request.nextUrl.pathname;
  const admin = pathname === '/admin' || pathname.startsWith('/admin/');
  const adminApi = pathname.startsWith('/api/admin/');
  let response = NextResponse.next({ request });
  const pending = new Map<string, { name: string; value: string; options?: import('@supabase/ssr').CookieOptions }>();
  const authHeaders = new Map<string,string>();
  const carry = (result: NextResponse) => {
    pending.forEach(({ name, value, options }) => result.cookies.set(name, value, options));
    authHeaders.forEach((value,key) => result.headers.set(key,value));
    result.headers.set('Cache-Control', 'private, no-store');
    if (admin || pathname.startsWith('/api/') || pathname === '/conta' || pathname.includes('/biblioteca') || pathname.includes('/favoritos') || pathname.includes('/projetos/')) result.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return result;
  };
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kyzpcxawbnmztichlwrl.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_1dvXRJuFbOiSai6LlFoiqg_6b1UGww6',
    { cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        values.forEach(({ name, value, options }) => { request.cookies.set(name, value); pending.set(name, { name, value, options }); });
        Object.entries(headers || {}).forEach(([key,value]) => authHeaders.set(key,value));
        response = NextResponse.next({ request });
      },
    } },
  );
  let user: import('@supabase/supabase-js').User | null = null;
  if (admin || adminApi || (!pathname.startsWith('/auth/') && request.cookies.getAll().some(c => /^sb-.*-auth-token(?:\.\d+)?$/.test(c.name)))) {
    try { const result = await client.auth.getUser(); user = result.error ? null : result.data.user; }
    catch { return carry(NextResponse.json({ error: 'Autenticação temporariamente indisponível.' }, { status: 503 })); }
  }
  const email = (process.env.ADMIN_EMAIL || process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'marcos.patricio1998@gmail.com').toLowerCase().trim();
  const authorized = !!user?.email_confirmed_at && user?.email?.toLowerCase().trim() === email;
  if (adminApi && pathname !== '/api/admin/log-login' && !authorized) return carry(NextResponse.json({ error: 'Acesso não autorizado.' }, { status: user ? 403 : 401 }));
  if (admin && pathname !== '/admin/login' && !authorized) return carry(NextResponse.redirect(new URL(user ? '/conta?error=admin_forbidden' : '/admin/login', request.url)));
  if (commercialPath(pathname) && !pathname.startsWith('/api/')) {
    const { data, error } = await client.from('store_settings').select('store_enabled').order('id').limit(1).maybeSingle();
    if (error || data?.store_enabled !== true) {
      if (pathname.startsWith('/api/')) return carry(NextResponse.json({ error: error ? 'Disponibilidade da loja indisponível.' : 'A loja está temporariamente desativada.', code: error ? 'STORE_UNAVAILABLE' : 'STORE_CLOSED' }, { status: error ? 503 : 423 }));
      return carry(NextResponse.redirect(new URL('/modelos-3d', request.url), 307));
    }
  }
  return carry(response);
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|images/|fonts/|workers/|.*\\.(?:png|jpg|jpeg|webp|gif|svg|ico|woff2?|ttf|wasm|js|css)$).*)'] };
