import { readBoundedJson } from '@/lib/request-body';
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import { isMissingTableError, isUuid } from '@/lib/studio/server';
import { digitalCommerceEnabled } from '@/lib/studio/mode';
import { userRequestAllowed } from '@/lib/studio/user';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!await digitalCommerceEnabled()) return NextResponse.json({ error: 'Solicitações comerciais digitais estão desativadas.' }, { status: 403 });
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Entre com sua conta Google antes de solicitar a liberação.' },
      { status: 401 }
    );
  }

  if (!userRequestAllowed(req, user.id, 'entitlement-request', 10)) return NextResponse.json({ error: 'Aguarde antes de solicitar uma liberação novamente.' }, { status: 429 });
  const body = await readBoundedJson(req, 8192).catch(() => null);
  if (!body) return NextResponse.json({ error: 'Solicitação inválida ou maior que o limite permitido.' }, { status: 400 });
  const modelId = typeof body.modelId === 'string' ? body.modelId.trim() : '';
  const notes = typeof body.notes === 'string' ? body.notes.slice(0, 300) : '';

  if (!modelId || !isUuid(modelId)) {
    return NextResponse.json({ error: 'Modelo inválido.' }, { status: 400 });
  }

  const db = createSupabaseAdminClient() || supabase;
  const { data: model, error: modelError } = await db.from('digital_models').select('id').eq('id', modelId).eq('active', true).eq('archived_demo', false).maybeSingle();
  if (modelError || !model) return NextResponse.json({ error: 'Modelo indispon?vel.' }, { status: 404 });
  const { data: existing, error: checkErr } = await db
    .from('digital_entitlements')
    .select('id, status')
    .eq('user_id', user.id)
    .eq('model_id', modelId)
    .maybeSingle();

  if (isMissingTableError(checkErr)) {
    return NextResponse.json(
      { error: 'Tabela de liberações ainda não configurada no Supabase.' },
      { status: 503 }
    );
  }

  if (existing?.status === 'active') {
    return NextResponse.json({ entitlement: existing, alreadyActive: true });
  }

  if (existing) {
    const { data: updated, error: updateError } = await db
      .from('digital_entitlements')
      .update({ status: 'pending', notes })
      .eq('id', existing.id)
      .select()
      .single();
    if (updateError) return NextResponse.json({ error: 'N?o foi poss?vel registrar a solicita??o.' }, { status: 503 });
    return NextResponse.json({ entitlement: updated });
  }

  const { data: inserted, error: insErr } = await db
    .from('digital_entitlements')
    .insert({
      user_id: user.id,
      user_email: user.email || '',
      model_id: modelId,
      status: 'pending',
      source: 'manual',
      notes: notes || 'Solicitação via AM3D Studio',
    })
    .select()
    .single();

  if (insErr) {
    return NextResponse.json({ error: 'Não foi possível registrar a solicitação.' }, { status: 500 });
  }

  return NextResponse.json({ entitlement: inserted });
}
