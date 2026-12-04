import { PUBLIC_PAGES, pageMetadata, breadcrumbSchema } from '@/lib/seo';
import JsonLd from '@/components/seo/JsonLd';

const page = PUBLIC_PAGES[5];
export const metadata = pageMetadata(page.title, page.description, page.path);
export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<JsonLd data={breadcrumbSchema([{ name: 'Início', path: '/' }, { name: page.title, path: page.path }])} /></>;
}
