import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase-server';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const rawNext = requestUrl.searchParams.get('next') ?? '/admin';
  const safeNext =
    rawNext.startsWith('/') && !rawNext.startsWith('//') && !/[\\\u0000-\u0020]/.test(rawNext) ? rawNext : '/modelos-3d';

  let origin: string;
  try {
    const configured = process.env.SITE_URL || (process.env.NODE_ENV !== 'production' ? requestUrl.origin : '');
    const site = new URL(configured);
    // Production-build previews may run on loopback; network deployments require HTTPS.
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname);
    if (site.username || site.password || (site.protocol !== 'https:' && !(loopback && site.protocol === 'http:'))) throw new Error('Invalid site URL');
    origin = site.origin;
  } catch {
    return NextResponse.json({ error: 'Origem do site não configurada.' }, { status: 503 });
  }

  if (code) {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          get(name: string) {
            return cookieStore.get(name)?.value;
          },
          set(name: string, value: string, options: CookieOptions) {
            cookieStore.set({ name, value, ...options });
          },
          remove(name: string, options: CookieOptions) {
            cookieStore.delete({ name, ...options });
          },
        },
      }
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const session = user ? { user } : null;
      const adminEmail = (
        process.env.ADMIN_EMAIL ||
        process.env.NEXT_PUBLIC_ADMIN_EMAIL ||
        'marcos.patricio1998@gmail.com'
      )
        .toLowerCase()
        .trim();

      const isAdminArea = safeNext.startsWith('/admin');
      const isAuthorizedAdmin = session?.user.email?.toLowerCase().trim() === adminEmail;

      if (!isAdminArea) {
        return NextResponse.redirect(`${origin}${safeNext}`);
      }

      if (isAuthorizedAdmin) {
        await createSupabaseAdminClient()?.from('login_logs').insert({
          email: session!.user.email,
          success: true,
          ip_address: 'redacted',
          user_agent: 'OAuth callback',
        });
        return NextResponse.redirect(`${origin}${safeNext}`);
      } else {
        if (session?.user.email) {
          await createSupabaseAdminClient()?.from('login_logs').insert({
            email: session.user.email,
            success: false,
            ip_address: 'redacted',
            user_agent: 'OAuth callback',
          });
        }
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/admin/login?error=unauthorized`);
      }
    } else {
      await createSupabaseAdminClient()?.from('login_logs').insert({
        email: 'Auth Error',
        success: false,
        ip_address: 'redacted',
        user_agent: 'OAuth callback',
      });
    }
  }

  return NextResponse.redirect(`${origin}/admin/login?error=auth_failed`);
}
