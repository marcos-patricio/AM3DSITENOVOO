/** Only same-origin paths; never trust a return destination from the browser. */
export function safeAuthNext(value: string | null | undefined, fallback = '/modelos-3d/biblioteca'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u0020]/.test(value)) return fallback;
  try {
    const parsed = new URL(value, 'https://return.invalid');
    if (parsed.origin !== 'https://return.invalid' || /^\/auth(?:\/|$)/i.test(decodeURIComponent(parsed.pathname)) || /%(?:2f|5c|0[0-9a-f]|1[0-9a-f])/i.test(parsed.pathname)) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch { return fallback; }
}

export function accountHref(next: string, mode: 'login' | 'signup' = 'login') {
  return `/conta?mode=${mode}&next=${encodeURIComponent(safeAuthNext(next))}`;
}
