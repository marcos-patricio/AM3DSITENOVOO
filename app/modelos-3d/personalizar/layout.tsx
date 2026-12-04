import { PUBLIC_PAGES, pageMetadata } from '@/lib/seo';
const page = PUBLIC_PAGES[8];
export const metadata = pageMetadata(page.title, page.description, page.path);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
