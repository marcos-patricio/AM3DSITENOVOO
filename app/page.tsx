import HomePageClient from '@/components/home/HomePageClient';
import PublicDataBoundary from '@/components/seo/PublicDataBoundary';
import { PUBLIC_PAGES, pageMetadata } from '@/lib/seo';
import { getPublicSettings } from '@/lib/public-data';
const page = PUBLIC_PAGES[0];
export async function generateMetadata() {
  const settings = await getPublicSettings();
  return settings.store_enabled ? pageMetadata(page.title, page.description, page.path) : pageMetadata('AM3D Studio — modelos 3D para criar e imprimir', 'Explore, personalize e baixe modelos 3D gratuitos na AM3DBR.', '/');
}
export default function HomePage() { return <PublicDataBoundary scope="home"><HomePageClient /></PublicDataBoundary>; }
