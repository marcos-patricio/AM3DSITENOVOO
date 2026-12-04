import { requireStoreOpen } from '@/lib/store-mode';
import { readBoundedJson } from '@/lib/request-body';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createSupabaseAdminClient } from '@/lib/supabase-server';
import { checkRateLimit, getClientIp, isValidUUID, sanitizeInput } from '@/lib/security';

const COOKIE_NAME = 'am3d_cart_sid';

export async function GET() {
  const unavailable = await requireStoreOpen(); if (unavailable) return unavailable;
  try {
    const cookieStore = await cookies();
    const sid = cookieStore.get(COOKIE_NAME)?.value;
    if (!sid || !isValidUUID(sid)) {
      return NextResponse.json({ items: [] });
    }

    const adminClient = createSupabaseAdminClient();
    if (!adminClient) {
      return NextResponse.json({ error: 'Carrinho indisponível.' }, { status: 503 });
    }

    const { data, error } = await adminClient
      .from('carts')
      .select('items')
      .eq('session_id', sid)
      .maybeSingle();
    if (error) return NextResponse.json({ error: 'Não foi possível carregar o carrinho.' }, { status: 503 });

    return NextResponse.json({ items: Array.isArray(data?.items) ? data.items : [] });
  } catch {
    return NextResponse.json({ error: 'Não foi possível carregar o carrinho.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const unavailable = await requireStoreOpen(); if (unavailable) return unavailable;
  try {
    if (!checkRateLimit(`cart:${getClientIp(request)}`, 60, 60000).allowed) return NextResponse.json({ error: 'Aguarde para atualizar o carrinho.' }, { status: 429 });
    const cookieStore = await cookies();
    let sid = cookieStore.get(COOKIE_NAME)?.value;
    if (!sid || !isValidUUID(sid)) {
      sid = crypto.randomUUID();
    }

    const body = await readBoundedJson(request, 262144).catch(() => null);
    if (!body || !Array.isArray(body.items) || body.items.length > 50) return NextResponse.json({ error: 'Carrinho inválido.' }, { status: 400 });
    const items = Array.isArray(body?.items)
      ? body.items.slice(0, 50).map((item: any) => ({
          id: sanitizeInput(item?.id, 64),
          cartItemKey: sanitizeInput(item?.cartItemKey, 200),
          name: sanitizeInput(item?.name, 160),
          price: Number(item?.price) || 0,
          image_url: sanitizeInput(item?.image_url, 500),
          quantity: Math.max(1, Math.min(99, Number(item?.quantity) || 1)),
          on_request: Boolean(item?.on_request),
          selectedColor: item?.selectedColor ? sanitizeInput(item.selectedColor, 60) : undefined,
          selectedSize: item?.selectedSize ? sanitizeInput(item.selectedSize, 60) : undefined,
          selectedMaterial: item?.selectedMaterial ? sanitizeInput(item.selectedMaterial, 60) : undefined,
          customizationText: item?.customizationText ? sanitizeInput(item.customizationText, 400) : undefined,
          selectedVariation: item?.selectedVariation
            ? {
                id: sanitizeInput(item.selectedVariation.id, 64),
                name: sanitizeInput(item.selectedVariation.name, 100),
                image_url: item.selectedVariation.image_url ? sanitizeInput(item.selectedVariation.image_url, 500) : undefined,
                price_override: item.selectedVariation.price_override ? Number(item.selectedVariation.price_override) : undefined,
                active: true,
              }
            : undefined,
        }))
      : [];

    const adminClient = createSupabaseAdminClient();
    if (!adminClient) return NextResponse.json({ error: 'Carrinho indisponível.' }, { status: 503 });
    {
      const { error } = await adminClient
        .from('carts')
        .upsert(
          {
            session_id: sid,
            items,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'session_id' }
        );
      if (error) return NextResponse.json({ error: 'Não foi possível salvar o carrinho.' }, { status: 503 });
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(COOKIE_NAME, sid, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch {
    return NextResponse.json({ ok: false, error: 'Não foi possível salvar o carrinho.' }, { status: 500 });
  }
}
