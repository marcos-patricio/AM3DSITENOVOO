import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isMissingTableError } from '@/lib/studio/server';
import { DEFAULT_STUDIO_SETTINGS } from '@/lib/studio/constants';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const from = req.nextUrl.searchParams.get('from') || null;
  const to = req.nextUrl.searchParams.get('to') || null;
  const validDate = (v: string | null) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)));
  if (!validDate(from) || !validDate(to) || (from && to && from > to)) return NextResponse.json({ error: 'Período inválido.' }, { status: 400 });
  const db = auth.supabase;
  const results = await Promise.all([
    db.from('digital_models').select('*,digital_categories(*),digital_collections(*),digital_licenses(*)').eq('archived_demo', false).order('sort_order').order('created_at', { ascending: false }),
    db.from('digital_categories').select('*').order('sort_order'),
    db.from('digital_collections').select('*').order('sort_order'),
    db.from('digital_licenses').select('*').order('name'),
    db.from('model_generators').select('*').order('sort_order'),
    db.from('digital_model_files').select('*').order('created_at', { ascending: false }),
    db.from('digital_entitlements').select('*,digital_models(id,title,slug)').order('created_at', { ascending: false }).limit(100),
    db.from('digital_downloads').select('id,model_id,file_id,format,source,created_at,digital_models(id,title,slug)').order('created_at', { ascending: false }).limit(50),
    db.from('studio_settings').select('*').order('id').limit(1).maybeSingle(),
    db.from('digital_model_images').select('*').order('position').order('id'),
    db.rpc('studio_stats', { p_from: from, p_to: to }),
  ]);
  if (results.some(r => isMissingTableError(r.error))) return NextResponse.json({ migrationNeeded: true, models: [], categories: [], collections: [], licenses: [], generators: [], files: [], images: [], downloads: [], entitlements: [], settings: DEFAULT_STUDIO_SETTINGS });
  if (results.some(r => r.error)) return NextResponse.json({ error: 'Não foi possível carregar o Studio. Verifique a migration complementar.' }, { status: 503 });
  const [models, categories, collections, licenses, generators, files, entitlements, downloads, settings, images, stats] = results;
  return NextResponse.json({ migrationNeeded: false, models: models.data || [], categories: categories.data || [], collections: collections.data || [], licenses: licenses.data || [], generators: generators.data || [], files: files.data || [], images: images.data || [], entitlements: entitlements.data || [], downloads: downloads.data || [], settings: settings.data || DEFAULT_STUDIO_SETTINGS, stats: stats.data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
