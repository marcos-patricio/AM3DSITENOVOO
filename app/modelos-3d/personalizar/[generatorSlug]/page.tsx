import React from 'react';
import { notFound } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import StudioCustomizerPageShell from '@/components/studio/StudioCustomizerPageShell';
import { isSupportedGenerator } from '@/lib/studio/cad/generators/registry';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ generatorSlug: string }> }) {
  const { generatorSlug } = await params;
  const titles: Record<string, string> = { 'chaveiro-retangular': 'Gerador de chaveiro retangular', 'chaveiro-logotipo': 'Gerador de chaveiro com logotipo', 'chaveiro-nfc': 'Gerador de chaveiro NFC' };
  if (!isSupportedGenerator(generatorSlug)) return { title: 'Gerador não encontrado', robots: { index: false, follow: false } };
  return pageMetadata(titles[generatorSlug], `${titles[generatorSlug]} do AM3D Studio. Configure medidas e detalhes, visualize sua peça em 3D e exporte STL ou 3MF para impressão.`, `/modelos-3d/personalizar/${generatorSlug}`);
}

export const dynamic = 'force-dynamic';

export default async function PersonalizarGeneratorPage({
  params,
}: {
  params: Promise<{ generatorSlug: string }>;
}) {
  const { generatorSlug } = await params;
  if (!isSupportedGenerator(generatorSlug)) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <StudioCustomizerPageShell
      generatorSlug={generatorSlug}
      user={user ? { id: user.id, email: user.email || '' } : null}
    />
  );
}
