import { requireStoreOpen } from '@/lib/store-mode';
import { readBoundedJson } from '@/lib/request-body';
import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase-server';
import { checkRateLimit, getClientIp, isValidEmail, isValidUUID, sanitizeAlphaNumeric, sanitizeInput } from '@/lib/security';
import { calculateOrderTotals, getProductUnitPrice } from '@/lib/pricing';
import { buildOrderWhatsAppMessage, buildWhatsAppLink } from '@/lib/whatsapp';
import { DEFAULT_SITE_SETTINGS } from '@/lib/constants';
import { OrderItemSnapshot, Product, ProductVariation, StoreSettings } from '@/lib/types';

export async function POST(request: Request) {
  const unavailable = await requireStoreOpen(); if (unavailable) return unavailable;
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`order:${ip}`, 10, 60000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Muitas tentativas em sequência. Aguarde alguns instantes.' },
        { status: 429 }
      );
    }

    const body = await readBoundedJson(request, 262144).catch(() => null);
    if (!body || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 40) {
      return NextResponse.json({ error: 'Seu carrinho está vazio.' }, { status: 400 });
    }

    const customerName = sanitizeInput(body.customerName, 120);
    const customerWhatsapp = sanitizeInput(body.customerWhatsapp, 30).replace(/\D/g, '');
    const customerEmail = body.customerEmail && isValidEmail(body.customerEmail) ? sanitizeInput(body.customerEmail, 120) : '';
    const cep = sanitizeInput(body.cep, 12);
    const city = sanitizeInput(body.city, 120);
    const notes = sanitizeInput(body.notes, 600);
    const couponCodeInput = body.couponCode ? sanitizeAlphaNumeric(body.couponCode, 40) : '';
    const deliveryMode: 'retirada' | 'frete_fixo' | 'sob_consulta' =
      body.deliveryMode === 'retirada' || body.deliveryMode === 'frete_fixo'
        ? body.deliveryMode
        : 'sob_consulta';
    const paymentMethod = body.paymentMethod === 'pix' ? 'pix' : 'whatsapp';

    if (customerName.length < 2) {
      return NextResponse.json({ error: 'Informe seu nome para continuar.' }, { status: 400 });
    }
    if (customerWhatsapp.replace(/\D/g, '').length < 8) {
      return NextResponse.json({ error: 'Informe um WhatsApp válido.' }, { status: 400 });
    }

    const dbClient = createSupabaseAdminClient();
    if (!dbClient) return NextResponse.json({ error: 'Registro de pedidos indisponível.' }, { status: 503 });

    const productIds = Array.from(
      new Set(
        body.items
          .map((i: any) => i?.product_id || i?.id)
          .filter((id: unknown): id is string => typeof id === 'string' && isValidUUID(id))
      )
    );

    if (productIds.length === 0) {
      return NextResponse.json({ error: 'Nenhum produto válido informado.' }, { status: 400 });
    }

    const [{ data: productsData, error: productsError }, { data: settingsRow, error: settingsError }] = await Promise.all([
      dbClient.from('products').select('*').in('id', productIds).eq('active', true),
      dbClient.from('store_settings').select('*').order('id', { ascending: true }).limit(1).maybeSingle(),
    ]);

    if (settingsError || !settingsRow) return NextResponse.json({ error: 'Configurações da loja indisponíveis.' }, { status: 503 });

    if (productsError || !productsData || productsData.length === 0) {
      return NextResponse.json({ error: 'Produtos não encontrados no catálogo.' }, { status: 400 });
    }

    const productMap = new Map<string, Product>();
    (productsData as Product[]).forEach((p) => productMap.set(p.id, p));

    const settings: StoreSettings = {
      ...DEFAULT_SITE_SETTINGS,
      ...(settingsRow || {}),
    };

    if (!settings.whatsapp?.replace(/\D/g, '')) return NextResponse.json({ error: 'Atendimento da loja indisponível.' }, { status: 503 });
    if ((deliveryMode === 'retirada' && settings.pickup_enabled === false) || (deliveryMode === 'frete_fixo' && settings.fixed_shipping_enabled === false) || (deliveryMode === 'sob_consulta' && settings.shipping_on_request_enabled === false)) return NextResponse.json({ error: 'Modalidade de entrega indisponível.' }, { status: 400 });
    const authoritativeItems: OrderItemSnapshot[] = [];
    let subtotal = 0;
    let hasOnRequest = false;

    const quantitiesByProduct = new Map<string, number>();
    for (const rawItem of body.items) {
      const productId = rawItem?.product_id || rawItem?.id;
      const product = productMap.get(productId);
      if (!product) return NextResponse.json({ error: 'Um produto do carrinho não está mais disponível.' }, { status: 400 });

      if (product.out_of_stock) {
        return NextResponse.json(
          { error: `O produto "${product.name}" está esgotado no momento.` },
          { status: 400 }
        );
      }

      const qty = Number(rawItem.quantity);
      if (!Number.isSafeInteger(qty) || qty < 1 || qty > 99) return NextResponse.json({ error: 'Quantidade inválida.' }, { status: 400 });
      const aggregateQty = (quantitiesByProduct.get(product.id) || 0) + qty;
      quantitiesByProduct.set(product.id, aggregateQty);

      if (typeof product.stock_quantity === 'number' && product.in_stock && !product.made_to_order && aggregateQty > product.stock_quantity) {
        return NextResponse.json(
          { error: `Quantidade indisponível para "${product.name}". Estoque atual: ${product.stock_quantity}.` },
          { status: 400 }
        );
      }

      let matchedVariation: ProductVariation | null = null;
      if (rawItem.variationId && Array.isArray(product.variations)) {
        matchedVariation =
          product.variations.find((v) => v.id === rawItem.variationId && v.active) || null;
      }
      if (rawItem.variationId && rawItem.variationId !== 'main' && !matchedVariation) return NextResponse.json({ error: 'Variação indisponível.' }, { status: 400 });

      const sizeName = rawItem.size ? sanitizeInput(rawItem.size, 60) : '';
      if (sizeName && (!Array.isArray(product.sizes) || !product.sizes.some(size => size.nome === sizeName))) return NextResponse.json({ error: 'Tamanho indisponível.' }, { status: 400 });
      const unitPrice = getProductUnitPrice(product, {
        variation: matchedVariation,
        sizeName,
      });

      const isOnRequest = unitPrice === null || Boolean(product.on_request);
      if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) return NextResponse.json({ error: 'Preço do produto inválido.' }, { status: 503 });
      if (isOnRequest) hasOnRequest = true;

      const lineSubtotal = isOnRequest || unitPrice === null ? null : Number((unitPrice * qty).toFixed(2));
      if (lineSubtotal !== null) subtotal += lineSubtotal;

      authoritativeItems.push({
        product_id: product.id,
        name: product.name,
        image_url: matchedVariation?.image_url || product.image_url,
        variation_id: matchedVariation?.id || (rawItem.variationId === 'main' ? 'main' : undefined),
        variation_name:
          matchedVariation?.name ||
          (rawItem.variationId === 'main' ? product.main_variation_name : rawItem.variationName ? sanitizeInput(rawItem.variationName, 80) : undefined),
        color: rawItem.color ? sanitizeInput(rawItem.color, 60) : undefined,
        size: sizeName || undefined,
        material: rawItem.material ? sanitizeInput(rawItem.material, 60) : undefined,
        customization: rawItem.customization ? sanitizeInput(rawItem.customization, 400) : undefined,
        quantity: qty,
        unit_price: unitPrice,
        subtotal: lineSubtotal,
        on_request: isOnRequest,
      });
    }

    if (authoritativeItems.length === 0) {
      return NextResponse.json({ error: 'Itens do pedido inválidos.' }, { status: 400 });
    }

    let validCoupon: any = null;
    if (couponCodeInput) {
      const { data: couponRow } = await dbClient
        .from('coupons')
        .select('code, discount_type, discount_value, min_purchase, active, valid_until')
        .eq('code', couponCodeInput)
        .maybeSingle();

      if (couponRow && couponRow.active) {
        const expired = couponRow.valid_until ? new Date(couponRow.valid_until) < new Date() : false;
        if (!expired && subtotal >= (couponRow.min_purchase || 0)) {
          validCoupon = couponRow;
        }
      }
    }

    const totals = calculateOrderTotals({
      subtotal,
      coupon: validCoupon,
      settings,
      deliveryMode,
      applyPixDiscount: paymentMethod === 'pix',
    });

    let referenceCode = `PED-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .substring(2, 5)
      .toUpperCase()}`;

    const { data: persisted, error: persistenceError } = await dbClient.rpc('am3d_create_order', {
      p_order: {
        idempotency_key: isValidUUID(body.idempotencyKey) ? body.idempotencyKey : crypto.randomUUID(),
        reference_code: referenceCode,
        customer_name: customerName,
        customer_whatsapp: customerWhatsapp,
        customer_email: customerEmail || null,
        cep: cep || null,
        city: city || null,
        items: authoritativeItems,
        subtotal: totals.subtotal,
        discount_amount: totals.couponDiscount,
        pix_discount_amount: totals.pixDiscountAmount,
        coupon_code: validCoupon?.code || null,
        delivery_mode: deliveryMode,
        shipping_cost: totals.shippingCost,
        total: hasOnRequest ? null : totals.total,
        notes: notes || null,
        status: 'iniciado pelo site',
      },
    });
    if (persistenceError || !persisted?.order_id) {
      if (persistenceError?.message === 'STORE_CLOSED') return NextResponse.json({ error: 'A loja foi desativada. Nenhum novo pedido foi registrado.', code: 'STORE_CLOSED' }, { status: 423 });
      const unavailable = persistenceError?.code === 'PGRST202' || persistenceError?.code === '42883';
      return NextResponse.json({ error: unavailable
        ? 'Registro de pedidos aguardando configuração. Entre em contato pelo WhatsApp.'
        : 'Não foi possível registrar o pedido. Atualize o carrinho e tente novamente.' }, { status: unavailable ? 503 : 409 });
    }
    const savedOrderId: string = persisted.order_id;
    referenceCode = persisted.reference_code || referenceCode;

    const message = buildOrderWhatsAppMessage({
      referenceCode,
      customerName,
      customerWhatsapp,
      cep,
      city,
      deliveryMode,
      items: authoritativeItems,
      subtotal: totals.subtotal,
      couponCode: validCoupon?.code || null,
      discountAmount: totals.couponDiscount,
      pixDiscountAmount: totals.pixDiscountAmount,
      shippingCost: totals.shippingCost,
      total: hasOnRequest ? null : totals.total,
      notes,
      originUrl: process.env.SITE_URL,
    });

    const whatsappUrl = buildWhatsAppLink(settings.whatsapp, message);

    return NextResponse.json({
      success: true,
      orderId: savedOrderId,
      referenceCode,
      totals: {
        ...totals,
        total: hasOnRequest ? null : totals.total,
        hasOnRequest,
      },
      couponApplied: validCoupon?.code || null,
      whatsappMessage: message,
      whatsappUrl,
    });
  } catch (error) {
    console.error('Error creating order:', error);
    return NextResponse.json(
      { error: 'Não foi possível registrar o pedido agora. Tente novamente.' },
      { status: 500 }
    );
  }
}
