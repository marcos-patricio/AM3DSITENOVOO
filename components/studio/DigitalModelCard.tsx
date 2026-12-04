'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Download, Heart, SlidersHorizontal, Clock, Weight, Box } from 'lucide-react';
import type { DigitalModel } from '@/lib/types';

interface DigitalModelCardProps {
  model: DigitalModel;
  dark?: boolean;
  onToggleFavorite?: (modelId: string) => void;
}

export default function DigitalModelCard({
  model,
  dark = false,
  onToggleFavorite,
}: DigitalModelCardProps) {
  const isFree = model.is_free && Number(model.price || 0) === 0;
  const formats = [...new Set(model.digital_model_files?.map(file => file.format.toUpperCase()) || [])];
  const priceLabel = isFree ? 'Gratuito' : 'Arquivo da biblioteca';

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-2xl border transition-all duration-200 ${
        dark
          ? 'border-white/10 bg-[#1c1c21] hover:border-[#ffad47]/50'
          : 'border-gray-200/80 bg-white hover:border-primary/40 hover:shadow-md'
      }`}
    >
      {formats.length > 0 && <span className="order-last px-4 pb-3 text-[10px] font-semibold tracking-wider opacity-60">{formats.join(' · ')}</span>}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-900">
        <Link href={`/modelos-3d/${model.slug}`} className="block h-full w-full">
          {model.cover_image_url ? <Image
            src={model.cover_image_url}
            unoptimized={model.cover_image_url?.startsWith('/api/')}
            alt={model.title}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1536px) 25vw, 17vw"
            className="object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            referrerPolicy="no-referrer"
          /> : <div className="flex h-full items-center justify-center text-zinc-500" aria-label="Modelo sem imagem de capa"><Box className="h-10 w-10" aria-hidden="true"/></div>}
        </Link>

        {/* Top badges */}
        <div className="pointer-events-none absolute inset-2">
          <div className="absolute bottom-0 left-0 right-0 flex flex-wrap gap-1">
            <span
              className={`rounded-lg px-2 py-0.5 text-[10.5px] font-bold tracking-tight ${
                isFree
                  ? 'bg-emerald-500/90 text-white'
                  : 'bg-[#ffad47] text-[#111114]'
              }`}
            >
              {priceLabel}
            </span>
            {model.is_customizable && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-zinc-950/85 px-2 py-0.5 text-[10px] font-semibold text-white border border-white/15">
                <SlidersHorizontal className="h-2.5 w-2.5 text-[#ffad47]" />
                Personalizável
              </span>
            )}
          </div>

          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleFavorite(model.id);
              }}
              aria-label="Salvar nos favoritos"
              aria-pressed={Boolean(model.user_is_favorite)}
              className={`pointer-events-auto absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-lg border backdrop-blur-md transition-colors ${
                model.user_is_favorite
                  ? 'border-red-500/40 bg-red-500/20 text-red-400'
                  : 'border-white/15 bg-black/55 text-white/75 hover:text-white'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${model.user_is_favorite ? 'fill-current' : ''}`}
              />
            </button>
          )}
        </div>
      </div>

      <div className={`flex flex-1 flex-col ${dark ? 'p-2.5' : 'p-3.5'}`}>
        {model.digital_categories && (
          <span
            className={`text-[10px] font-semibold uppercase tracking-wider ${
              dark ? 'text-[#ffad47]' : 'text-primary'
            }`}
          >
            {model.digital_categories.name}
          </span>
        )}

        <Link
          href={`/modelos-3d/${model.slug}`}
          className={`mt-0.5 line-clamp-2 font-bold leading-snug ${
            dark
              ? 'text-[12.5px] text-white hover:text-[#ffad47]'
              : 'text-sm text-gray-900 hover:text-primary'
          }`}
        >
          {model.title}
        </Link>

        {!dark && model.subtitle && (
          <p className="mt-1 line-clamp-1 text-xs text-gray-500">{model.subtitle}</p>
        )}

        {/* Technical summary */}
        <div
          className={`mt-auto flex items-center justify-between gap-2 pt-2.5 text-[10.5px] ${
            dark ? 'text-white/50' : 'text-gray-500'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <Download className="h-3 w-3" />
            {model.downloads_count || 0}
          </span>
          {model.estimated_print_minutes ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {model.estimated_print_minutes}m
            </span>
          ) : null}
          {model.estimated_weight_g ? (
            <span className="inline-flex items-center gap-1">
              <Weight className="h-3 w-3" />
              {model.estimated_weight_g}g
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
