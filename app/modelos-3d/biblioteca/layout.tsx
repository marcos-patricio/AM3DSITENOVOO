import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Sua biblioteca de modelos', description: 'Sua biblioteca de modelos na AM3DBR.', robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
