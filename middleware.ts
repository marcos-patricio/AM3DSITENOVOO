import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedMutation } from '@/lib/request-origin';

export async function middleware(request: NextRequest) {
  if (!isAllowedMutation(request)) return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Cache-Control', 'private, no-store');
  if (!request.nextUrl.pathname.startsWith('/admin') && !request.nextUrl.pathname.startsWith('/api/admin')) return response;
  const recreateResponse = () => {
    const pendingCookies = response.cookies.getAll();
    const pendingHeaders = new Headers(response.headers);
    response = NextResponse.next({ request: { headers: request.headers } });
    pendingCookies.forEach(cookie => response.cookies.set(cookie));
    pendingHeaders.forEach((value, key) => { if (!key.startsWith('x-middleware')) response.headers.set(key, value); });
  };
  const withSessionCookies = (result: NextResponse) => {
    response.cookies.getAll().forEach(cookie => result.cookies.set(cookie));
    result.headers.set('X-Robots-Tag', 'noindex, nofollow');
    result.headers.set('Cache-Control', 'private, no-store');
    return result;
  };

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value,
            ...options,
          });
          recreateResponse();
          response.cookies.set({
            name,
            value,
            ...options,
          });
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.delete(name);
          recreateResponse();
          response.cookies.delete({
            name,
            ...options,
          });
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  const session = user ? { user } : null;
  
  const isAdminPath = request.nextUrl.pathname.startsWith('/admin');
  const isAdminApiPath = request.nextUrl.pathname.startsWith('/api/admin');
  const isLoginPath = request.nextUrl.pathname === '/admin/login';
  const isPublicAdminApi = request.nextUrl.pathname === '/api/admin/log-login';
  const adminEmail = (process.env.ADMIN_EMAIL || process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'marcos.patricio1998@gmail.com').toLowerCase().trim();

  // Protect Admin API routes (except public log endpoint)
  if (isAdminApiPath && !isPublicAdminApi) {
    if (!session || session.user.email?.toLowerCase().trim() !== adminEmail) {
      return withSessionCookies(NextResponse.json({ error: 'Acesso não autorizado' }, { status: 401 }));
    }
  }

  // Protect Admin UI Pages
  if (isAdminPath && !isLoginPath) {
    if (!session) {
      return withSessionCookies(NextResponse.redirect(new URL('/admin/login', request.url)));
    }

    if (session.user.email?.toLowerCase().trim() !== adminEmail) {
      const supabaseSignOut = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            get(name: string) {
              return request.cookies.get(name)?.value;
            },
            set(name: string, value: string, options: CookieOptions) {
              response.cookies.set({ name, value, ...options });
            },
            remove(name: string, options: CookieOptions) {
              response.cookies.delete({ name, ...options });
            },
          },
        }
      );
      await supabaseSignOut.auth.signOut();
      return withSessionCookies(NextResponse.redirect(new URL('/admin/login?error=unauthorized', request.url)));
    }
  }

  return response;
}

export const config = {
  matcher: ['/admin/:path*', '/api/:path*'],
};
