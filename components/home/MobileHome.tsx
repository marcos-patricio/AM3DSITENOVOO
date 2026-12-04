'use client';

import React from 'react';
import { Category, StoreSettings } from '@/lib/types';
import { DEFAULT_SITE_SETTINGS } from '@/lib/constants';
import BrandHeader from './mobile/BrandHeader';
import QuickLinks from './mobile/QuickLinks';
import CategoriasDestaque from './mobile/CategoriasDestaque';
import BannerOrcamento from './mobile/BannerOrcamento';

interface MobileHomeProps {
  categories: Category[];
  settings?: StoreSettings | null;
}

export default function MobileHome({ categories, settings }: MobileHomeProps) {
  const resolvedConfig = settings || DEFAULT_SITE_SETTINGS;
  const displayCategories = categories;

  return (
    <div className="flex flex-col gap-5">
      <BrandHeader config={resolvedConfig} />
      <QuickLinks config={resolvedConfig} />
      {resolvedConfig.store_enabled && <CategoriasDestaque
        categories={displayCategories}
        accentColor={resolvedConfig.mobile_primary_color || '#ffad47'}
      />}
      <BannerOrcamento config={resolvedConfig} />
    </div>
  );
}
