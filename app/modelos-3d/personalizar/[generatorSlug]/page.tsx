import React from 'react';
import { notFound } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import StudioCustomizerPageShell from '@/components/studio/StudioCustomizerPageShell';
import { isSupportedGenerator } from '@/lib/studio/cad/generators/registry';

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
