import { readBoundedJson } from '@/lib/request-body';
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import { isMissingTableError, isUuid } from '@/lib/studio/server';
import {publicModelRelation} from '@/lib/studio/public-model';
import { userRequestAllowed } from '@/lib/studio/user';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ favorites: [], unauthenticated: true });
  }
  const db = createSupabaseAdminClient() || supabase;
  const { data, error } = await db
    .from('digital_favorites')
    .select('id, model_id, created_at, digital_models!inner(*, digital_categories(*), digital_licenses(*))')
    .eq('user_id', user.id)
    .eq('digital_models.active', true).eq('digital_models.archived_demo', false)
    .order('created_at', { ascending: false });

  if (isMissingTableError(error)) {
    return NextResponse.json({ favorites: [] });
  }
  return NextResponse.json({ favorites: (data || []).map(item=>({...item,digital_models:publicModelRelation(item.digital_models)})) });
}

export async function POST(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Faça login para salvar favoritos.' }, { status: 401 });
  }

  if (!userRequestAllowed(req, user.id, 'favorite', 30)) return NextResponse.json({ error: 'Aguarde antes de alterar os favoritos novamente.' }, { status: 429 });
  const body = await readBoundedJson(req, 8192).catch(() => null);
  if (!body) return NextResponse.json({ error: 'Solicitação inválida ou maior que o limite permitido.' }, { status: 400 });
  const modelId = typeof body.modelId === 'string' ? body.modelId.trim() : '';
  if (!modelId || !isUuid(modelId)) {
    return NextResponse.json({ error: 'Modelo inválido.' }, { status: 400 });
  }

  const db = createSupabaseAdminClient() || supabase;
  const { data: model, error: modelError } = await db.from('digital_models').select('id').eq('id', modelId).eq('active', true).eq('archived_demo', false).maybeSingle();
  if (modelError || !model) return NextResponse.json({ error: 'Modelo indispon?vel.' }, { status: 404 });
  const { data: existing, error: selErr } = await db
    .from('digital_favorites')
    .select('id')
    .eq('user_id', user.id)
    .eq('model_id', modelId)
    .maybeSingle();

  if (isMissingTableError(selErr)) {
    return NextResponse.json({ error: 'Execute a migração SQL do AM3D Studio.' }, { status: 503 });
  }

  if (existing) {
    const { error } = await db.from('digital_favorites').delete().eq('id', existing.id);
    if (error) return NextResponse.json({ error: 'N?o foi poss?vel salvar favorito.' }, { status: 503 });
    return NextResponse.json({ favorited: false });
  }

  const { error: insertError } = await db.from('digital_favorites').insert({ user_id: user.id, model_id: modelId });
  if (insertError) return NextResponse.json({ error: 'N?o foi poss?vel salvar favorito.' }, { status: 503 });
  return NextResponse.json({ favorited: true });
}
