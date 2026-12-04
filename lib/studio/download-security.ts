import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';

/** Trust only the single header explicitly overwritten by the hosting proxy. */
export function downloadVisitorHash(headers: Headers, now = new Date()): string | null {
  const secret = process.env.DOWNLOAD_HASH_SECRET;
  const header = process.env.DOWNLOAD_IP_HEADER?.trim().toLowerCase();
  if (!secret || secret.length < 32 || !header || !/^[a-z0-9-]+$/.test(header)) return null;
  const ip = headers.get(header)?.trim();
  if (!ip || !isIP(ip)) return null;
  return createHmac('sha256', secret).update(`${now.toISOString().slice(0, 10)}:${ip}`).digest('hex');
}

export function allowedStudioOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const configured = new URL(process.env.SITE_URL || request.url).origin;
    const production = ['https://am3dimpressoes.com.br', 'https://www.am3dimpressoes.com.br'];
    return (production.includes(configured) ? production : [configured]).includes(origin);
  } catch { return false; }
}
