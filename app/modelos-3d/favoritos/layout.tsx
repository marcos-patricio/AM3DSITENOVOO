import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Seus modelos favoritos', description: 'Seus modelos favoritos na AM3DBR.', robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
