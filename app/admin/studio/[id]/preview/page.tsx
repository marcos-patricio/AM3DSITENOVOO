import { notFound, redirect } from 'next/navigation';
import { requireAdminUser } from '@/lib/supabase-server';
import { getStudioModelBySlug, isUuid } from '@/lib/studio/server';
import StudioModelDetailClient from '@/components/studio/StudioModelDetailClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Prévia administrativa | AM3DBR', robots: { index: false, follow: false } };

export default async function ModelPreview({ params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminUser();
  if (!auth.authorized) redirect('/admin/login');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { data: row } = await auth.supabase.from('digital_models').select('slug').eq('id', id).eq('archived_demo', false).maybeSingle();
  if (!row) notFound();
  const data = await getStudioModelBySlug(row.slug, true);
  if (!data.model) notFound();
  return <StudioModelDetailClient model={data.model} files={data.files} versions={data.versions} user={data.user} adminPreview />;
}
