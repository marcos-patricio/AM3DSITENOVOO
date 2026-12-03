import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isUuid } from '@/lib/studio/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const formData = await req.formData();
  const kind = String(formData.get('kind') || 'digital_file');
  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Arquivo inválido.' }, { status: 400 });
  }

  const db = auth.supabase;
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (kind === 'cover_image') {
    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)) {
      return NextResponse.json({ error: 'Formato de imagem não suportado.' }, { status: 400 });
    }
    const path = `covers/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: upErr } = await db.storage
      .from('studio-images')
      .upload(path, buffer, { contentType: file.type || 'image/png', upsert: false });
    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });

    const { data: pub } = db.storage.from('studio-images').getPublicUrl(path);
    return NextResponse.json({ url: pub.publicUrl, path });
  }

  const modelId = String(formData.get('modelId') || '').trim();
  if (!isUuid(modelId)) {
    return NextResponse.json({ error: 'Modelo inválido para anexo.' }, { status: 400 });
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['stl', '3mf', 'zip'].includes(ext)) {
    return NextResponse.json({ error: 'Envie apenas arquivos STL, 3MF ou ZIP.' }, { status: 400 });
  }

  const versionLabel = String(formData.get('versionLabel') || 'v1.0').slice(0, 24);
  const isPrimary = String(formData.get('isPrimary') || 'false') === 'true';
  const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `models/${modelId}/${Date.now()}-${cleanName}`;

  const { error: upErr } = await db.storage
    .from('digital-files')
    .upload(storagePath, buffer, {
      contentType: ext === 'zip' ? 'application/zip' : 'application/octet-stream',
      upsert: false,
    });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });

  if (isPrimary) {
    await db.from('digital_model_files').update({ is_primary: false }).eq('model_id', modelId);
  }

  const { data: row, error: insErr } = await db
    .from('digital_model_files')
    .insert({
      model_id: modelId,
      file_name: cleanName,
      format: ext as 'stl' | '3mf' | 'zip',
      storage_path: storagePath,
      file_size_bytes: file.size,
      version_label: versionLabel,
      is_primary: isPrimary,
      is_previewable: ext === 'stl' || ext === '3mf',
    })
    .select()
    .single();

  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });
  return NextResponse.json({ file: row });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const fileId = req.nextUrl.searchParams.get('id') || '';
  if (!isUuid(fileId)) {
    return NextResponse.json({ error: 'Arquivo inválido.' }, { status: 400 });
  }

  const db = auth.supabase;
  const { data: existing } = await db
    .from('digital_model_files')
    .select('id, storage_path')
    .eq('id', fileId)
    .maybeSingle();

  if (existing?.storage_path) {
    await db.storage.from('digital-files').remove([existing.storage_path]);
  }
  await db.from('digital_model_files').delete().eq('id', fileId);
  return NextResponse.json({ deleted: true });
}
