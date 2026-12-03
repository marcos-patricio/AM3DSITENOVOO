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
  const type = body.type === 'collection' ? 'collection' : body.type === 'license' ? 'license' : 'category';
  const db = auth.supabase;

  if (type === 'license') {
    const payload = {
      code: slugifyStudio(String(body.code || body.name || 'licenca')),
      name: String(body.name || '').trim(),
      license_type: body.license_type === 'commercial' ? 'commercial' : 'personal',
      summary: String(body.summary || '').trim(),
      commercial_allowed: body.license_type === 'commercial',
      active: body.active !== undefined ? Boolean(body.active) : true,
    };
    const { data, error } = await db.from('digital_licenses').upsert(payload, { onConflict: 'code' }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ item: data });
  }

  if (type === 'collection') {
    const payload = {
      name,
      slug: slugifyStudio(String(body.slug || name)),
      description: body.description ? String(body.description) : null,
      featured: Boolean(body.featured),
      sort_order: Number(body.sort_order || 0),
      active: body.active !== undefined ? Boolean(body.active) : true,
    };
    if (body.id && isUuid(String(body.id))) {
      const { data, error } = await db.from('digital_collections').update(payload).eq('id', body.id).select().single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ item: data });
    }
    const { data, error } = await db.from('digital_collections').insert(payload).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ item: data });
  }

  const catPayload = {
    name,
    slug: slugifyStudio(String(body.slug || name)),
    description: body.description ? String(body.description) : null,
    icon: body.icon ? String(body.icon) : 'Box',
    sort_order: Number(body.sort_order || 0),
    active: body.active !== undefined ? Boolean(body.active) : true,
  };

  if (body.id && isUuid(String(body.id))) {
    const { data, error } = await db.from('digital_categories').update(catPayload).eq('id', body.id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ item: data });
  }

  const { data, error } = await db.from('digital_categories').insert(catPayload).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ item: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id') || '';
  const type = req.nextUrl.searchParams.get('type') || 'category';
  if (!isUuid(id)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const table =
    type === 'collection'
      ? 'digital_collections'
      : type === 'license'
      ? 'digital_licenses'
      : 'digital_categories';

  await auth.supabase.from(table).delete().eq('id', id);
  return NextResponse.json({ deleted: true });
}
