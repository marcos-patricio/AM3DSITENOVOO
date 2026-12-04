import { readBoundedJson } from '@/lib/request-body';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isUuid } from '@/lib/studio/server';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const body = await readBoundedJson(req, 64 * 1024).catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Solicitação inválida ou maior que o limite permitido.' }, { status: 400 });
  const id = String(body.id || '').trim();
  const status = ['pending', 'active', 'revoked'].includes(body.status) ? body.status : null;

  if (!isUuid(id) || !status) {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from('digital_entitlements')
    .update({
      status,
      granted_by: auth.user.email || 'admin',
      notes: body.notes ? String(body.notes) : undefined,
    })
    .eq('id', id)
    .select('*, digital_models(id, title, slug)')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ entitlement: data });
}
