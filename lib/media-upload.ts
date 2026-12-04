import 'server-only';
import sharp from 'sharp';

export async function prepareAvatar(file: File) {
  const formats: Record<string,string> = { 'image/png':'png','image/jpeg':'jpeg','image/webp':'webp' };
  if (!formats[file.type] || file.size > 2*1024*1024) throw Error('Use PNG, JPEG ou WebP de até 2 MB.');
  const bytes = Buffer.from(await file.arrayBuffer());
  const decoder = sharp(bytes, { limitInputPixels: 16_000_000, failOn: 'warning' });
  const meta = await decoder.metadata();
  if (meta.format !== formats[file.type] || (meta.pages || 1) !== 1) throw Error('Conteúdo da imagem inválido.');
  const data = await decoder.rotate().resize(512,512,{ fit:'cover', withoutEnlargement:true }).webp({quality:85}).toBuffer();
  return { data, extension:'webp', contentType:'image/webp' };
}

export async function preparePublicMedia(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const bytes = Buffer.from(await file.arrayBuffer());
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    const image = sharp(bytes, { limitInputPixels: 24_000_000, animated: true, failOn: 'warning' });
    const metadata = await image.metadata();
    const expected = ext === 'jpg' ? 'jpeg' : ext;
    if (metadata.format !== expected || (metadata.pages || 1) > 30) throw new Error('Conteúdo ou quantidade de quadros inválidos.');
    const data = await image.rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
    return { data, extension: 'webp', contentType: 'image/webp' };
  }
  const mp4 = ext === 'mp4' && bytes.subarray(4, 8).toString('ascii') === 'ftyp';
  const webm = ext === 'webm' && bytes.subarray(0, 4).toString('hex') === '1a45dfa3';
  if (!mp4 && !webm) throw new Error('Use imagens PNG, JPG, WEBP, GIF ou vídeos MP4/WEBM válidos. SVG enviado não é permitido.');
  return { data: bytes, extension: ext, contentType: mp4 ? 'video/mp4' : 'video/webm' };
}
