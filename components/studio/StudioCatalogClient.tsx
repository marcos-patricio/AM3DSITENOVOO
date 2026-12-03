'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Filter,
  FolderKanban,
  Layers,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import StoreLayout from '@/components/store/StoreLayout';
import { useViewport } from '@/hooks/use-viewport';
import DigitalModelCard from './DigitalModelCard';
import StudioAccountBar from './StudioAccountBar';
import type {
  DigitalCategory,
  DigitalCollection,
  DigitalLicense,
  DigitalModel,
  ModelGeneratorRecord,
  StudioSettings,
} from '@/lib/types';

interface StudioCatalogClientProps {
  initialModels: DigitalModel[];
  categories: DigitalCategory[];
  collections: DigitalCollection[];
  licenses: DigitalLicense[];
  generators: ModelGeneratorRecord[];
  settings: StudioSettings;
  user: { id: string; email: string } | null;
}

export default function StudioCatalogClient({
  initialModels,
  categories,
  collections,
  generators,
  settings,
  user,
}: StudioCatalogClientProps) {
  const { isMobile } = useViewport();
  const dark = isMobile;

  const [models, setModels] = useState<DigitalModel[]>(initialModels);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedCollection, setSelectedCollection] = useState('');
  const [pricingFilter, setPricingFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [onlyCustomizable, setOnlyCustomizable] = useState(false);
  const [licenseFilter, setLicenseFilter] = useState<'all' | 'personal' | 'commercial'>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'popular' | 'newest'>('featured');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const filteredModels = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let list = models.filter((m) => {
      if (selectedCategory && m.digital_categories?.slug !== selectedCategory) return false;
      if (selectedCollection && m.digital_collections?.slug !== selectedCollection) return false;
      if (pricingFilter === 'free' && !m.is_free) return false;
      if (pricingFilter === 'paid' && m.is_free) return false;
      if (onlyCustomizable && !m.is_customizable) return false;
      if (licenseFilter !== 'all' && m.digital_licenses?.license_type !== licenseFilter) return false;
      if (q) {
        const hay = `${m.title} ${m.subtitle || ''} ${m.description} ${m.tags.join(' ')} ${
          m.recommended_material || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'popular') {
      list = [...list].sort((a, b) => b.downloads_count - a.downloads_count);
    } else if (sortBy === 'newest') {
      list = [...list].sort((a, b) => Number(b.is_new) - Number(a.is_new));
    }
    return list;
  }, [
    models,
    searchQuery,
    selectedCategory,
    selectedCollection,
    pricingFilter,
    onlyCustomizable,
    licenseFilter,
    sortBy,
  ]);

  const handleToggleFavorite = async (modelId: string) => {
    if (!user) {
      toast.error('Entre com sua conta Google para favoritar modelos.');
      return;
    }
    try {
      const res = await fetch('/api/studio/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Erro ao atualizar favorito.');
        return;
      }
      setModels((prev) =>
        prev.map((m) => (m.id === modelId ? { ...m, user_is_favorite: json.favorited } : m))
      );
      toast.success(json.favorited ? 'Salvo nos Favoritos!' : 'Removido dos Favoritos.');
    } catch {
      toast.error('Erro de conexão.');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setSelectedCollection('');
    setPricingFilter('all');
    setOnlyCustomizable(false);
    setLicenseFilter('all');
  };

  if (dark) {
    return (
      <StoreLayout>
        <div className="space-y-3.5 pb-6">
          {/* Compact Mobile Studio Header */}
          <div className="rounded-2xl border border-white/10 bg-[#1a1a1f] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#ffad47]">
                  <Sparkles className="h-3 w-3" /> {settings.studio_name}
                </span>
                <h1 className="text-base font-bold text-white leading-tight mt-0.5">
                  Modelos 3D & Arquivos Digitais
                </h1>
              </div>
              <Link
                href="/modelos-3d/personalizar"
                className="shrink-0 rounded-xl bg-[#ffad47] px-3 py-2 text-[11px] font-bold text-[#0b0b0b]"
              >
                Criar Peça
              </Link>
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar STL, NFC, chaveiro..."
                  className="w-full rounded-xl border border-white/10 bg-[#121215] py-2 pl-8 pr-3 text-xs text-white placeholder:text-white/35 focus:border-[#ffad47] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                className="flex h-9 items-center gap-1 rounded-xl border border-white/10 bg-[#121215] px-3 text-xs font-medium text-white"
              >
                <Filter className="h-3.5 w-3.5 text-[#ffad47]" />
                <span>Filtros</span>
              </button>
            </div>
          </div>

          {/* Account shortcuts */}
          <StudioAccountBar user={user} dark redirectPath="/modelos-3d" />

          {/* Horizontal Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                selectedCategory === ''
                  ? 'bg-[#ffad47] text-[#111114]'
                  : 'border border-white/10 bg-[#1c1c21] text-white/75'
              }`}
            >
              Todos ({models.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug === selectedCategory ? '' : cat.slug)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                  selectedCategory === cat.slug
                    ? 'bg-[#ffad47] text-[#111114]'
                    : 'border border-white/10 bg-[#1c1c21] text-white/75'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Parametric Generators Strip */}
          {generators.length > 0 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {generators.map((g) => (
                <Link
                  key={g.id}
                  href={`/modelos-3d/personalizar/${g.slug}`}
                  className="flex min-w-[205px] shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-[#1c1c21] p-2.5 hover:border-[#ffad47]/50"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ffad47]/15 text-[#ffad47]">
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[11.5px] font-bold text-white">{g.name}</p>
                    <span className="text-[10px] text-[#ffad47]">Customizar agora</span>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* 2-Column Mobile Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            {filteredModels.map((model) => (
              <DigitalModelCard
                key={model.id}
                model={model}
                dark
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>

          {filteredModels.length === 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#1a1a1f] p-6 text-center">
              <p className="text-xs text-white/70">Nenhum modelo encontrado para esses filtros.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 text-xs font-bold text-[#ffad47]"
              >
                Limpar filtros
              </button>
            </div>
          )}

          {/* Bottom Filter Sheet Drawer */}
          {mobileFilterOpen && (
            <div className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-xs">
              <div className="w-full rounded-t-3xl border-t border-white/15 bg-[#18181d] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Filtrar Modelos 3D</h3>
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(false)}
                    className="rounded-lg p-1 text-white/60"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] uppercase tracking-wider text-white/50">
                    Disponibilidade
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'all', label: 'Todos' },
                      { id: 'free', label: 'Gratuitos' },
                      { id: 'paid', label: 'Premium' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPricingFilter(opt.id as 'all' | 'free' | 'paid')}
                        className={`rounded-xl py-2 text-xs font-semibold ${
                          pricingFilter === opt.id
                            ? 'bg-[#ffad47] text-[#111114]'
                            : 'border border-white/10 bg-[#121215] text-white/75'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] uppercase tracking-wider text-white/50">
                    Coleções
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {collections.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setSelectedCollection(selectedCollection === c.slug ? '' : c.slug)
                        }
                        className={`rounded-xl px-3 py-1.5 text-xs font-medium ${
                          selectedCollection === c.slug
                            ? 'bg-[#ffad47] text-[#111114]'
                            : 'border border-white/10 bg-[#121215] text-white/75'
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#121215] px-3.5 py-2.5 text-xs text-white">
                  <span>Apenas Personalizáveis (CAD)</span>
                  <input
                    type="checkbox"
                    checked={onlyCustomizable}
                    onChange={(e) => setOnlyCustomizable(e.target.checked)}
                    className="accent-orange-500"
                  />
                </label>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      resetFilters();
                      setMobileFilterOpen(false);
                    }}
                    className="flex-1 rounded-xl border border-white/10 py-2.5 text-xs font-semibold text-white/75"
                  >
                    Limpar
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(false)}
                    className="flex-1 rounded-xl bg-[#ffad47] py-2.5 text-xs font-bold text-[#111114]"
                  >
                    Ver {filteredModels.length} modelos
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </StoreLayout>
    );
  }

  // DESKTOP VERSION (>= 768px) — Storefront light palette (#ffffff / #f97316)
  return (
    <StoreLayout>
      <div className="min-h-screen bg-gray-50/50 pb-16">
        {/* Compact Professional Studio Header */}
        <section className="border-b border-gray-200/80 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-primary border border-orange-200/70">
                  <Sparkles className="h-3.5 w-3.5" /> {settings.studio_name}
                </span>
                <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
                  {settings.hero_title}
                </h1>
                <p className="mt-1.5 text-sm text-gray-600">{settings.hero_subtitle}</p>
              </div>

              <div className="flex flex-col items-start gap-2.5 lg:items-end">
                <StudioAccountBar user={user} redirectPath="/modelos-3d" />
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar modelos STL, 3MF, tags, material..."
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm text-gray-900 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>
            </div>

            {/* Parametric Generators Quick Access */}
            {generators.length > 0 && (
              <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
                {generators.map((gen) => (
                  <Link
                    key={gen.id}
                    href={`/modelos-3d/personalizar/${gen.slug}`}
                    className="group flex items-center gap-3 rounded-2xl border border-gray-200/90 bg-gray-50/80 p-3.5 transition-all hover:border-primary/40 hover:bg-orange-50/40"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <SlidersHorizontal className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-gray-900 group-hover:text-primary">
                        {gen.name}
                      </p>
                      <p className="truncate text-xs text-gray-500">{gen.description}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Main Sidebar + Grid */}
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="grid grid-cols-1 gap-7 md:grid-cols-12">
            {/* Desktop Left Filter Sidebar */}
            <aside className="space-y-5 md:col-span-3">
              <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-2xs space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-800">
                    <Filter className="h-3.5 w-3.5 text-primary" /> Filtros
                  </h2>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Limpar
                  </button>
                </div>

                {/* Availability */}
                <div>
                  <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    Modelo
                  </span>
                  <div className="space-y-1">
                    {[
                      { id: 'all', label: 'Todos os arquivos' },
                      { id: 'free', label: 'Gratuitos' },
                      { id: 'paid', label: 'Premium' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPricingFilter(item.id as 'all' | 'free' | 'paid')}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                          pricingFilter === item.id
                            ? 'bg-primary text-white'
                            : 'text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Categories */}
                <div>
                  <span className="mb-2 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    <Layers className="h-3 w-3" /> Categorias
                  </span>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('')}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs font-semibold ${
                        selectedCategory === ''
                          ? 'bg-orange-50 text-primary'
                          : 'text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <span>Todas</span>
                      <span className="text-[11px] opacity-60">{models.length}</span>
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setSelectedCategory(selectedCategory === cat.slug ? '' : cat.slug)
                        }
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs font-semibold ${
                          selectedCategory === cat.slug
                            ? 'bg-orange-50 text-primary'
                            : 'text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        <span>{cat.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Collections */}
                <div>
                  <span className="mb-2 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    <FolderKanban className="h-3 w-3" /> Coleções
                  </span>
                  <div className="space-y-1">
                    {collections.map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() =>
                          setSelectedCollection(selectedCollection === col.slug ? '' : col.slug)
                        }
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-xs font-semibold ${
                          selectedCollection === col.slug
                            ? 'bg-orange-50 text-primary'
                            : 'text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        <span>{col.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* License + Customizable */}
                <div className="space-y-2 border-t border-gray-100 pt-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyCustomizable}
                      onChange={(e) => setOnlyCustomizable(e.target.checked)}
                      className="accent-orange-500"
                    />
                    <span>Apenas Personalizáveis (CAD)</span>
                  </label>

                  <div>
                    <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      Licença
                    </span>
                    <select
                      value={licenseFilter}
                      onChange={(e) =>
                        setLicenseFilter(e.target.value as 'all' | 'personal' | 'commercial')
                      }
                      className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs text-gray-800"
                    >
                      <option value="all">Todas as licenças</option>
                      <option value="personal">Uso Pessoal</option>
                      <option value="commercial">Licença Comercial Maker</option>
                    </select>
                  </div>
                </div>
              </div>
            </aside>

            {/* Right Results Grid */}
            <div className="md:col-span-9 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-gray-500">
                  Mostrando <strong className="text-gray-900">{filteredModels.length}</strong> modelos digitais
                </p>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'featured' | 'popular' | 'newest')}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700"
                >
                  <option value="featured">Ordenar: Destaques</option>
                  <option value="popular">Mais Baixados</option>
                  <option value="newest">Novidades</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredModels.map((model) => (
                  <DigitalModelCard
                    key={model.id}
                    model={model}
                    onToggleFavorite={handleToggleFavorite}
                  />
                ))}
              </div>

              {filteredModels.length === 0 && (
                <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center">
                  <p className="text-sm font-medium text-gray-600">
                    Nenhum modelo encontrado com os filtros selecionados.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-3 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white"
                  >
                    Restaurar catálogo completo
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </StoreLayout>
  );
}
