import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { readBoundedJson } from '@/lib/request-body';
import { validateStoreSettings, resolvedSettings, STORE_SETTINGS_FIELDS } from '@/lib/store-settings';
import { STORE_SETTINGS_SINGLETON_ID } from '@/lib/constants';

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const { data, error } = await auth.supabase.from('store_settings').select('*').order('id').limit(1).maybeSingle();
  if (error) return NextResponse.json({ error: 'Não foi possível consultar as configurações.', code: error.code }, { status: 503 });
  const missing = data ? Object.keys(STORE_SETTINGS_FIELDS).filter(key=>!Object.hasOwn(data,key)) : [];
  if(missing.length)return NextResponse.json({error:`Banco incompatível. A migration v2 precisa adicionar: ${missing.join(', ')}.`,migrationNeeded:true},{status:503});
  return NextResponse.json({ settings: resolvedSettings(data || {}) });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminUser();
  if (!auth.authorized) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  let payload;
  try { payload = validateStoreSettings(await readBoundedJson(request, 32768)); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Dados inválidos.' }, { status: 400 }); }
  const { data: row, error: readError } = await auth.supabase.from('store_settings').select('id').order('id').limit(1).maybeSingle();
  if (readError) return NextResponse.json({ error: 'Não foi possível identificar a configuração principal.' }, { status: 503 });
  const { data, error } = await auth.supabase.from('store_settings').upsert({ id: row?.id || STORE_SETTINGS_SINGLETON_ID, ...payload }).select('*').single();
  if (error) return NextResponse.json({ error: error.code === 'PGRST204' || error.code === '42703' ? 'Banco incompatível. Execute a migration 202612040001_am3d_studio_v2.sql e recarregue o schema do PostgREST.' : 'Não foi possível salvar as configurações.', code: error.code, detail: error.message }, { status: 503 });
  return NextResponse.json({ settings: resolvedSettings(data) });
}
