import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isMissingTableError } from '@/lib/studio/server';
import {
  DEFAULT_STUDIO_SETTINGS,
  FALLBACK_DIGITAL_CATEGORIES,
  FALLBACK_DIGITAL_COLLECTIONS,
  FALLBACK_DIGITAL_LICENSES,
  FALLBACK_DIGITAL_MODELS,
  FALLBACK_GENERATORS,
} from '@/lib/studio/constants';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const db = auth.supabase;
  const [modelsRes, catsRes, colsRes, licsRes, gensRes, filesRes, entRes, dlRes, settingsRes] =
    await Promise.all([
      db
        .from('digital_models')
        .select('*, digital_categories(*), digital_collections(*), digital_licenses(*)')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false }),
      db.from('digital_categories').select('*').order('sort_order', { ascending: true }),
      db.from('digital_collections').select('*').order('sort_order', { ascending: true }),
      db.from('digital_licenses').select('*').order('name', { ascending: true }),
      db.from('model_generators').select('*').order('sort_order', { ascending: true }),
      db.from('digital_model_files').select('*').order('created_at', { ascending: false }),
      db
        .from('digital_entitlements')
        .select('*, digital_models(id, title, slug)')
        .order('created_at', { ascending: false })
        .limit(100),
      db
        .from('digital_downloads')
        .select('*, digital_models(id, title, slug)')
        .order('created_at', { ascending: false })
        .limit(50),
      db.from('studio_settings').select('*').maybeSingle(),
    ]);

  const migrationNeeded = isMissingTableError(modelsRes.error);
  if (migrationNeeded) {
    return NextResponse.json({
      migrationNeeded: true,
      models: FALLBACK_DIGITAL_MODELS,
      categories: FALLBACK_DIGITAL_CATEGORIES,
      collections: FALLBACK_DIGITAL_COLLECTIONS,
      licenses: FALLBACK_DIGITAL_LICENSES,
      generators: FALLBACK_GENERATORS,
      files: [],
      entitlements: [],
      downloads: [],
      settings: DEFAULT_STUDIO_SETTINGS,
    });
  }

  return NextResponse.json({
    migrationNeeded: false,
    models: modelsRes.data || [],
    categories: catsRes.data || [],
    collections: colsRes.data || [],
    licenses: licsRes.data || [],
    generators: gensRes.data || [],
    files: filesRes.data || [],
    entitlements: entRes.data || [],
    downloads: dlRes.data || [],
    settings: settingsRes.data || DEFAULT_STUDIO_SETTINGS,
  });
}
