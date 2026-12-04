import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import { getPublicCategories, getPublicSettings, publicRows } from '@/lib/public-data';
import { getStudioCatalogServerData } from '@/lib/studio/server';

export default async function PublicDataBoundary({ children, scope = 'settings' }: { children: React.ReactNode; scope?: 'settings' | 'home' | 'catalog' | 'projects' }) {
  const client = new QueryClient();
  const settings = await getPublicSettings();
  const categories = settings.store_enabled && (scope === 'home' || scope === 'catalog') ? await getPublicCategories() : null;
  client.setQueryData(['store-settings'], settings);
  if (categories) client.setQueryData(['categories'], categories);
  if (scope === 'home' && !settings.store_enabled) {
    const catalog = await getStudioCatalogServerData();
    client.setQueryData(['studio-home', catalog.user?.id], { models: catalog.models, categories: catalog.categories });
  }
  if (settings.store_enabled && (scope === 'home' || scope === 'catalog')) {
    const products = await publicRows('products');
    if (products) {
      client.setQueryData(['all-products'], products);
      client.setQueryData(['products-featured'], products.filter(p => p.featured));
      client.setQueryData(['products-all'], [...products].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8));
    }
    if (scope === 'catalog') {
      const filters = await publicRows('product_filters');
      if (filters) client.setQueryData(['product-filters'], filters);
    }
  }
  if (scope === 'projects') {
    const projects = await publicRows('projects');
    if (projects) client.setQueryData(['public-projects'], projects.sort((a, b) => Number(a.order) - Number(b.order) || String(b.created_at).localeCompare(String(a.created_at))));
  }
  return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>;
}
