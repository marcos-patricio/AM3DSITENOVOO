'use client';

export const dynamic = 'force-dynamic';

import React, { Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import StoreLayout from '@/components/store/StoreLayout';
import DesktopHome from '@/components/home/DesktopHome';
import MobileHome from '@/components/home/MobileHome';
import { useViewport } from '@/hooks/use-viewport';
import { Product, Category } from '@/lib/types';
import { useStoreMode } from '@/hooks/use-store-mode';

function HomeContent() {
  const { isMobile, ready } = useViewport();
  const { enabled, settings: sharedSettings } = useStoreMode();

  const { data: featuredProducts = [] } = useQuery<Product[]>({
    queryKey: ['products-featured'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('*').eq('active', true).eq('featured', true);
      if (error) return [];
      return data as Product[];
    },
  });

  const { data: allProducts = [] } = useQuery<Product[]>({
    queryKey: ['products-all'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('active', true)
        .order('created_at', { ascending: false })
        .limit(8);
      if (error) return [];
      return data as Product[];
    },
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('active', true)
        .order('order', { ascending: true });
      if (error) return [];
      return data as Category[];
    },
  });

  const settings = { ...sharedSettings, store_enabled: enabled };

  if (!ready) {
    return (
      <StoreLayout>
        <h1 className="sr-only">{enabled ? 'Impressão 3D personalizada, produtos e modelos digitais AM3DBR' : 'AM3DBR — modelos 3D, personalização e contato'}</h1>
        <div className="hidden md:block">
          <DesktopHome
            featuredProducts={featuredProducts}
            allProducts={allProducts}
            categories={categories}
            settings={settings}
          />
        </div>
        <div className="md:hidden">
          <MobileHome categories={categories} settings={settings} />
        </div>
      </StoreLayout>
    );
  }

  return (
    <StoreLayout>
        <h1 className="sr-only">{enabled ? 'Impressão 3D personalizada, produtos e modelos digitais AM3DBR' : 'AM3DBR — modelos 3D, personalização e contato'}</h1>
      {isMobile ? (
        <MobileHome categories={categories} settings={settings} />
      ) : (
        <DesktopHome
          featuredProducts={featuredProducts}
          allProducts={allProducts}
          categories={categories}
          settings={settings}
        />
      )}
    </StoreLayout>
  );
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <HomeContent />
    </Suspense>
  );
}
