import { NextResponse } from 'next/server';
import { BRAND_LOGO_URL } from '@/lib/constants';
export function GET(request: Request) {
  return NextResponse.redirect(new URL(BRAND_LOGO_URL, request.url), 308);
}
