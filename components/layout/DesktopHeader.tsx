'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { ShoppingCart, Search, Menu, X } from 'lucide-react';
import { useCart } from '@/hooks/use-cart';
import { motion, AnimatePresence } from 'motion/react';
import { Category, StoreSettings } from '@/lib/types';
import BrandLogo from '@/components/brand/BrandLogo';
import { resolveCategoryReference } from '@/lib/categories';
import { buttonVariants } from '@/components/ui/button';

interface DesktopHeaderProps {
  onCartOpen: () => void;
  categories: Category[];
  settings?: Partial<StoreSettings> | null;
}

export default function DesktopHeader({ onCartOpen, categories = [], settings }: DesktopHeaderProps) {
  const { count } = useCart();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const catalogPage = pathname === '/produtos' || pathname === '/catalogo';
  const activeCategory = resolveCategoryReference(categories, searchParams.get('categoria'));

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handler);
    return () => window.removeEventListener('scroll', handler);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/produtos?busca=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
      setSearchQuery('');
      setMobileMenuOpen(false);
    }
  };

  const bannerText =
    settings?.banner_text || 'Impressão 3D personalizada pela AM3DBR';

  return (
    <>
      {/* Top announcement bar */}
      <div className="bg-primary text-white text-center text-xs py-2 px-4 font-medium tracking-wide">
        🎉 {bannerText}
      </div>

      <nav className={`sticky top-0 z-50 bg-white transition-shadow duration-300 ${scrolled ? 'shadow-md' : 'shadow-sm'} border-b border-gray-100`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center h-16 md:h-20 gap-4">
            {/* Logo */}
            <Link href="/" className="shrink-0 flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="AM3D — Início">
              <BrandLogo size="header" />
            </Link>

            {/* Desktop navigation */}
            <div className="hidden lg:flex items-center gap-1 ml-2 shrink-0">
              {[
                { href: '/', label: 'Início', active: pathname === '/' },
                { href: '/produtos', label: 'Produtos', active: catalogPage },
                { href: '/modelos-3d', label: 'Modelos 3D', active: pathname.startsWith('/modelos-3d') },
              ].map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  aria-current={item.active ? 'page' : undefined}
                  className={buttonVariants({ variant: item.href === '/modelos-3d' ? 'primary' : item.active ? 'tertiary' : 'ghost', className: 'px-4' })}
                >
                  {item.label}
                </Link>
              ))}
            </div>

            {/* Search bar - desktop */}
            <form onSubmit={handleSearch} className="hidden md:flex min-w-0 flex-1 max-w-sm mx-auto">
              <div className="relative w-full">
                <input
                  placeholder="Buscar produtos 3D..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Pesquisar produtos"
                  className="w-full h-11 pl-4 pr-12 rounded-lg border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors duration-150"
                />
                <button
                  type="submit"
                  aria-label="Buscar produtos"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-primary transition-colors"
                >
                  <Search className="h-4 w-4" />
                </button>
              </div>
            </form>

            {/* Actions */}
            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                aria-label="Abrir busca"
                className="md:hidden p-2 rounded-full text-gray-500 hover:text-primary hover:bg-orange-50 transition-all"
                onClick={() => setSearchOpen(!searchOpen)}
              >
                <Search className="h-5 w-5" />
              </button>

              <button
                type="button"
                aria-label={`Abrir carrinho (${count} itens)`}
                className="relative p-2 rounded-full text-gray-500 hover:text-primary hover:bg-orange-50 transition-all"
                onClick={onCartOpen}
              >
                <ShoppingCart className="h-5 w-5" />
                {count > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-primary text-white text-[10px] font-bold rounded-full h-4.5 w-4.5 flex items-center justify-center leading-none shadow-sm">
                    {count > 9 ? '9+' : count}
                  </span>
                )}
              </button>

              <button
                type="button"
                aria-label="Menu"
                aria-expanded={mobileMenuOpen}
                aria-controls="header-navigation-menu"
                className="lg:hidden p-2 rounded-full text-gray-500 hover:text-primary hover:bg-orange-50 transition-all"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              >
                {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Category nav - desktop */}
        <div className="hidden md:block border-t border-gray-100 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex items-center gap-1.5 h-12 overflow-x-auto no-scrollbar py-1">
              <Link href="/produtos" aria-current={catalogPage && !activeCategory ? 'page' : undefined} className={buttonVariants({ variant: catalogPage && !activeCategory ? 'tertiary' : 'ghost', className: 'h-10 shrink-0 px-4' })}>Todos os produtos</Link>
              {categories.map((cat) => {
                const isActive = catalogPage && activeCategory?.id === cat.id;
                return (
                  <Link
                    key={cat.id}
                    href={`/produtos?categoria=${encodeURIComponent(cat.slug || cat.id)}`}
                    aria-current={isActive ? 'page' : undefined}
                    className={buttonVariants({ variant: isActive ? 'tertiary' : 'ghost', className: 'h-10 shrink-0 px-4' })}
                  >
                    {cat.name}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Fallback tablet/narrow drawer */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="md:hidden border-t border-gray-100 overflow-hidden"
            >
              <form onSubmit={handleSearch} className="px-4 py-3">
                <div className="relative">
                  <input
                    autoFocus
                    placeholder="Buscar produtos..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-10 pl-4 pr-12 rounded-full border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button type="submit" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                    <Search className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              id="header-navigation-menu"
              className="lg:hidden border-t border-gray-100 overflow-hidden bg-white"
            >
              <div className="px-4 py-4 space-y-1.5">
                <Link href="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 py-3 px-4 rounded-xl text-gray-900 hover:text-primary hover:bg-orange-50 font-extrabold text-base transition-all border border-gray-100">Início</Link>
                <Link href="/produtos" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 py-3 px-4 rounded-xl text-gray-900 hover:text-primary hover:bg-orange-50 font-extrabold text-base transition-all border border-gray-100">Produtos</Link>
                <Link href="/modelos-3d" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 py-3 px-4 rounded-xl text-primary bg-orange-50/70 hover:bg-orange-50 font-extrabold text-base transition-all border border-orange-200">Modelos 3D</Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
    </>
  );
}
