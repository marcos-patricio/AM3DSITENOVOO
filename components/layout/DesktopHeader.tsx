'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { ShoppingCart, Search, Menu, X } from 'lucide-react';
import { useCart } from '@/hooks/use-cart';
import { motion, AnimatePresence } from 'motion/react';
import { Category, StoreSettings } from '@/lib/types';
import { BRAND_LOGO_URL } from '@/lib/constants';
import { normalizeCategoryName, resolveCategoryReference } from '@/lib/categories';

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
  const keychainsCategory = resolveCategoryReference(categories, 'chaveiros');
  const decorationsCategory = resolveCategoryReference(categories, 'decoracoes');
  const categoryHref = (category: Category | null, search: string) => category
    ? `/produtos?categoria=${encodeURIComponent(category.slug || category.id)}`
    : `/produtos?busca=${encodeURIComponent(search)}`;
  const search = normalizeCategoryName(searchParams.get('busca') ?? searchParams.get('q') ?? '');
  const keychainsActive = catalogPage && (keychainsCategory
    ? activeCategory?.id === keychainsCategory.id
    : !activeCategory && search === 'chaveiro');
  const decorationsActive = catalogPage && (decorationsCategory
    ? activeCategory?.id === decorationsCategory.id
    : !activeCategory && search === 'decora');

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
              <div className="relative h-12 w-12 md:h-14 md:w-14">
                <Image
                  src={BRAND_LOGO_URL}
                  alt="AM3D Impressões"
                  fill
                  className="object-contain"
                  sizes="(min-width: 768px) 56px, 48px"
                  referrerPolicy="no-referrer"
                />
              </div>
            </Link>

            {/* Desktop navigation */}
            <div className="hidden lg:flex items-center gap-1 ml-2 shrink-0">
              {[
                { href: '/', label: 'Início', active: pathname === '/' },
                { href: '/produtos', label: 'Produtos', active: catalogPage && !activeCategory && !keychainsActive && !decorationsActive },
                { href: categoryHref(keychainsCategory, 'chaveiro'), label: 'Chaveiros', active: keychainsActive },
                { href: categoryHref(decorationsCategory, 'decora'), label: 'Decorações', active: decorationsActive },
                { href: '/modelos-3d', label: 'Modelos 3D', active: pathname.startsWith('/modelos-3d') },
              ].map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  aria-current={item.active ? 'page' : undefined}
                  className={`inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                    item.active
                      ? 'bg-primary text-white'
                      : 'text-gray-700 hover:bg-orange-50 hover:text-primary'
                  }`}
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
                  className="w-full h-10 pl-4 pr-12 rounded-full border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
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
              {categories.slice(0, 10).map((cat) => {
                const isActive = catalogPage && activeCategory?.id === cat.id;
                return (
                  <Link
                    key={cat.id}
                    href={`/produtos?categoria=${encodeURIComponent(cat.slug || cat.id)}`}
                    className={`px-4 py-1.5 text-xs font-black uppercase tracking-wider rounded-xl transition-all whitespace-nowrap shadow-xs ${
                      isActive
                        ? 'text-white bg-primary shadow-orange-500/20 ring-1 ring-primary'
                        : 'text-gray-800 bg-gray-50 border border-gray-200/90 hover:text-primary hover:bg-orange-50 hover:border-orange-200'
                    }`}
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
