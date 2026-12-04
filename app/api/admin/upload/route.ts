import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { sanitizeInput } from '@/lib/security';
import { readBoundedForm, PayloadTooLargeError } from '@/lib/request-body';
import { preparePublicMedia } from '@/lib/media-upload';
import { randomUUID } from 'node:crypto';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Acesso não autorizado' }, { status: 401 });
  }

  let formData;
  try { formData = await readBoundedForm(request, MAX_UPLOAD_BYTES + 64 * 1024); }
  catch (error) { return NextResponse.json({ error: 'Envio inválido ou maior que 10 MB.' }, { status: error instanceof PayloadTooLargeError ? 413 : 400 }); }
  const file = formData?.get('file');
  const folder = sanitizeInput(formData?.get('folder') || 'general', 40).replace(/[^a-zA-Z0-9_-]/g, '');

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Arquivo não enviado.' }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'O arquivo excede o limite de 10 MB.' }, { status: 400 });
  }

  let media;
  try { media = await preparePublicMedia(file); }
  catch { return NextResponse.json({ error: 'Mídia inválida. Use PNG, JPG, WEBP, GIF, MP4 ou WEBM. SVG não é permitido.' }, { status: 400 }); }
  const filePath = `${folder || 'general'}/${randomUUID()}.${media.extension}`;

  const { error: uploadError } = await auth.supabase.storage.from('images').upload(filePath, media.data, {
    contentType: media.contentType,
    upsert: false,
  });

  if (uploadError) {
    return NextResponse.json({ error: 'Não foi possível enviar a mídia.' }, { status: 503 });
  }

  const {
    data: { publicUrl },
  } = auth.supabase.storage.from('images').getPublicUrl(filePath);

  return NextResponse.json({ url: publicUrl, path: filePath });
}
