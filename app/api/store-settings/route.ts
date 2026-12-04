import { NextResponse } from 'next/server';
import { getPublicSettings } from '@/lib/public-data';
export const dynamic = 'force-dynamic';
export async function GET() {
  return NextResponse.json(await getPublicSettings(), { headers: { 'Cache-Control': 'no-store' } });
}
