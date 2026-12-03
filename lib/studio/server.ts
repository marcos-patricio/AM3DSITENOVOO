import { createSupabaseAdminClient, createSupabaseServerClient, getAuthorizedAdminEmail } from '@/lib/supabase-server';
import {
  DEFAULT_STUDIO_SETTINGS,
  FALLBACK_DIGITAL_CATEGORIES,
  FALLBACK_DIGITAL_COLLECTIONS,
  FALLBACK_DIGITAL_LICENSES,
  FALLBACK_DIGITAL_MODELS,
  FALLBACK_GENERATORS,
} from '@/lib/studio/constants';
import type {
  DigitalCategory,
  DigitalCollection,
  DigitalLicense,
  DigitalModel,
  DigitalModelFile,
  DigitalModelVersion,
  ModelGeneratorRecord,
  StudioSettings,
} from '@/lib/types';

export function isMissingTableError(error: unknown): boolean {
  const msg =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: string }).message)
      : String(error || '');
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code)
      : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

export function slugifyStudio(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function sanitizePublicFile(file: DigitalModelFile): DigitalModelFile {
  return {
    id: file.id,
    model_id: file.model_id,
    file_name: file.file_name,
    format: file.format,
    file_size_bytes: file.file_size_bytes,
    version_label: file.version_label,
    is_primary: file.is_primary,
    is_previewable: file.is_previewable,
    created_at: file.created_at,
  };
}

export async function checkUserEntitlement(
  model: DigitalModel,
  userId?: string | null,
  userEmail?: string | null
): Promise<boolean> {
  if (model.is_free && Number(model.price || 0) === 0) {
    return true;
  }
  if (!userId) return false;
  if (userEmail && userEmail.toLowerCase().trim() === getAuthorizedAdminEmail()) {
    return true;
  }

  const db = createSupabaseAdminClient() || (await createSupabaseServerClient());
  const { data } = await db
    .from('digital_entitlements')
    .select('id, status')
    .eq('user_id', userId)
    .eq('model_id', model.id)
    .eq('status', 'active')
    .maybeSingle();

  return Boolean(data);
}

export async function getStudioCatalogServerData() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const db = createSupabaseAdminClient() || supabase;

  const [
    modelsRes,
    categoriesRes,
    collectionsRes,
    licensesRes,
    generatorsRes,
    settingsRes,
    favoritesRes,
    entitlementsRes,
  ] = await Promise.all([
    db
      .from('digital_models')
      .select('*, digital_categories(*), digital_collections(*), digital_licenses(*)')
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
    db
      .from('digital_categories')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: true }),
    db
      .from('digital_collections')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: true }),
    db.from('digital_licenses').select('*').eq('active', true),
    db
      .from('model_generators')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: true }),
    db.from('studio_settings').select('*').maybeSingle(),
    user
      ? db.from('digital_favorites').select('model_id').eq('user_id', user.id)
      : Promise.resolve({ data: [], error: null }),
    user
      ? db
          .from('digital_entitlements')
          .select('model_id, status')
          .eq('user_id', user.id)
          .eq('status', 'active')
      : Promise.resolve({ data: [], error: null }),
  ]);

  const missingSchema = isMissingTableError(modelsRes.error);

  const favoriteIds = new Set(
    ((favoritesRes.data as Array<{ model_id: string }> | null) || []).map((f) => f.model_id)
  );
  const entitledIds = new Set(
    ((entitlementsRes.data as Array<{ model_id: string }> | null) || []).map((e) => e.model_id)
  );

  const rawModels: DigitalModel[] =
    !missingSchema && modelsRes.data && modelsRes.data.length > 0
      ? (modelsRes.data as DigitalModel[])
      : FALLBACK_DIGITAL_MODELS;

  const models = rawModels.map((m) => ({
    ...m,
    price: Number(m.price || 0),
    is_free: Boolean(m.is_free) || Number(m.price || 0) === 0,
    tags: Array.isArray(m.tags) ? m.tags : [],
    gallery_images: Array.isArray(m.gallery_images) ? m.gallery_images : [],
    user_is_favorite: favoriteIds.has(m.id),
    user_has_entitlement:
      Boolean(m.is_free && Number(m.price || 0) === 0) ||
      entitledIds.has(m.id) ||
      user?.email?.toLowerCase().trim() === getAuthorizedAdminEmail(),
  }));

  const categories: DigitalCategory[] =
    !isMissingTableError(categoriesRes.error) && categoriesRes.data?.length
      ? (categoriesRes.data as DigitalCategory[])
      : FALLBACK_DIGITAL_CATEGORIES;

  const collections: DigitalCollection[] =
    !isMissingTableError(collectionsRes.error) && collectionsRes.data?.length
      ? (collectionsRes.data as DigitalCollection[])
      : FALLBACK_DIGITAL_COLLECTIONS;

  const licenses: DigitalLicense[] =
    !isMissingTableError(licensesRes.error) && licensesRes.data?.length
      ? (licensesRes.data as DigitalLicense[])
      : FALLBACK_DIGITAL_LICENSES;

  const generators: ModelGeneratorRecord[] =
    !isMissingTableError(generatorsRes.error) && generatorsRes.data?.length
      ? (generatorsRes.data as ModelGeneratorRecord[])
      : FALLBACK_GENERATORS;

  const settings: StudioSettings =
    !isMissingTableError(settingsRes.error) && settingsRes.data
      ? { ...DEFAULT_STUDIO_SETTINGS, ...(settingsRes.data as Partial<StudioSettings>) }
      : DEFAULT_STUDIO_SETTINGS;

  return {
    models,
    categories,
    collections,
    licenses,
    generators,
    settings,
    user: user ? { id: user.id, email: user.email || '' } : null,
  };
}

