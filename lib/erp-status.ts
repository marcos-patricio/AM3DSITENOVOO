const STATUS_LABELS = {
  draft: 'Rascunho', quoted: 'Orçamento', awaiting_payment: 'Aguardando pagamento',
  paid: 'Pago', in_production: 'Em produção', shipped: 'Enviado', completed: 'Concluído', cancelled: 'Cancelado',
} as const;
type SaleStatus = keyof typeof STATUS_LABELS;

// Read legacy labels without rewriting historical records or treating a quote
// or an unconfirmed WhatsApp request as a confirmed sale. Production/shipping
// states indicate confirmed sales, not proof that payment was received.
export function normalizeSaleStatus(value: unknown): SaleStatus | null {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s-]+/g, '_');
  if (Object.hasOwn(STATUS_LABELS, key)) return key as SaleStatus;
  const legacy: Record<string, SaleStatus> = {
    novo: 'draft', rascunho: 'draft', iniciado_pelo_site: 'draft', aguardando_confirmacao: 'draft',
    orcamento: 'quoted', confirmado: 'quoted', aguardando_pagamento: 'awaiting_payment',
    pago: 'paid', em_producao: 'in_production', pronto: 'in_production',
    enviado: 'shipped', entregue: 'completed', concluido: 'completed', finalizado: 'completed', cancelado: 'cancelled',
  };
  return legacy[key] || null;
}

export function getSaleStatusLabel(value: unknown): string {
  const status = normalizeSaleStatus(value);
  return status ? STATUS_LABELS[status] : typeof value === 'string' ? value : 'Sem status';
}

export function isRecognizedSale(sale: { sale_status?: unknown }): boolean {
  const status = normalizeSaleStatus(sale.sale_status);
  return status !== null && ['paid', 'in_production', 'shipped', 'completed'].includes(status);
}

export function getRecognizedRevenue(sale: { sale_status?: unknown; final_sale_price?: unknown; total_price?: unknown }): number {
  if (!isRecognizedSale(sale)) return 0;
  const amount = Number(sale.final_sale_price ?? sale.total_price);
  return Number.isFinite(amount) ? amount : 0;
}

export function buildLegacySaleFields(productName: string, totalPrice: number) {
  if (!productName.trim() || !Number.isFinite(totalPrice) || totalPrice < 0) throw new Error('Informe um produto e um valor de venda válido.');
  return { product_name: productName, total_price: totalPrice };
}
