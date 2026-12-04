import { PUBLIC_PAGES, pageMetadata, breadcrumbSchema } from '@/lib/seo';
import JsonLd from '@/components/seo/JsonLd';
import PublicDataBoundary from '@/components/seo/PublicDataBoundary';
const page = PUBLIC_PAGES[3];
export const metadata = pageMetadata(page.title, page.description, page.path);
export default function Layout({ children }: { children: React.ReactNode }) {
  return <><PublicDataBoundary scope="projects">{children}</PublicDataBoundary><JsonLd data={breadcrumbSchema([{ name: 'Início', path: '/' }, { name: page.title, path: page.path }])} /></>;
}
