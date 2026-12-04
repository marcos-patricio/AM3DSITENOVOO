import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import {publicModelRelation} from '@/lib/studio/public-model';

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
      entitlements: [],
      configurations: [],
    });
  }

  const db = createSupabaseAdminClient() || supabase;
  const [favRes, entRes, cfgRes] = await Promise.all([
    db
      .from('digital_favorites')
      .select('id, model_id, created_at, digital_models!inner(*, digital_categories(*), digital_licenses(*))')
      .eq('user_id', user.id)
      .eq('digital_models.active', true).eq('digital_models.archived_demo', false)
      .order('created_at', { ascending: false }),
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

  if ([favRes, entRes, cfgRes].some(result => result.error)) {
    return NextResponse.json({ error: 'Não foi possível carregar sua biblioteca. Tente novamente mais tarde.' }, { status: 503 });
  }


  return NextResponse.json({
    user: { id: user.id, email: user.email || '' },
    favorites: (favRes.data || []).map(item=>({...item,digital_models:publicModelRelation(item.digital_models)})),
    entitlements: (entRes.data || []).map(item=>({...item,digital_models:publicModelRelation(item.digital_models)})),
    configurations: cfgRes.data || [],
  });
}
