import { readBoundedJson } from '@/lib/request-body';
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import { isMissingTableError, isUuid } from '@/lib/studio/server';
import {userRequestAllowed} from '@/lib/studio/user';
import {isSupportedGenerator} from '@/lib/studio/cad/generators/registry';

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

  if(!userRequestAllowed(req,user.id,'generator-save',20))return NextResponse.json({error:'Aguarde antes de salvar novamente.'},{status:429});
  const body = await readBoundedJson(req, 131072).catch(() => null);
  if (!body) return NextResponse.json({ error: 'Solicitação inválida ou maior que o limite permitido.' }, { status: 400 });
  const generatorSlug = typeof body.generatorSlug === 'string' ? body.generatorSlug.trim() : '';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : 'Minha Peça';
  const modelId = typeof body.modelId === 'string' && isUuid(body.modelId) ? body.modelId : null;
  const params = body.params && typeof body.params === 'object' ? body.params : {};

  if (!isSupportedGenerator(generatorSlug)||Array.isArray(params)) {
    return NextResponse.json({ error: 'Gerador inválido.' }, { status: 400 });
  }

  const db = createSupabaseAdminClient() || supabase;
  if(params.svgContent)return NextResponse.json({error:'Guarde seu SVG como arquivo privado antes de salvar.'},{status:400});
  const assetId=params.svgAssetId;
  if(assetId){
    if(!isUuid(assetId))return NextResponse.json({error:'SVG inválido.'},{status:400});
    const{data:asset}=await db.from('studio_user_assets').select('id').eq('id',assetId).eq('user_id',user.id).eq('kind','svg').maybeSingle();
    if(!asset)return NextResponse.json({error:'SVG não encontrado.'},{status:404});
  }
  const {data,error}=await db.rpc('studio_save_generator_project',{p_user_id:user.id,p_model_id:modelId,p_generator:generatorSlug,p_title:title,p_params:params,p_asset_id:assetId||null});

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
