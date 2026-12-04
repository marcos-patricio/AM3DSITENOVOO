import 'server-only';
import { cache } from 'react';
import { NextResponse } from 'next/server';
import { publicDatabase } from '@/lib/public-data';

/** Request-scoped only: orders must additionally lock/check the row in SQL. */
export const getStoreAvailability = cache(async () => {
  try {
    const { data, error } = await publicDatabase().from('store_settings').select('store_enabled').order('id').limit(1).maybeSingle();
    return { enabled: !error && data?.store_enabled === true, available: !error && typeof data?.store_enabled === 'boolean' };
  } catch { return { enabled: false, available: false }; }
});

export async function requireStoreOpen() {
  const state = await getStoreAvailability();
  if (state.enabled) return null;
  return NextResponse.json({ code: state.available ? 'STORE_CLOSED' : 'STORE_UNAVAILABLE',
    error: state.available ? 'A loja de produtos físicos está temporariamente desativada. O Studio continua disponível.' : 'Não foi possível verificar a disponibilidade da loja.' },
    { status: state.available ? 423 : 503, headers: { 'Cache-Control': 'private, no-store' } });
}
