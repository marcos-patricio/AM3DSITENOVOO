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
    if(body.credits_enabled===true)return NextResponse.json({error:'A ativação de créditos está indisponível até a entrega e cobrança server-side serem concluídas.'},{status:409});
    const{data:existing,error:readError}=await auth.supabase.from('studio_settings').select('id').order('id').limit(1).maybeSingle();
    if(readError)return NextResponse.json({error:'Não foi possível identificar as configurações do Studio.'},{status:503});
    const { data, error } = await auth.supabase
      .from('studio_settings')
      .upsert(
        {
          id: existing?.id || '00000000-0000-4000-8000-000000000002',
          studio_name: String(body.studio_name || 'AM3D Studio'),
          hero_title: String(body.hero_title || ''),
          hero_subtitle: String(body.hero_subtitle || ''),
          enable_paid_requests: Boolean(body.enable_paid_requests),
          digital_commerce_enabled: body.digital_commerce_enabled === true,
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
