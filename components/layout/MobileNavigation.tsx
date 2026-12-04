'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Boxes, Box, SlidersHorizontal, UserRound, ShoppingBag, Instagram } from 'lucide-react';
import { useCart } from '@/hooks/use-cart';
import { useStoreMode } from '@/hooks/use-store-mode';
import BrandLogo from '@/components/brand/BrandLogo';
import ProfileMenu from '@/components/auth/ProfileMenu';

export function MobileTopBar({ onCartOpen, primaryColor = '#ffad47' }: { onCartOpen: () => void; primaryColor?: string }) {
  const path = usePathname(), { enabled, settings } = useStoreMode();
  const digital = !enabled || path.startsWith('/modelos') || path === '/conta';
  const { count } = useCart(enabled && !digital);
  return <header className="sticky top-0 z-40 border-b border-white/10 bg-[#121212] text-white"><div className="mx-auto flex h-16 max-w-lg items-center justify-between px-3.5"><Link href="/" aria-label="AM3DBR — Início" className="flex items-center gap-2 rounded-lg focus-visible:ring-2 focus-visible:ring-primary"><BrandLogo size="compact" /><span className="text-sm font-semibold">{digital ? 'AM3D Studio' : 'AM3DBR'}</span></Link><div className="flex items-center gap-1"><a href={settings.instagram_url || 'https://www.instagram.com/am3dbr/'} target="_blank" rel="noopener noreferrer" aria-label="Instagram AM3DBR" className="p-3"><Instagram className="h-5 w-5" /></a>{!digital && <button type="button" onClick={onCartOpen} aria-label={`Abrir carrinho (${count} itens)`} className="flex min-h-11 items-center gap-1 rounded-lg px-3"><ShoppingBag className="h-5 w-5" style={{ color: primaryColor }}/>{count > 0 && <span className="text-xs">{count}</span>}</button>}<ProfileMenu /></div></div></header>;
}

export default function MobileNavigation({ primaryColor = '#ffad47' }: { primaryColor?: string }) {
  const path = usePathname(), { enabled } = useStoreMode();
  const digital = !enabled || path.startsWith('/modelos') || path === '/conta';
  const tabs = [{ href: '/', label: 'Início', icon: Home }, ...(!digital ? [{ href: '/produtos', label: 'Loja', icon: Boxes }] : []), { href: '/modelos-3d', label: digital ? 'Explorar' : 'Modelos', icon: Box }, { href: '/modelos-3d/personalizar', label: 'Personalizar', icon: SlidersHorizontal }, { href: '/conta', label: 'Perfil', icon: UserRound }];
  return <nav aria-label="Navegação principal mobile" className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#141414] pb-safe"><div className={`mx-auto grid max-w-lg gap-1 px-2 py-2 ${digital ? 'grid-cols-4' : 'grid-cols-5'}`}>{tabs.map(t => { const active = path === t.href || (t.href === '/modelos-3d/personalizar' && path.startsWith(`${t.href}/`)); return <Link key={t.href} href={t.href} aria-current={active ? 'page' : undefined} className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-xs text-white/70 focus-visible:ring-2 focus-visible:ring-primary" style={active ? { color: primaryColor, backgroundColor: '#ffffff0a' } : undefined}><t.icon aria-hidden="true" className="h-5 w-5" /><span>{t.label}</span></Link>; })}</div></nav>;
}
