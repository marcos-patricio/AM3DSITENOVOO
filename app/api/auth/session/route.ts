import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, getRequestUser, isAdminUser } from '@/lib/supabase-server';
import { googleAvatar } from '@/lib/auth-avatar';

export const dynamic = 'force-dynamic';
export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store' };
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: 'Sessão não encontrada.' }, { status: 401, headers });
  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: 'Perfil temporariamente indisponível.' }, { status: 503, headers });
  const { data: profile, error } = await db.from('studio_profiles').select('display_name,avatar_asset_id').eq('user_id', user.id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Perfil temporariamente indisponível.' }, { status: 503, headers });
  let avatarUrl = googleAvatar(user.user_metadata.avatar_url || user.user_metadata.picture) ? `/api/auth/avatar?user=${encodeURIComponent(user.id)}` : null;
  let avatarExpiresAt: number | null = null;
  if (profile?.avatar_asset_id) {
    const { data: asset } = await db.from('studio_user_assets').select('storage_path').eq('id', profile.avatar_asset_id).eq('user_id', user.id).eq('kind', 'avatar').maybeSingle();
    if (asset) {
      const { data } = await db.storage.from('studio-user-assets').createSignedUrl(asset.storage_path, 600);
      if (data?.signedUrl) { avatarUrl = data.signedUrl; avatarExpiresAt = Date.now() + 600_000; }
    }
  }
  return NextResponse.json({ displayName: String(profile?.display_name || user.user_metadata.display_name || user.user_metadata.full_name || '').slice(0,100), avatarUrl, avatarExpiresAt, isAdmin: isAdminUser(user) }, { headers });
}
