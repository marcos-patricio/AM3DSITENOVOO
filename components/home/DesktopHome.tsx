'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Truck, Shield, Gift, Leaf, Target, Palette, ShieldCheck, MessageCircle } from 'lucide-react';
import { motion } from 'motion/react';
import ProductCard from '@/components/store/ProductCard';
import ProductModal from '@/components/store/ProductModal';
import { Product, Category, StoreSettings } from '@/lib/types';
import { BRAND_LOGO_URL, DEFAULT_SITE_SETTINGS } from '@/lib/constants';
import { buildWhatsAppLink } from '@/lib/whatsapp';
import {buttonVariants} from '@/components/ui/button';
import BrandLogo, { isBrandLogoSource } from '@/components/brand/BrandLogo';

const perks = [
  { icon: Truck, title: 'Entrega e retirada', desc: 'Confira as opções do seu pedido', color: 'text-primary', bg: 'bg-orange-50' },
  { icon: Shield, title: 'Pedido organizado', desc: 'Produtos, opções e valores reunidos', color: 'text-primary', bg: 'bg-orange-50' },
  { icon: Leaf, title: 'Materiais e acabamento', desc: 'Orientações na descrição de cada peça', color: 'text-primary', bg: 'bg-orange-50' },
  { icon: Gift, title: 'Modelos 3D', desc: 'Arquivos e personalização no Studio', color: 'text-primary', bg: 'bg-orange-50' },
];

interface DesktopHomeProps {
  featuredProducts: Product[];
  allProducts: Product[];
  categories: Category[];
  settings?: StoreSettings | null;
}

