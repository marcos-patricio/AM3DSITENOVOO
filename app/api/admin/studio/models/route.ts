import { readBoundedJson } from '@/lib/request-body';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isUuid, slugifyStudio } from '@/lib/studio/server';
import { isSupportedGenerator } from '@/lib/studio/cad/generators/registry';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const body = await readBoundedJson(req, 64 * 1024).catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Solicitação inválida ou maior que o limite permitido.' }, { status: 400 });
  if (body.id && (typeof body.id !== 'string' || !isUuid(body.id))) return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 });
  const title = String(body.title || '').trim().slice(0, 160);
  if (!title) {
    return NextResponse.json({ error: 'Título do modelo é obrigatório.' }, { status: 400 });
  }

  const slug = slugifyStudio(body.slug ? String(body.slug) : title);
  const price = Number(body.price || 0);
  if (!slug || !Number.isFinite(price) || price < 0) return NextResponse.json({ error: 'Endereço ou preço inválido.' }, { status: 400 });
  const { data: storedModel, error: storedReadError } = body.id ? await auth.supabase.from('digital_models').select('cover_image_url,gallery_images,original_download_allowed').eq('id', body.id).maybeSingle() : { data: null, error: null };
  if (storedReadError || (body.id && !storedModel)) return NextResponse.json({ error: 'Não foi possível carregar o modelo para edição.' }, { status: 503 });
  const images: string[] = Array.isArray(storedModel?.gallery_images) ? storedModel.gallery_images : [];
  if (body.active === true) {
    const { data: files } = body.id && isUuid(body.id) ? await auth.supabase.from('digital_model_files').select('id').eq('model_id', body.id).limit(1) : { data: [] };
    if (!files?.length && !(body.is_customizable && body.generator_slug)) return NextResponse.json({ error: 'Salve como rascunho e anexe os arquivos antes de publicar.' }, { status: 400 });
  }
  const isFree = Boolean(body.is_free) || price === 0;
  if(body.is_customizable){
    const generator=body.generator_slug&&isSupportedGenerator(String(body.generator_slug));
    const {data:template}=body.id?await auth.supabase.from('digital_templates').select('id,current_version_id').eq('model_id',body.id).eq('active',true).not('current_version_id','is',null).limit(1).maybeSingle():{data:null};
    if(!generator&&!template)return NextResponse.json({error:'Prepare e publique um template geométrico ou selecione um gerador suportado antes de ativar a personalização.'},{status:400});
  }

  const payload = {
    slug,
    title,
    subtitle: body.subtitle ? String(body.subtitle).trim() : null,
    description: String(body.description || title).trim().slice(0, 20000),
    author: String(body.author || '').trim().slice(0, 300),
    credits: String(body.credits || '').trim().slice(0, 2000),
    license_text: String(body.license_text || '').trim().slice(0, 2000),
    license_url: /^https?:\/\//i.test(String(body.license_url || '')) ? String(body.license_url).slice(0, 2000) : '',
    nozzle_text: String(body.nozzle_text || '').slice(0, 300),
    layer_height_text: String(body.layer_height_text || '').slice(0, 300),
    supports_text: String(body.supports_text || '').slice(0, 300),
    print_instructions: body.print_instructions ? String(body.print_instructions).trim() : null,
    category_id: body.category_id && isUuid(String(body.category_id)) ? body.category_id : null,
    collection_id: body.collection_id && isUuid(String(body.collection_id)) ? body.collection_id : null,
    license_id: body.license_id && isUuid(String(body.license_id)) ? body.license_id : null,
    tags: Array.isArray(body.tags)
      ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : String(body.tags || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
    cover_image_url: storedModel?.cover_image_url || images[0] || '',
    gallery_images: images,
    is_free: isFree,
    price: isFree ? 0 : price,
    is_customizable: Boolean(body.is_customizable),
    original_download_allowed: body.original_download_allowed===undefined ? storedModel?.original_download_allowed??true : body.original_download_allowed!==false,
    generator_slug: body.is_customizable && body.generator_slug ? String(body.generator_slug) : null,
    dimensions_mm: body.dimensions_mm ? String(body.dimensions_mm) : null,
    estimated_weight_g: body.estimated_weight_g ? Number(body.estimated_weight_g) : null,
    estimated_print_minutes: body.estimated_print_minutes ? Number(body.estimated_print_minutes) : null,
    recommended_material: body.recommended_material ? String(body.recommended_material) : 'PLA / PETG',
    nozzle_diameter_mm: body.nozzle_diameter_mm ? Number(body.nozzle_diameter_mm) : 0.4,
    layer_height_mm: body.layer_height_mm ? Number(body.layer_height_mm) : 0.2,
    supports_required: Boolean(body.supports_required),
    infill_percent: body.infill_percent !== undefined ? Number(body.infill_percent) : 20,
    featured: Boolean(body.featured),
    is_new: body.is_new !== undefined ? Boolean(body.is_new) : true,
    active: body.active !== undefined ? Boolean(body.active) : false,
    sort_order: Number(body.sort_order || 0),
    updated_at: new Date().toISOString(),
  };

  const db = auth.supabase;
  if (body.id && isUuid(String(body.id))) {
    const { data, error } = await db
      .from('digital_models')
      .update(payload)
      .eq('id', body.id)
      .select('*, digital_categories(*), digital_collections(*), digital_licenses(*)')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ model: data });
  }

  const { data, error } = await db
    .from('digital_models')
    .insert(payload)
    .select('*, digital_categories(*), digital_collections(*), digital_licenses(*)')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await db.from('digital_model_versions').insert({
    model_id: data.id,
    version_label: 'v1.0',
    changelog: 'Publicação inicial no AM3D Studio.',
    is_latest: true,
  });

  return NextResponse.json({ model: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id') || '';
  if (!id || !isUuid(id)) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  const db = auth.supabase;
  const {data:templates,error:templateError}=await db.from('digital_templates').select('id').eq('model_id',id).limit(1);
  if(templateError)return NextResponse.json({error:'Não foi possível verificar as revisões. Confirme a migration v2.'},{status:503});
  if(templates?.length)return NextResponse.json({error:'Este modelo possui revisões de personalização. Despublique-o para preservar os projetos salvos.'},{status:409});
  const [files, images] = await Promise.all([
    db.from('digital_model_files').select('storage_bucket,storage_path').eq('model_id', id),
    db.from('digital_model_images').select('storage_bucket,storage_path').eq('model_id', id),
  ]);
  if (files.error || images.error) return NextResponse.json({ error: 'Não foi possível verificar os arquivos.' }, { status: 503 });
  const {error:deleteError}=await db.from('digital_models').delete().eq('id',id);
  if(deleteError)return NextResponse.json({error:'Não foi possível excluir. Despublique o modelo para preservar suas referências.'},{status:409});
  let cleanupPending=false;
  for (const bucket of ['digital-files', 'studio-images']) {
    const paths = [...(files.data || []), ...(images.data || [])].filter(f => (f.storage_bucket || 'digital-files') === bucket).map(f => f.storage_path);
    if (paths.length) {
      const { data: shared, error: sharedError } = await db.from(bucket === 'studio-images' ? 'digital_model_images' : 'digital_model_files').select('storage_path').eq('storage_bucket', bucket).in('storage_path', paths).neq('model_id', id);
      if (sharedError){cleanupPending=true;continue;}
      const removable = paths.filter(path => !shared?.some(row => row.storage_path === path));
      const { error } = removable.length ? await db.storage.from(bucket).remove(removable) : { error: null };
      if(error)cleanupPending=true;
      else if(removable.length)await db.from('studio_storage_cleanup').delete().eq('bucket',bucket).in('path',removable);
    }
  }
  // Shared legacy buckets are preserved for the backup site.
  return NextResponse.json({ deleted: true,cleanupPending });
}
