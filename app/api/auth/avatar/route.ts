import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { getRequestUser } from '@/lib/supabase-server';
import { googleAvatar } from '@/lib/auth-avatar';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const user = await getRequestUser();
  if (!user || new URL(request.url).searchParams.get('user') !== user.id) return new NextResponse(null, { status: 404 });
  const url = googleAvatar(user.user_metadata.avatar_url || user.user_metadata.picture);
  if (!url) return new NextResponse(null, { status: 404 });
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000), cache: 'no-store' });
    if (!response.ok || !/^image\/(jpeg|png|webp|gif|avif)(;|$)/i.test(response.headers.get('content-type') || '') || !response.body) throw Error();
    const reader = response.body.getReader(), chunks: Uint8Array[] = [];let size = 0;
    try { for (;;) { const next = await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>2*1024*1024)throw Error();chunks.push(next.value); } }
    finally { await reader.cancel(); }
    const image = await sharp(Buffer.concat(chunks), { limitInputPixels:16_000_000, pages:1, failOn:'warning' }).rotate().resize(128,128,{fit:'cover'}).webp({quality:85}).toBuffer();
    return new NextResponse(new Uint8Array(image), { headers: { 'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff' } });
  } catch { return new NextResponse(null, { status: 404, headers: { 'Cache-Control':'private, no-store' } }); }
}
