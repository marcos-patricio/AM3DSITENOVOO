import React from 'react';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import StudioCustomizerPageShell from '@/components/studio/StudioCustomizerPageShell';

export const dynamic = 'force-dynamic';

export default async function PersonalizarIndexPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <StudioCustomizerPageShell
      generatorSlug="chaveiro-retangular"
      user={user ? { id: user.id, email: user.email || '' } : null}
    />
  );
}
