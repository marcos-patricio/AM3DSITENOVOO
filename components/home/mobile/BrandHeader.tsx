'use client';

import React from 'react';
import Image from 'next/image';
import { StoreSettings } from '@/lib/types';
import { BRAND_LOGO_URL, MEDIA_ASSETS } from '@/lib/constants';

export default function BrandHeader({ config }: { config: StoreSettings }) {
  const primaryColor = config.mobile_primary_color || '#ffad47';
  const instagramUrl = config.instagram_url || 'https://www.instagram.com/am3dbr/';
  const instagramHandle = config.instagram_handle || '@am3dbr';
  const heroSubtitle =
    config.mobile_hero_subtitle ||
    'Peças em impressão 3D sob medida, articulados, decoração e presentes exclusivos.';
  const heroImage = config.mobile_hero_image_url || MEDIA_ASSETS.mobileHero;

  return (
    <header className="flex flex-col items-center text-center">
      <h1 className="sr-only">AM3DBR Impressões</h1>
      <div className="flex items-center justify-center">
        <div className="relative h-44 w-44 shrink-0 sm:h-48 sm:w-48">
          <Image
            src={BRAND_LOGO_URL}
            alt="Logotipo AM3D Impressões"
            fill
            className="object-contain"
            sizes="(min-width: 640px) 192px, 176px"
            referrerPolicy="no-referrer"
            priority
          />
        </div>
      </div>

      {/* Instagram handle between official amber lines */}
      <div className="mt-2.5 flex w-full items-center justify-center gap-3">
        <span aria-hidden="true" className="h-px w-11 opacity-75" style={{ backgroundColor: primaryColor }} />
        <a
          href={instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11px] font-medium tracking-[0.18em] text-white/85 transition-colors hover:text-[#ffad47]"
        >
          {instagramHandle}
        </a>
        <span aria-hidden="true" className="h-px w-11 opacity-75" style={{ backgroundColor: primaryColor }} />
      </div>

      {/* Short description */}
      <p className="mt-2 max-w-[21rem] text-[12px] leading-snug text-white/75">{heroSubtitle}</p>

      {/* Compact main 3D printing image */}
      <div className="mt-3 w-full overflow-hidden rounded-2xl border border-white/10 bg-[#1f1f1f] relative aspect-[16/9]">
        <Image
          src={heroImage}
          alt="Impressora 3D AM3D imprimindo peça personalizada"
          fill
          className="object-cover"
          referrerPolicy="no-referrer"
          priority
        />
      </div>
    </header>
  );
}
