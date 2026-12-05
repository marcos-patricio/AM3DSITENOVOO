import { NextResponse } from 'next/server';
import { authContext, logCallbackOutcome, classifyCallbackError, authNoStore, authOrigin } from '@/lib/auth-callback';
import { emailConfirmationInput } from '@/lib/auth-email';
import { accountHref } from '@/lib/auth-redirect';
import { isAdminUser } from '@/lib/supabase-server';
import { PayloadTooLargeError, readBoundedForm } from '@/lib/request-body';

export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  let origin: string;
  try { origin = authOrigin(request); }
  catch { return authNoStore(NextResponse.json({ error: 'Origem do site não configurada.' }, { status: 503 })); }
  if (request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') === 'cross-site') return authNoStore(NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403 }));
  const fail = (next: string, reason: string) => authNoStore(NextResponse.redirect(new URL(`${accountHref(next)}&error=${reason}`, origin), 303));
  let input: ReturnType<typeof emailConfirmationInput> = null;
  try {
    if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return authNoStore(NextResponse.json({ error: 'Formato inválido.' }, { status: 415 }));
    const form = await readBoundedForm(request, 4096);
    input = emailConfirmationInput(form.get('token_hash'), form.get('type'), form.get('next'));
    if (!input) { logCallbackOutcome('email', 'invalid_input'); return fail('/modelos-3d/biblioteca', 'auth_link_invalid'); }
    const context = await authContext(origin);
    const { error } = await context.client.auth.verifyOtp({ token_hash: input.token_hash, type: input.type });
    if (error) { const reason = classifyCallbackError(error); logCallbackOutcome('email', reason); return context.redirect(`${accountHref(input.next)}&error=${reason}`); }
    const { data: { user }, error: identityError } = await context.client.auth.getUser();
    if (identityError || !user?.email_confirmed_at) { logCallbackOutcome('email', 'identity_failed'); return context.redirect(`${accountHref(input.next)}&error=auth_failed`); }
    logCallbackOutcome('email', input.type === 'recovery' ? 'recovery_success' : 'confirmation_success');
    if ((input.next === '/admin' || input.next.startsWith('/admin/')) && !isAdminUser(user)) return context.redirect('/conta?error=admin_forbidden');
    return context.redirect(input.next);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return authNoStore(NextResponse.json({ error: 'Solicitação maior que o limite permitido.' }, { status: 413 }));
    logCallbackOutcome('email', 'unexpected_failure'); return fail(input?.next || '/modelos-3d/biblioteca', 'auth_failed');
  }
}
