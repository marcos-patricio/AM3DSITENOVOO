'use client';

import { validateUpload } from './upload-validation';

/** Reuses the legacy uploader's 1600px WebP preparation before sending photos. */
export async function prepareStudioImage(file: File): Promise<File> {
  await validateUpload(file, true);
  if (typeof createImageBitmap === 'undefined') return file;
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width > 16000 || bitmap.height > 16000) throw new Error('Imagem muito grande. Reduza as dimensões antes de enviar.');
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível preparar a imagem.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.86));
    return blob?.type === 'image/webp' && (blob.size < file.size || scale < 1)
      ? new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.webp`, { type: 'image/webp' }) : file;
  } finally { bitmap.close(); }
}
