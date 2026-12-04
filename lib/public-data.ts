import 'server-only';
import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_SITE_SETTINGS, STORE_SETTINGS_PUBLIC_COLUMNS } from '@/lib/constants';
import type { StoreSettings } from '@/lib/types';

// Anonymous client: public rendering never inherits an administrator's privileges.
export function publicDatabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kyzpcxawbnmztichlwrl.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_1dvXRJuFbOiSai6LlFoiqg_6b1UGww6',
    { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (url, options) => fetch(url, { ...options, cache: 'no-store', signal: AbortSignal.timeout(8000) }) } },
  );
}

export const getPublicSettings = cache(async (): Promise<StoreSettings> => {
  const { data, error } = await publicDatabase().from('store_settings').select(STORE_SETTINGS_PUBLIC_COLUMNS).order('id').limit(1).maybeSingle();
  const row = data as unknown as Partial<StoreSettings> | null;
  if (error || !row || typeof row.store_enabled !== 'boolean') return { ...DEFAULT_SITE_SETTINGS, store_enabled: false };
  return { ...DEFAULT_SITE_SETTINGS, ...row } as StoreSettings;
});

export const getPublicCategories = cache(async () => {
  const { data, error } = await publicDatabase().from('categories').select('*').eq('active', true).order('order');
  return error ? null : data;
});

export async function publicRows(table: 'products' | 'projects' | 'product_filters') {
  const all: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await publicDatabase().from(table).select('*').eq('active', true).order('id').range(offset, offset + 999);
    if (error) return null;
    all.push(...(data || []));
    if (!data || data.length < 1000) return all;
  }
}
