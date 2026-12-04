import { readBoundedJson } from '@/lib/request-body';
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import { isMissingTableError, isUuid } from '@/lib/studio/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ configurations: [] });

  const db = createSupabaseAdminClient() || supabase;
  const { data, error } = await db
    .from('model_configurations')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (isMissingTableError(error)) return NextResponse.json({ configurations: [] });
  return NextResponse.json({ configurations: data || [] });
}

export async function POST(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Faça login para salvar sua personalização.' }, { status: 401 });
  }

  const body = await readBoundedJson(req, 1048576).catch(() => null);
  if (!body) return NextResponse.json({ error: 'Solicitação inválida ou maior que o limite permitido.' }, { status: 400 });
  const generatorSlug = typeof body.generatorSlug === 'string' ? body.generatorSlug.trim() : '';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : 'Minha Peça';
  const modelId = typeof body.modelId === 'string' && isUuid(body.modelId) ? body.modelId : null;
  const params = body.params && typeof body.params === 'object' ? body.params : {};

  if (!generatorSlug) {
    return NextResponse.json({ error: 'Gerador inválido.' }, { status: 400 });
  }

  const db = createSupabaseAdminClient() || supabase;
  const { data, error } = await db
    .from('model_configurations')
    .insert({
      user_id: user.id,
      model_id: modelId,
      generator_slug: generatorSlug,
      title,
      params,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: 'Erro ao salvar configuração.' }, { status: 500 });
  }

  return NextResponse.json({ configuration: data });
}

export async function DELETE(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });

  const id = req.nextUrl.searchParams.get('id') || '';
  if (!id || !isUuid(id)) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  const db = createSupabaseAdminClient() || supabase;
  await db.from('model_configurations').delete().eq('id', id).eq('user_id', user.id);
  return NextResponse.json({ deleted: true });
}
