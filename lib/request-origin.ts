/** CSRF defense for browser mutations. Non-browser clients may omit Origin. */
export function isAllowedMutation(request: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const site = new URL(process.env.SITE_URL || request.url).origin;
    const production = ['https://am3dimpressoes.com.br', 'https://www.am3dimpressoes.com.br'];
    return (production.includes(site) ? production : [site]).includes(origin);
  } catch { return false; }
}
