import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import { isMissingTableError, isUuid } from '@/lib/studio/server';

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
    .select('id, model_id, created_at, digital_models(*, digital_categories(*), digital_licenses(*))')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (isMissingTableError(error)) {
    return NextResponse.json({ favorites: [] });
  }
  return NextResponse.json({ favorites: data || [] });
}

export async function POST(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Faça login para salvar favoritos.' }, { status: 401 });
  }

  const body = await req.json();
  const modelId = typeof body.modelId === 'string' ? body.modelId.trim() : '';
  if (!modelId || !isUuid(modelId)) {
    return NextResponse.json({ error: 'Modelo inválido.' }, { status: 400 });
  }

  const db = createSupabaseAdminClient() || supabase;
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
    await db.from('digital_favorites').delete().eq('id', existing.id);
    return NextResponse.json({ favorited: false });
  }

  await db.from('digital_favorites').insert({ user_id: user.id, model_id: modelId });
  return NextResponse.json({ favorited: true });
}
