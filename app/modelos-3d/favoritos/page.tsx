import React from 'react';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import StudioLibraryClient from '@/components/studio/StudioLibraryClient';

export const dynamic = 'force-dynamic';

export default async function FavoritosStudioPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <StudioLibraryClient
      initialTab="favoritos"
      initialUser={user ? { id: user.id, email: user.email || '' } : null}
    />
  );
}
