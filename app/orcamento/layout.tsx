import { PUBLIC_PAGES, pageMetadata, breadcrumbSchema, siteOrigin } from '@/lib/seo';
import JsonLd from '@/components/seo/JsonLd';

const page = PUBLIC_PAGES[4];
export const metadata = pageMetadata(page.title, page.description, page.path);
export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<JsonLd data={{ '@context': 'https://schema.org', '@type': 'Service', name: 'Impressão 3D personalizada', serviceType: 'Impressão 3D sob encomenda', description: page.description, url: `${siteOrigin()}${page.path}`, provider: { '@id': `${siteOrigin()}/#organization` }, areaServed: { '@type': 'Country', name: 'Brasil' } }} /><JsonLd data={breadcrumbSchema([{ name: 'Início', path: '/' }, { name: page.title, path: page.path }])} /></>;
}
