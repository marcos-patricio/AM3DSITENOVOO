'use client';

import React from 'react';
import Link from 'next/link';
import { Box, Boxes, FileText, Layers, MessageCircle, SlidersHorizontal, Phone } from 'lucide-react';
import { StoreSettings } from '@/lib/types';
import { buildWhatsAppLink } from '@/lib/whatsapp';

const ITEM_CLASS =
  'relative flex min-h-14 w-full items-center justify-center rounded-2xl border border-white/15 bg-[var(--am3d-card,#1f1f1f)] px-14 py-4 text-center text-base font-semibold text-white transition-colors duration-200 hover:border-[var(--shortcut-accent)] hover:bg-white/[0.08] active:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--shortcut-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121212]';

function ShortcutContent({
  icon: Icon,
  label,
  accentColor,
}: {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties; 'aria-hidden'?: boolean }>;
  label: string;
  accentColor: string;
}) {
  return (
    <>
      <Icon className="absolute left-5 h-5 w-5" style={{ color: accentColor }} aria-hidden={true} />
      <span className="leading-snug">
        {label}
      </span>
    </>
  );
}

export default function QuickLinks({ config }: { config: StoreSettings }) {
  const accentColor = config.mobile_primary_color || '#ffad47';
  const whatsappUrl = buildWhatsAppLink(
    config.whatsapp,
    config.support_message || 'Olá! Vi o site da AM3D e gostaria de saber mais.'
  );

  return (
    <nav
      aria-label="Atalhos rápidos"
      className="mx-auto flex w-full max-w-sm flex-col gap-3"
      style={{ '--shortcut-accent': accentColor } as React.CSSProperties}
    >
      <Link
        href="/modelos-3d"
        className="relative flex min-h-16 w-full items-center justify-center rounded-2xl border border-transparent px-14 py-4 text-center text-base font-bold text-[#121212] transition-[filter] hover:brightness-110 active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--shortcut-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121212]"
        style={{ backgroundColor: accentColor }}
      >
        <ShortcutContent icon={Box} label="Modelos 3D" accentColor="currentColor" />
      </Link>

      {config.store_enabled ? <Link href="/produtos" className={ITEM_CLASS}>
        <ShortcutContent icon={Boxes} label="Catálogo" accentColor={accentColor} />
      </Link> : <Link href="/modelos-3d/personalizar" className={ITEM_CLASS}>
        <ShortcutContent icon={SlidersHorizontal} label="Personalizar" accentColor={accentColor} />
      </Link>}

      {whatsappUrl ? (
        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS}>
          <ShortcutContent icon={MessageCircle} label="WhatsApp" accentColor={accentColor} />
        </a>
      ) : (
        <Link href="/contato" className={ITEM_CLASS}>
          <ShortcutContent icon={MessageCircle} label="WhatsApp" accentColor={accentColor} />
        </Link>
      )}

      <Link href="/orcamento" className={ITEM_CLASS}>
        <ShortcutContent icon={FileText} label="Orçamento Rápido" accentColor={accentColor} />
      </Link>

      {config.store_enabled ? <Link href="/projetos" className={ITEM_CLASS}>
        <ShortcutContent icon={Layers} label="Projetos" accentColor={accentColor} />
      </Link> : <Link href="/contato" className={ITEM_CLASS}>
        <ShortcutContent icon={Phone} label="Contato" accentColor={accentColor} />
      </Link>}
    </nav>
  );
}
