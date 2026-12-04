import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({
      user: null,
      favorites: [],
      downloads: [],
      entitlements: [],
      configurations: [],
    });
  }

  const db = createSupabaseAdminClient() || supabase;
  const [favRes, dlRes, entRes, cfgRes] = await Promise.all([
    db
      .from('digital_favorites')
      .select('id, model_id, created_at, digital_models!inner(*, digital_categories(*), digital_licenses(*))')
      .eq('user_id', user.id)
      .eq('digital_models.active', true).eq('digital_models.archived_demo', false)
      .order('created_at', { ascending: false }),
    db
      .from('digital_download_history')
      .select('id, model_id, format, source, created_at, digital_models!inner(id, slug, title, cover_image_url)')
      .eq('user_id', user.id)
      .eq('digital_models.active', true).eq('digital_models.archived_demo', false)
      .order('created_at', { ascending: false })
      .limit(50),
    db
      .from('digital_entitlements')
      .select('id, model_id, status, source, notes, created_at, digital_models!inner(*, digital_categories(*), digital_licenses(*))')
      .eq('user_id', user.id)
      .eq('digital_models.active', true).eq('digital_models.archived_demo', false)
      .order('created_at', { ascending: false }),
    db
      .from('model_configurations')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  if ([favRes, dlRes, entRes, cfgRes].some(result => result.error)) {
    return NextResponse.json({ error: 'Não foi possível carregar sua biblioteca. Tente novamente mais tarde.' }, { status: 503 });
  }


  return NextResponse.json({
    user: { id: user.id, email: user.email || '' },
    favorites: favRes.data || [],
    downloads: dlRes.data || [],
    entitlements: entRes.data || [],
    configurations: cfgRes.data || [],
  });
}
