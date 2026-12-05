import { requireAdminUser } from '@/lib/supabase-server';
import { recordVerifiedAdminLogin } from '@/lib/auth-audit';
import { checkRateLimit } from '@/lib/security';
import { NextResponse } from 'next/server';

export async function POST() {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ success: false, error: 'Não autorizado.' }, { status: 401 });
  if (!checkRateLimit('verified-login-log:' + auth.user.id, 10, 60000).allowed) return NextResponse.json({ success: false, error: 'Aguarde antes de registrar novamente.' }, { status: 429 });
  const saved = await recordVerifiedAdminLogin(auth.user, 'authenticated_admin_request');
  return NextResponse.json({ success: saved }, { status: saved ? 200 : 503 });
}
