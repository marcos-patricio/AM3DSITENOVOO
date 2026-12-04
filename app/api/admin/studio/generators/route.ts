import { readBoundedJson } from '@/lib/request-body';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isUuid } from '@/lib/studio/server';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const body = await readBoundedJson(req, 64 * 1024).catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Solicitação inválida ou maior que o limite permitido.' }, { status: 400 });
  if (body.kind === 'settings') {
    const { data, error } = await auth.supabase
      .from('studio_settings')
      .upsert(
        {
          id: body.id && isUuid(String(body.id)) ? body.id : undefined,
          studio_name: String(body.studio_name || 'AM3D Studio'),
          hero_title: String(body.hero_title || ''),
          hero_subtitle: String(body.hero_subtitle || ''),
          enable_paid_requests: Boolean(body.enable_paid_requests),
          enable_customizer: Boolean(body.enable_customizer),
          whatsapp_commercial_text: String(body.whatsapp_commercial_text || ''),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ settings: data });
  }

  const id = String(body.id || '').trim();
  if (!isUuid(id)) return NextResponse.json({ error: 'Gerador inválido.' }, { status: 400 });

  const { data, error } = await auth.supabase
    .from('model_generators')
    .update({
      active: body.active !== undefined ? Boolean(body.active) : undefined,
      default_params: body.default_params && typeof body.default_params === 'object' ? body.default_params : undefined,
      description: body.description ? String(body.description) : undefined,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ generator: data });
}
