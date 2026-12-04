import { NextResponse } from 'next/server';
import { requireAdminUser, createSupabaseServerClient } from '@/lib/supabase-server';
import { revalidatePath } from 'next/cache';
import { readBoundedJson } from '@/lib/request-body';
import { validateStoreSettings, resolvedSettings, STORE_SETTINGS_FIELDS } from '@/lib/store-settings';

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const { data, error } = await auth.supabase.from('store_settings').select('*').order('id').limit(1).maybeSingle();
  if (error) return NextResponse.json({ error: 'Não foi possível consultar as configurações.', code: error.code }, { status: 503 });
  const missing = data ? Object.keys(STORE_SETTINGS_FIELDS).filter(key=>!Object.hasOwn(data,key)) : [];
  if(missing.length)return NextResponse.json({error:`Banco incompatível. Confira a migration complementar 202612040002_store_mode_auth.sql: ${missing.join(', ')}.`,migrationNeeded:true},{status:503});
  return NextResponse.json({ settings: resolvedSettings(data || {}) });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  let payload;
  try { payload = validateStoreSettings(await readBoundedJson(request, 32768)); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Dados inválidos.' }, { status: 400 }); }
  const session = await createSupabaseServerClient();
  const { data, error } = await session.rpc('am3d_update_store_settings', { p_patch: payload });
  if (error || !data) return NextResponse.json({ error: error && ['PGRST202','42883','42703'].includes(error.code) ? 'Execute a migration complementar 202612040002_store_mode_auth.sql.' : 'Não foi possível salvar as configurações.', code: error?.code }, { status: 503 });
  revalidatePath('/', 'layout');
  revalidatePath('/sitemap.xml');
  return NextResponse.json({ settings: resolvedSettings(data) });
}
