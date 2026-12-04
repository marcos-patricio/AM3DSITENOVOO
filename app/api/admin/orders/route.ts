import { readBoundedJson } from '@/lib/request-body';
import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isValidUUID } from '@/lib/security';

const ALLOWED_ORDER_STATUSES = new Set([
  'iniciado pelo site',
  'aguardando confirmação',
  'confirmado',
  'em produção',
  'pronto',
  'enviado',
  'entregue',
  'cancelado',
]);

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Acesso não autorizado' }, { status: 401 });
  }

  const { data, error } = await auth.supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ orders: data || [] });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminUser();
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Acesso não autorizado' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || !isValidUUID(body.id) || !ALLOWED_ORDER_STATUSES.has(body.status)) {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }

  const { data, error } = await auth.supabase.rpc('am3d_update_order_status', {
    p_order_id: body.id,
    p_status: body.status,
  });
  if (error || !data) return NextResponse.json({ error: 'Não foi possível atualizar o pedido e o ERP.' }, { status: 503 });

  return NextResponse.json({ order: data });
}
