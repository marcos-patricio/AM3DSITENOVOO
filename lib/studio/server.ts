import 'server-only';
import { cache } from 'react';
import { createSupabaseAdminClient, createSupabaseServerClient, getAuthorizedAdminEmail, requireAdminUser } from '@/lib/supabase-server';
import { DEFAULT_STUDIO_SETTINGS } from '@/lib/studio/constants';
import { isSupportedGenerator } from '@/lib/studio/cad/generators/registry';
import { digitalCommerceEnabled } from '@/lib/studio/mode';
import {publicModel,publicCatalogModels} from './public-model';
import type {
  DigitalCategory,
  DigitalCollection,
  DigitalLicense,
  DigitalModel,
  PublicDigitalModel,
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
  if (!await digitalCommerceEnabled()) return false;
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
    templatesRes,
  ] = await Promise.all([
    db
      .from('digital_models')
      .select('*, digital_categories(*), digital_collections(*), digital_licenses(*), digital_model_files(format)')
      .eq('active', true).eq('archived_demo', false)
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
    db.from('studio_settings').select('*').order('id').limit(1).maybeSingle(),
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
    db.from('digital_templates').select('id,model_id,current_version_id').eq('active',true).not('current_version_id','is',null),
  ]);

  if ([modelsRes, categoriesRes, collectionsRes, licensesRes, generatorsRes, settingsRes, favoritesRes, entitlementsRes, templatesRes].some(result => result.error)) {
    throw new Error('Catálogo indisponível. Verifique a migration complementar e tente novamente.');
  }

  const favoriteIds = new Set(
    ((favoritesRes.data as Array<{ model_id: string }> | null) || []).map((f) => f.model_id)
  );
  const entitledIds = new Set(
    ((entitlementsRes.data as Array<{ model_id: string }> | null) || []).map((e) => e.model_id)
  );

  const commerce = settingsRes.data?.digital_commerce_enabled === true;
  const rawModels = ((modelsRes.data || []) as DigitalModel[]).filter(model => commerce || (model.is_free && Number(model.price||0)===0));

  const models = rawModels.map((m) => ({
    ...m,
    prepared_template_id: m.is_customizable ? templatesRes.data?.find(t=>t.model_id===m.id)?.id || null : null,
    is_customizable: Boolean(m.is_customizable&&(templatesRes.data?.some(t=>t.model_id===m.id)||isSupportedGenerator(String(m.generator_slug||'')))),
    price: Number(m.price || 0),
    is_free: Boolean(m.is_free) && Number(m.price || 0) === 0,
    tags: Array.isArray(m.tags) ? m.tags : [],
    gallery_images: Array.isArray(m.gallery_images) ? m.gallery_images : [],
    user_is_favorite: favoriteIds.has(m.id),
    user_has_entitlement:
      Boolean(m.is_free && Number(m.price || 0) === 0) ||
      entitledIds.has(m.id) ||
      user?.email?.toLowerCase().trim() === getAuthorizedAdminEmail(),
  }));

  const categories = (categoriesRes.data || []) as DigitalCategory[];
  const collections = (collectionsRes.data || []) as DigitalCollection[];
  const licenses = (licensesRes.data || []) as DigitalLicense[];
  const generators = (generatorsRes.data || []) as ModelGeneratorRecord[];

  const settings: StudioSettings =
    !isMissingTableError(settingsRes.error) && settingsRes.data
      ? { ...DEFAULT_STUDIO_SETTINGS, ...(settingsRes.data as Partial<StudioSettings>) }
      : DEFAULT_STUDIO_SETTINGS;

  return {
    models:publicCatalogModels(models),
    categories,
    collections,
    licenses,
    generators,
    settings,
    user: user ? { id: user.id, email: user.email || '' } : null,
  };
}

export const getStudioModelBySlug = cache(async (slug: string, adminPreview = false) => {
  if (adminPreview && !(await requireAdminUser()).authorized) throw new Error('Não autorizado.');
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const db = createSupabaseAdminClient() || supabase;

  let query = db
    .from('digital_models')
    .select('*, digital_categories(*), digital_collections(*), digital_licenses(*), digital_model_files(format)')
    .eq('slug', slug)
    .eq('archived_demo', false);
  if (!adminPreview) query = query.eq('active', true);
  const { data: dbModel, error } = await query.maybeSingle();

  let model: DigitalModel | null = null;
  let files: DigitalModelFile[] = [];
  let versions: DigitalModelVersion[] = [];

  if (error) throw new Error('Não foi possível carregar o modelo.');
  if (dbModel && (adminPreview || (dbModel.is_free && Number(dbModel.price||0)===0) || await digitalCommerceEnabled())) {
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

    if (filesRes.error || versionsRes.error || ('error' in favRes && favRes.error)) throw new Error('Não foi possível carregar os arquivos do modelo.');
    const { data: template, error: templateError } = await db.from('digital_templates').select('id').eq('model_id', model.id).eq('active', true).order('updated_at',{ascending:false}).limit(1).maybeSingle();
    if (templateError && !isMissingTableError(templateError)) throw new Error('Não foi possível consultar o template.');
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
      prepared_template_id: model.is_customizable ? template?.id || null : null,
      price: Number(model.price || 0),
      is_free: Boolean(model.is_free) && Number(model.price || 0) === 0,
      tags: Array.isArray(model.tags) ? model.tags : [],
      gallery_images: Array.isArray(model.gallery_images) ? model.gallery_images : [],
      user_has_entitlement: entitled,
      user_is_favorite: Boolean(favRes?.data),
    };
  }

  return {
    model:model?publicModel(model):null,
    files,
    versions,
    user: user ? { id: user.id, email: user.email || '' } : null,
  };
});

export async function getRelatedStudioModels(modelId: string): Promise<PublicDigitalModel[]> {
  const db = createSupabaseAdminClient() || await createSupabaseServerClient();
  const { data } = await db.from('digital_models').select('*,digital_categories(*),digital_licenses(*)').eq('active', true).eq('archived_demo', false).neq('id', modelId).order('created_at', { ascending: false }).limit(3);
  return ((data || []) as DigitalModel[]).filter(model => model.is_free && Number(model.price||0)===0).map(publicModel);
}
