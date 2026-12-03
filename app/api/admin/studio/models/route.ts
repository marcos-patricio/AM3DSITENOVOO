import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isUuid, slugifyStudio } from '@/lib/studio/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const body = await req.json();
  const title = String(body.title || '').trim();
  if (!title) {
    return NextResponse.json({ error: 'Título do modelo é obrigatório.' }, { status: 400 });
  }

  const slug = slugifyStudio(body.slug ? String(body.slug) : title);
  const price = Math.max(0, Number(body.price || 0));
  const isFree = Boolean(body.is_free) || price === 0;

  const payload = {
    slug,
    title,
    subtitle: body.subtitle ? String(body.subtitle).trim() : null,
    description: String(body.description || title).trim(),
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
    cover_image_url: String(body.cover_image_url || '/images/studio/model-desk-organizer.svg'),
    gallery_images: Array.isArray(body.gallery_images)
      ? body.gallery_images
      : [String(body.cover_image_url || '/images/studio/model-desk-organizer.svg')],
    is_free: isFree,
    price: isFree ? 0 : price,
    is_customizable: Boolean(body.is_customizable),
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
    active: body.active !== undefined ? Boolean(body.active) : true,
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

  const { error } = await auth.supabase.from('digital_models').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: true });
}
