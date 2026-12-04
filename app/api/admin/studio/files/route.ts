import { readBoundedForm, readBoundedJson } from '@/lib/request-body';
import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isUuid } from '@/lib/studio/server';
import { downloadName, validateUpload } from '@/lib/studio/upload-validation';
import { preparePublicMedia } from '@/lib/media-upload';
import {parsePrintMetadata} from '@/lib/studio/project/metadata';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const imageUrl = (id: string) => `/api/studio/images/${id}`;

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  try {
    const form = await readBoundedForm(req, 51 * 1024 * 1024);
    let file = form.get('file');
    const modelId = String(form.get('modelId') || '');
    const image = form.get('kind') === 'cover_image';
    if (!(file instanceof File) || !isUuid(modelId)) throw new Error('Salve o rascunho antes de enviar arquivos.');
    let ext = await validateUpload(file, image);
    const metadata=form.get('printMetadata');
    const printMetadata=!image&&typeof metadata==='string'?parsePrintMetadata(metadata):null;
    if (image) {
      const media = await preparePublicMedia(file);
      file = new File([new Uint8Array(media.data)], `${file.name.replace(/\.[^.]+$/, '')}.webp`, { type: 'image/webp' });
      ext = 'webp';
    }
    const db = auth.supabase;
    const { data: model, error: modelError } = await db.from('digital_models').select('id,cover_image_url').eq('id', modelId).maybeSingle();
    if (modelError || !model) throw new Error('Modelo não encontrado.');
    const replaceId = String(form.get('replaceId') || '');
    if (replaceId && (image || !isUuid(replaceId))) throw new Error('Substituição inválida.');
    const { data: previous } = replaceId ? await db.from('digital_model_files').select('*').eq('id', replaceId).eq('model_id', modelId).maybeSingle() : { data: null };
    if (replaceId && !previous) throw new Error('Arquivo a substituir não encontrado.');
    const bucket = image ? 'studio-images' : 'digital-files';
    const path = `${modelId}/${randomUUID()}.${ext}`;
    const mime = image ? ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] || 'application/octet-stream') : (ext === 'stl' ? 'application/octet-stream' : 'application/zip');
    const { error: uploadError } = await db.storage.from(bucket).upload(path, file, { contentType: mime, upsert: false });
    if (uploadError) throw new Error('Não foi possível enviar o arquivo ao armazenamento.');
    const table = image ? 'digital_model_images' : 'digital_model_files';
    const { data: last } = image ? await db.from(table).select('position').eq('model_id', modelId).order('position', { ascending: false }).limit(1) : { data: [] };
    const payload: Record<string, unknown> = image ? {
      model_id: modelId, storage_bucket: bucket, storage_path: path, file_name: file.name.slice(0, 180), file_size_bytes: file.size, position: (last?.[0]?.position ?? -1) + 1,
    } : {
      model_id: modelId, storage_bucket: bucket, storage_path: path, file_name: downloadName(file.name, ext), format: ext, file_size_bytes: file.size,
      version_label: String(form.get('versionLabel') || previous?.version_label || 'v1.0').slice(0, 24), is_primary: previous?.is_primary || form.get('isPrimary') === 'true', is_previewable: ext !== 'zip',
      ...(printMetadata?{print_metadata:printMetadata}:previous?{print_metadata:null}:{}),
    };
    const query = previous ? db.from(table).update(payload).eq('id', previous.id) : db.from(table).insert(payload);
    const { data: row, error: saveError } = await query.select().single();
    if (saveError || !row) {
      const{error:rollbackError}=await db.storage.from(bucket).remove([path]);
      if(rollbackError)await db.from('studio_storage_cleanup').upsert({bucket,path},{onConflict:'bucket,path'});
      throw new Error('Não foi possível salvar o arquivo. O envio foi desfeito.');
    }
    if (previous?.storage_path && previous.storage_bucket === 'digital-files') {
      const { data: shared } = await db.from('digital_model_files').select('id').eq('storage_bucket', 'digital-files').eq('storage_path', previous.storage_path).limit(1);
      const {data:pinned,error:pinError}=await db.rpc('studio_storage_referenced',{p_bucket:previous.storage_bucket,p_path:previous.storage_path});
      if (!pinError && !pinned && shared && !shared.length){const{error:cleanupError}=await db.storage.from('digital-files').remove([previous.storage_path]);if(!cleanupError)await db.from('studio_storage_cleanup').delete().eq('bucket','digital-files').eq('path',previous.storage_path);}
    }
    if (image) {
      const { data: images } = await db.from(table).select('id').eq('model_id', modelId).order('position').order('id');
      const urls = (images || []).map(i => imageUrl(i.id));
      const { error } = await db.from('digital_models').update({ gallery_images: urls, ...(!model.cover_image_url ? { cover_image_url: imageUrl(row.id) } : {}) }).eq('id', modelId);
      if (error) throw new Error('Imagem enviada; não foi possível atualizar a galeria. Reabra o modelo.');
      return NextResponse.json({ image: row, url: imageUrl(row.id), path });
    }
    return NextResponse.json({ file: row });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Falha no envio.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const body = await readBoundedJson(req, 64 * 1024).catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Solicitação inválida ou maior que o limite permitido.' }, { status: 400 });
  const db = auth.supabase;
  if (body.kind === 'image' && Array.isArray(body.orderedIds)) {
    if (!isUuid(body.modelId || '') || !body.orderedIds.every((id: unknown) => typeof id === 'string' && isUuid(id))) return NextResponse.json({ error: 'Ordem inválida.' }, { status: 400 });
    const { error } = await db.rpc('studio_reorder_images', { p_model_id: body.modelId, p_ids: body.orderedIds });
    return NextResponse.json(error ? { error: 'Não foi possível reordenar.' } : { saved: true }, { status: error ? 400 : 200 });
  }
  if (!isUuid(body.id || '')) return NextResponse.json({ error: 'Arquivo inválido.' }, { status: 400 });
  if (body.kind === 'image' && body.isCover === true) {
    const { data: image } = await db.from('digital_model_images').select('id,model_id').eq('id', body.id).maybeSingle();
    if (!image) return NextResponse.json({ error: 'Imagem não encontrada.' }, { status: 404 });
    const { error } = await db.from('digital_models').update({ cover_image_url: imageUrl(image.id) }).eq('id', image.model_id);
    return NextResponse.json(error ? { error: 'Não foi possível definir a capa.' } : { saved: true }, { status: error ? 400 : 200 });
  }
  const { data: file } = await db.from('digital_model_files').select('format').eq('id', body.id).maybeSingle();
  if (!file || typeof body.name !== 'string' || !body.name.trim()) return NextResponse.json({ error: 'Nome inválido.' }, { status: 400 });
  const { error } = await db.from('digital_model_files').update({ file_name: downloadName(body.name, file.format),...(typeof body.versionLabel==='string'&&body.versionLabel.trim()?{version_label:body.versionLabel.trim().slice(0,24)}:{}) }).eq('id', body.id);
  return NextResponse.json(error ? { error: 'Não foi possível renomear.' } : { saved: true }, { status: error ? 400 : 200 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const id = req.nextUrl.searchParams.get('id') || '';
  if (!isUuid(id)) return NextResponse.json({ error: 'Arquivo inválido.' }, { status: 400 });
  const image = req.nextUrl.searchParams.get('kind') === 'image';
  const table = image ? 'digital_model_images' : 'digital_model_files';
  const db = auth.supabase;
  const { data: row, error: readError } = await db.from(table).select('*').eq('id', id).maybeSingle();
  if (readError || !row) return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 });
  // Legacy bytes remain untouched: the old repository/site is a usable backup.
  const { data: shared, error: sharedError } = await db.from(table).select('id').eq('storage_bucket', row.storage_bucket).eq('storage_path', row.storage_path).neq('id', id).limit(1);
  if (sharedError) return NextResponse.json({ error: 'Não foi possível verificar as referências do arquivo.' }, { status: 503 });
  // Delete metadata first. The source guard serializes concurrent template creation
  // against this row, and pinned snapshots retain the original private bytes.
  const { error } = await db.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: 'Não foi possível remover o registro.' }, { status: 503 });
  const {data:pinned,error:pinError}=await db.rpc('studio_storage_referenced',{p_bucket:row.storage_bucket,p_path:row.storage_path});
  let cleanupPending=Boolean(pinError);
  if (!pinError && !pinned && !shared?.length && ['studio-images', 'digital-files'].includes(row.storage_bucket)) {
    const { error } = await db.storage.from(row.storage_bucket).remove([row.storage_path]);
    cleanupPending=Boolean(error);
    if(!error)await db.from('studio_storage_cleanup').delete().eq('bucket',row.storage_bucket).eq('path',row.storage_path);
  }
  if (image) {
    const { data: images } = await db.from(table).select('id').eq('model_id', row.model_id).order('position').order('id');
    const urls = (images || []).map(i => imageUrl(i.id));
    const { data: model } = await db.from('digital_models').select('cover_image_url').eq('id', row.model_id).single();
    await db.from('digital_models').update({ gallery_images: urls, ...(model?.cover_image_url === imageUrl(id) ? { cover_image_url: urls[0] || '' } : {}) }).eq('id', row.model_id);
  }
  return NextResponse.json({ deleted: true,cleanupPending });
}
