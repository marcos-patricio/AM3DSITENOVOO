'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search, ShoppingCart, Instagram, MessageCircle } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import ProfileMenu from '@/components/auth/ProfileMenu';
import { useStoreMode } from '@/hooks/use-store-mode';
import { useCart } from '@/hooks/use-cart';
import type { Category, StoreSettings } from '@/lib/types';
import { buildWhatsAppLink } from '@/lib/whatsapp';

export default function DesktopHeader({ onCartOpen, categories = [], settings }: { onCartOpen: () => void; categories: Category[]; settings?: Partial<StoreSettings> | null }) {
  const path = usePathname(); const { enabled } = useStoreMode();
  const digital = !enabled || path.startsWith('/modelos') || path === '/conta';
  const { count } = useCart(enabled && !digital);
  const discovery = path === '/modelos-3d';
  const whatsappUrl = buildWhatsAppLink(settings?.whatsapp);
  const links = [{ href: '/', label: 'Início' }, ...(enabled ? [{ href: '/produtos', label: 'Loja' }] : []), { href: '/modelos-3d', label: 'Modelos 3D' }, { href: '/modelos-3d/personalizar', label: 'Personalizar' }, ...(!enabled ? [{ href: '/contato', label: 'Contato' }] : [])];
  return <header className="sticky top-0 z-50 border-b border-gray-200 bg-white text-gray-900">
    {!digital && settings?.banner_text && <p className="bg-gray-50 px-4 py-2 text-center text-sm text-gray-600">{settings.banner_text}</p>}
    <div className="mx-auto flex h-20 max-w-7xl items-center gap-4 px-4 sm:px-6">
      <Link href="/" aria-label="AM3DBR — Início" className="shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-primary"><BrandLogo size="header" /></Link>
      <nav aria-label="Navegação principal" className="hidden items-center gap-1 lg:flex">{links.map(l => <Link key={l.href} href={l.href} aria-current={path === l.href ? 'page' : undefined} className={`rounded-lg px-3 py-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-primary ${path === l.href ? 'bg-orange-50 text-orange-700' : 'text-gray-600 hover:bg-gray-100'}`}>{l.label}</Link>)}</nav>
      {!discovery && <form action={digital ? '/modelos-3d' : '/produtos'} className="ml-auto flex min-w-0 flex-1 items-center rounded-lg border border-gray-200 bg-gray-50 lg:max-w-xs"><input name={digital ? 'q' : 'busca'} aria-label={digital ? 'Pesquisar modelos 3D' : 'Pesquisar produtos'} placeholder={digital ? 'Pesquisar modelos 3D' : 'Pesquisar produtos'} className="h-11 min-w-0 w-full rounded-lg bg-transparent pl-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"/><button type="submit" aria-label="Pesquisar" className="p-3"><Search className="h-4 w-4" /></button></form>}
      <div className="ml-auto flex shrink-0 items-center gap-2"><a href={settings?.instagram_url || 'https://www.instagram.com/am3dbr/'} target="_blank" rel="noopener noreferrer" aria-label="Instagram AM3DBR" className="rounded-lg p-3 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-primary"><Instagram className="h-5 w-5" /></a>
        {!enabled && whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label="Falar no WhatsApp" className="rounded-lg p-3 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-primary"><MessageCircle className="h-5 w-5" /></a>}
        {!digital && enabled && <button type="button" onClick={onCartOpen} aria-label={`Abrir carrinho (${count} itens)`} className="relative rounded-lg p-3 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-primary"><ShoppingCart className="h-5 w-5" />{count > 0 && <span className="absolute -right-1 top-0 rounded-full bg-primary px-1.5 text-xs font-semibold text-white">{count}</span>}</button>}<ProfileMenu /></div>
    </div>
    <nav aria-label="Navegação compacta" className="flex gap-1 overflow-x-auto border-t border-gray-100 px-4 py-1 lg:hidden">{links.map(l => <Link key={l.href} href={l.href} className="shrink-0 rounded-lg px-3 py-2 text-sm hover:bg-gray-100">{l.label}</Link>)}</nav>
    {!digital && categories.length > 0 && <nav aria-label="Categorias de produtos" className="border-t border-gray-100"><div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6">{categories.map(c => <Link key={c.id} href={`/produtos?categoria=${encodeURIComponent(c.slug || c.id)}`} className="shrink-0 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">{c.name}</Link>)}</div></nav>}
  </header>;
}
