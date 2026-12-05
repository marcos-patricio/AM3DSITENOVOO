import { safeAuthNext } from '@/lib/auth-redirect';

/** RedirectTo is an SDK-generated callback URL, never a network destination. */
export function emailRedirectNext(value: unknown, siteOrigin: string) {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.origin !== siteOrigin || url.pathname !== '/auth/callback') return undefined;
    return safeAuthNext(url.searchParams.get('next'));
  } catch { return undefined; }
}

export function emailConfirmationInput(token: unknown, type: unknown, next: unknown) {
  if (typeof token !== 'string' || !/^[a-f0-9]{40,128}$/i.test(token) || (type !== 'email' && type !== 'recovery')) return null;
  return { token_hash: token, type, next: type === 'recovery' ? '/conta?mode=password' : safeAuthNext(typeof next === 'string' ? next : null) } as const;
}
