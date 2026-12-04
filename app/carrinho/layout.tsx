import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Seu carrinho de compras', description: 'Seu carrinho de compras na AM3DBR.', robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
