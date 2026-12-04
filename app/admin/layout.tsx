import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Painel administrativo', description: 'Painel administrativo na AM3DBR.', robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