export default function DesktopHome({
  featuredProducts,
  allProducts,
  categories,
  settings,
}: DesktopHomeProps) {
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const config = settings || DEFAULT_SITE_SETTINGS;
  const storeEnabled = config.store_enabled === true;
  const visiblePerks = storeEnabled ? perks : [
    perks[3],
    { icon: Palette, title: 'Personalizar', desc: 'Geradores e editor para suas ideias', color: 'text-primary', bg: 'bg-orange-50' },
    { icon: MessageCircle, title: 'Contato direto', desc: 'Converse com a AM3DBR pelo WhatsApp', color: 'text-primary', bg: 'bg-orange-50' },
    { icon: ShieldCheck, title: 'Sua conta', desc: 'Biblioteca e projetos no seu perfil', color: 'text-primary', bg: 'bg-orange-50' },
  ];
  const displayFeatured = featuredProducts.length > 0 ? featuredProducts : allProducts.slice(0, 4);
  const heroImage = config.desktop_hero_image_url?.trim() || BRAND_LOGO_URL;
  const brandHero = isBrandLogoSource(heroImage);
  const whatsappUrl = buildWhatsAppLink(
    config.whatsapp,
    storeEnabled ? 'Olá! Gostaria de pedir uma peça personalizada na AM3D Impressões.' : 'Olá! Gostaria de conversar sobre uma ideia de impressão 3D.'
  );

  return (
    <div className="bg-white">
      {/* Hero Banner - Faithful Desktop Design */}
      <section className="relative overflow-hidden bg-gray-50/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 md:py-24 relative">
          <div className="flex flex-col md:flex-row items-center gap-8 md:gap-12">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5 }}
              className="flex-1 space-y-4 md:space-y-6 text-center md:text-left"
            >
              <span className="inline-block bg-primary/10 text-primary text-xs md:text-sm font-semibold px-4 py-2 rounded-full">
                🖨️ {config.desktop_badge_text || 'Impressão 3D Premium'}
              </span>
              <h2 className="text-3xl sm:text-4xl md:text-6xl font-heading font-extrabold text-gray-900 leading-[1.1]">
                {config.desktop_hero_headline || 'Transforme suas'}
                <span className="block text-primary">{config.desktop_hero_highlight || 'ideias em 3D'}</span>
              </h2>
              <p className="text-gray-500 text-base md:text-lg max-w-md mx-auto md:mx-0 leading-relaxed">
                {config.desktop_hero_subheadline ||
                  'Peças personalizadas, chaveiros, decorações e articulados feitos com impressão 3D de alta precisão.'}
              </p>
              <div className="flex flex-wrap justify-center md:justify-start gap-3">
                <Link
                  href={storeEnabled ? '/produtos' : '/modelos-3d'}
                  className={buttonVariants({size:'lg'})}
                >
                  {storeEnabled ? 'Ver Produtos' : 'Modelos 3D'} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/orcamento"
                  className={buttonVariants({variant:'outline',size:'lg'})}
                >
                  Solicitar Orçamento
                </Link>
                {!storeEnabled && <Link href="/modelos-3d/personalizar" className={buttonVariants({variant:'outline',size:'lg'})}>Personalizar</Link>}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="flex-1 flex justify-center"
            >
              {brandHero ? (
                <BrandLogo size="hero" shadow priority />
              ) : (
                <div className="relative w-64 h-64 md:w-80 md:h-80 rounded-3xl shadow-2xl shadow-primary/20 overflow-hidden">
                  <Image
                    src={heroImage}
                    alt="AM3D Impressões"
                    fill
                    className="object-contain"
                    sizes="(min-width: 768px) 320px, 256px"
                    referrerPolicy="no-referrer"
                    priority
                  />
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </section>

      {/* Perks Bar */}
      <section className="border-y border-gray-100 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
            {visiblePerks.map((perk, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 * i }}
                className="flex items-center gap-4"
              >
                <div className={`w-12 h-12 rounded-2xl ${perk.bg} flex items-center justify-center shrink-0 shadow-sm`}>
                  <perk.icon className={`h-6 w-6 ${perk.color}`} />
                </div>
                <div>
                  <p className="font-heading font-bold text-gray-800 text-sm md:text-base">{perk.title}</p>
                  <p className="text-gray-400 text-xs md:text-sm leading-tight">{perk.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Categories */}
      {storeEnabled && categories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl md:text-3xl font-heading font-bold text-gray-900">Categorias</h2>
              <p className="text-gray-400 text-sm mt-1">Navegue por categoria</p>
            </div>
            <Link href="/categorias" className="text-primary text-sm font-semibold hover:underline flex items-center gap-1 group">
              Ver todas <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 md:gap-4">
            {categories.map((cat, i) => (
              <motion.div
                key={cat.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <Link
                  href={`/produtos?categoria=${cat.slug || cat.id}`}
                  className="block bg-white border border-gray-100 rounded-2xl p-5 text-center hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all group"
                >
                  <div className="w-12 h-12 rounded-xl bg-orange-50 flex items-center justify-center mx-auto mb-3 group-hover:bg-primary/10 transition-colors">
                    <span className="text-2xl">
                      {cat.icon ||
                        (cat.name.includes('Chav')
                          ? '🔑'
                          : cat.name.includes('Decor')
                            ? '🏠'
                            : cat.name.includes('Artic')
                              ? '🦎'
                              : cat.name.includes('Minia')
                                ? '🏰'
                                : '📦')}
                    </span>
                  </div>
                  <p className="font-heading font-semibold text-gray-800 text-sm group-hover:text-primary transition-colors">
                    {cat.name}
                  </p>
                  {cat.description && <p className="text-gray-400 text-xs mt-1 line-clamp-1">{cat.description}</p>}
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* Featured Products */}
      {storeEnabled && <section className="bg-gray-50/60 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl md:text-3xl font-heading font-bold text-gray-900">
                {featuredProducts.length > 0 ? '⭐ Em Destaque' : 'Nossos Produtos'}
              </h2>
              <p className="text-gray-400 text-sm mt-1">Conheça as peças disponíveis no catálogo</p>
            </div>
            <Link href="/produtos" className="text-primary text-sm font-semibold hover:underline flex items-center gap-1 group">
              Ver todos <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4 md:gap-5">
            {displayFeatured.slice(0, 8).map((product, i) => (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
              >
                <ProductCard product={product} onClick={setSelectedProduct} />
              </motion.div>
            ))}
          </div>

          {displayFeatured.length === 0 && (
            <div className="text-center py-20 text-gray-400">
              <p className="text-lg font-medium">Nenhum produto disponível</p>
              <p className="text-sm mt-1">Produtos em breve!</p>
            </div>
          )}
        </div>
      </section>}

      {/* All products section */}
      {storeEnabled && allProducts.length > 4 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl md:text-3xl font-heading font-bold text-gray-900">Todos os Produtos</h2>
              <p className="text-gray-400 text-sm mt-1">{allProducts.length} produtos disponíveis</p>
            </div>
            <Link href="/produtos" className="text-primary text-sm font-semibold hover:underline flex items-center gap-1 group">
              Ver catálogo completo <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4 md:gap-5">
            {allProducts.map((product, i) => (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <ProductCard product={product} onClick={setSelectedProduct} />
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* PLA & 3D Printing Benefits */}
      {storeEnabled && <section className="py-16 bg-white border-t border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-3xl font-heading font-bold text-gray-900 mb-4">
              Por que escolher nossos produtos em 3D?
            </h2>
            <p className="text-gray-500 max-w-2xl mx-auto text-sm md:text-base">
              Explore produtos físicos, arquivos digitais e opções de personalização para o seu projeto.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="border border-gray-200 bg-white p-6 rounded-xl text-center">
              <div className="w-14 h-14 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Leaf className="h-7 w-7" />
              </div>
              <h3 className="font-heading font-bold text-gray-900 mb-2">Materiais de impressão</h3>
              <p className="text-sm text-gray-500">
                Confira o material, as cores e as orientações de uso disponíveis na descrição de cada peça.
              </p>
            </div>

            <div className="border border-gray-200 bg-white p-6 rounded-xl text-center">
              <div className="w-14 h-14 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Target className="h-7 w-7" />
              </div>
              <h3 className="font-heading font-bold text-gray-900 mb-2">Alta Precisão</h3>
              <p className="text-sm text-gray-500">
                Consulte dimensões, detalhes e acabamento para escolher uma peça adequada ao seu projeto.
              </p>
            </div>

            <div className="border border-gray-200 bg-white p-6 rounded-xl text-center">
              <div className="w-14 h-14 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Palette className="h-7 w-7" />
              </div>
              <h3 className="font-heading font-bold text-gray-900 mb-2">Personalização disponível</h3>
              <p className="text-sm text-gray-500">
                Escolha as opções de cada produto ou personalize os modelos preparados no AM3D Studio.
              </p>
            </div>

            <div className="border border-gray-200 bg-white p-6 rounded-xl text-center">
              <div className="w-14 h-14 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <h3 className="font-heading font-bold text-gray-900 mb-2">Instruções de uso</h3>
              <p className="text-sm text-gray-500">
                Consulte as recomendações do modelo e confirme material, encaixes e configurações antes de imprimir.
              </p>
            </div>
          </div>
        </div>
      </section>}

      {/* CTA Banner */}
      <section className="bg-primary py-14">
        <div className="max-w-2xl mx-auto text-center px-4">
          <h2 className="text-2xl md:text-4xl font-heading font-bold text-white mb-4">
            {storeEnabled ? 'Peça algo personalizado! 🎨' : 'Vamos criar em 3D?'}
          </h2>
          <p className="text-white/90 mb-7 text-base">
            Tem uma ideia especial? Envie seu orçamento online ou fale direto conosco no WhatsApp.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/orcamento"
              className="inline-flex items-center gap-2 bg-white text-primary font-heading font-bold px-8 py-4 rounded-2xl text-base hover:bg-orange-50 transition-all shadow-lg"
            >
              📐 Orçamento Online
            </Link>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-gray-900 text-white font-heading font-bold px-8 py-4 rounded-2xl text-base hover:bg-gray-800 transition-all shadow-lg"
            >
              💬 Falar no WhatsApp
            </a>
          </div>
        </div>
      </section>

      {storeEnabled && <ProductModal product={selectedProduct} open={!!selectedProduct} onClose={() => setSelectedProduct(null)} />}
    </div>
  );
}
