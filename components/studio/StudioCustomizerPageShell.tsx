'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import StoreLayout from '@/components/store/StoreLayout';
import { useViewport } from '@/hooks/use-viewport';
import ParametricCustomizer from './ParametricCustomizer';
import StudioAccountBar from './StudioAccountBar';
import { GENERATOR_REGISTRY } from '@/lib/studio/cad/generators/registry';
import type { GeneratorSlug } from '@/lib/studio/cad/types';

interface StudioCustomizerPageShellProps {
  generatorSlug: GeneratorSlug;
  user: { id: string; email: string } | null;
  initialParams?: Record<string,unknown>;
}

export default function StudioCustomizerPageShell({
  generatorSlug,
  user,
  initialParams,
}: StudioCustomizerPageShellProps) {
  const { isMobile } = useViewport();
  const dark = isMobile;
  const generators = Object.values(GENERATOR_REGISTRY);

  return (
    <StoreLayout>
      <div className={dark ? 'space-y-4 pb-8' : 'min-h-screen bg-gray-50/60 py-8 pb-20'}>
        <div className={dark ? 'space-y-4' : 'mx-auto max-w-7xl px-4 sm:px-6 space-y-5'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/modelos-3d"
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                dark ? 'text-white/75 hover:text-[#ffad47]' : 'text-gray-600 hover:text-primary'
              }`}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar ao AM3D Studio</span>
            </Link>
            <StudioAccountBar
              user={user}
              dark={dark}
              redirectPath={`/modelos-3d/personalizar/${generatorSlug}`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {generators.map((g) => {
              const active = g.slug === generatorSlug;
              return (
                <Link
                  key={g.slug}
                  href={`/modelos-3d/personalizar/${g.slug}`}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    active
                      ? dark
                        ? 'bg-[#ffad47] text-[#111114]'
                        : 'bg-primary text-white'
                      : dark
                      ? 'border border-white/10 bg-[#1a1a1f] text-white/75 hover:text-white'
                      : 'border border-gray-200 bg-white text-gray-700 hover:border-primary/40'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{g.title}</span>
                </Link>
              );
            })}
          </div>

          <h1 className="text-xl font-bold">{GENERATOR_REGISTRY[generatorSlug as keyof typeof GENERATOR_REGISTRY]?.title || 'Personalize sua peça 3D'}</h1>
          <ParametricCustomizer
            generatorSlug={generatorSlug}
            dark={dark}
            isLoggedIn={Boolean(user)}
            initialParams={initialParams}
          />
        </div>
      </div>
    </StoreLayout>
  );
}
