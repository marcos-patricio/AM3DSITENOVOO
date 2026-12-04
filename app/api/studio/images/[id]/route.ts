import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, requireAdminUser } from '@/lib/supabase-server';
import { isUuid } from '@/lib/studio/server';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new NextResponse(null, { status: 404 });
  const db = createSupabaseAdminClient();
  if (!db) return new NextResponse(null, { status: 503 });
  const { data: image } = await db.from('digital_model_images').select('*,digital_models!inner(active,archived_demo)').eq('id', id).maybeSingle();
  if (!image) return new NextResponse(null, { status: 404 });
  if ((!image.digital_models?.active || image.digital_models?.archived_demo) && !(await requireAdminUser()).authorized) return new NextResponse(null, { status: 404 });
  if (!['studio-images', 'model3d-images'].includes(image.storage_bucket)) return new NextResponse(null, { status: 404 });
  const { data, error } = await db.storage.from(image.storage_bucket).createSignedUrl(image.storage_path, 60);
  if (error || !data?.signedUrl) return new NextResponse(null, { status: 503 });
  return NextResponse.redirect(data.signedUrl, { status: 307, headers: { 'Cache-Control': 'private, no-store' } });
}