export async function getStudioModelBySlug(slug: string) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const db = createSupabaseAdminClient() || supabase;

  const { data: dbModel, error } = await db
    .from('digital_models')
    .select('*, digital_categories(*), digital_collections(*), digital_licenses(*)')
    .eq('slug', slug)
    .maybeSingle();

  let model: DigitalModel | null = null;
  let files: DigitalModelFile[] = [];
  let versions: DigitalModelVersion[] = [];

  if (!isMissingTableError(error) && dbModel) {
    model = dbModel as DigitalModel;
    const entitled = await checkUserEntitlement(model, user?.id, user?.email);

    const [filesRes, versionsRes, favRes] = await Promise.all([
      db
        .from('digital_model_files')
        .select('id, model_id, file_name, format, file_size_bytes, version_label, is_primary, is_previewable, created_at')
        .eq('model_id', model.id)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: false }),
      db
        .from('digital_model_versions')
        .select('*')
        .eq('model_id', model.id)
        .order('created_at', { ascending: false }),
      user
        ? db
            .from('digital_favorites')
            .select('id')
            .eq('user_id', user.id)
            .eq('model_id', model.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    files = entitled
      ? ((filesRes.data as DigitalModelFile[] | null) || []).map(sanitizePublicFile)
      : ((filesRes.data as DigitalModelFile[] | null) || []).map((f) => ({
          id: f.id,
          model_id: f.model_id,
          file_name: `${f.format.toUpperCase()} (Bloqueado)`,
          format: f.format,
          file_size_bytes: f.file_size_bytes,
          version_label: f.version_label,
          is_primary: f.is_primary,
          is_previewable: false,
        }));

    versions = (versionsRes.data as DigitalModelVersion[] | null) || [];
    model = {
      ...model,
      price: Number(model.price || 0),
      is_free: Boolean(model.is_free) || Number(model.price || 0) === 0,
      tags: Array.isArray(model.tags) ? model.tags : [],
      gallery_images: Array.isArray(model.gallery_images) ? model.gallery_images : [],
      user_has_entitlement: entitled,
      user_is_favorite: Boolean(favRes?.data),
    };
  } else {
    const fallback = FALLBACK_DIGITAL_MODELS.find((m) => m.slug === slug);
    if (fallback) {
      model = {
        ...fallback,
        user_has_entitlement: fallback.is_free,
        user_is_favorite: false,
      };
    }
  }

  return {
    model,
    files,
    versions,
    user: user ? { id: user.id, email: user.email || '' } : null,
  };
}
