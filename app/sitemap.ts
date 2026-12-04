import type { MetadataRoute } from 'next';
import { publicDatabase } from '@/lib/public-data';
import { PUBLIC_PAGES, siteOrigin } from '@/lib/seo';
import { digitalCommerceEnabled } from '@/lib/studio/mode';
import { getStoreAvailability } from '@/lib/store-mode';
import { commercialPath } from '@/lib/store-mode-paths';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const { enabled } = await getStoreAvailability();
  const entries: MetadataRoute.Sitemap = PUBLIC_PAGES.filter(page => enabled || !commercialPath(page.path)).map(page => ({ url: `${origin}${page.path}` }));
  for (const generator of ['chaveiro-retangular', 'chaveiro-logotipo', 'chaveiro-nfc']) entries.push({ url: `${origin}/modelos-3d/personalizar/${generator}` });
  for (const table of ['products', 'digital_models'] as const) {
    if (table === 'products' && !enabled) continue;
    for (let offset = 0; ; offset += 1000) {
      let query = publicDatabase().from(table).select(table === 'products' ? 'id,created_at' : 'slug,updated_at,created_at').eq('active', true).order('id').range(offset, offset + 999);
      if (table === 'digital_models') {
        query = query.eq('archived_demo', false);
        if (!await digitalCommerceEnabled()) query = query.eq('is_free', true).eq('price',0);
      }
      const { data, error } = await query;
      if (error) throw new Error('Sitemap temporariamente indisponível.');
      for (const row of (data || []) as unknown as Array<{ id?: string; slug?: string; updated_at?: string; created_at?: string }>) {
        const date = row.updated_at || row.created_at;
        entries.push({ url: `${origin}/${table === 'products' ? 'produtos' : 'modelos-3d'}/${encodeURIComponent((table === 'products' ? row.id : row.slug)!)}`, ...(date && Number.isFinite(Date.parse(date)) ? { lastModified: new Date(date) } : {}) });
      }
      if (!data || data.length < 1000) break;
    }
  }
  return entries;
}
