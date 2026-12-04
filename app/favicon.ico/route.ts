import { NextResponse } from 'next/server';
export function GET(request: Request) {
  return NextResponse.redirect(new URL('/images/am3d-logo.svg', request.url), 308);
}
