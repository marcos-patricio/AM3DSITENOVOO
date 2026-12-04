import HomePageClient from '@/components/home/HomePageClient';
import PublicDataBoundary from '@/components/seo/PublicDataBoundary';
import { PUBLIC_PAGES, pageMetadata } from '@/lib/seo';
const page = PUBLIC_PAGES[0];
export const metadata = pageMetadata(page.title, page.description, page.path);
export default function HomePage() { return <PublicDataBoundary scope="home"><HomePageClient /></PublicDataBoundary>; }
