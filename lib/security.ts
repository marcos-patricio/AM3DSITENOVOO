/**
 * AM3D Security Hardening Utilities
 * Provides:
 * - In-Memory sliding-window rate limiting
 * - Strict input sanitization (Anti-XSS, Anti-Injection)
 * - Data Privacy Masking (LGPD: CPF, Email, Phone)
 * - Validation helpers
 */

// 1. Sliding Window In-Memory Rate Limiter
interface RateLimitRecord {
  timestamps: number[];
}

const rateLimitMap = new Map<string, RateLimitRecord>();
const MAX_RATE_LIMIT_KEYS = 10000;

// Clean up stale rate limit entries every 5 minutes
if (typeof setInterval !== 'undefined') {
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of rateLimitMap.entries()) {
      // Remove timestamps older than 10 minutes
      record.timestamps = record.timestamps.filter(ts => now - ts < 600000);
      if (record.timestamps.length === 0) {
        rateLimitMap.delete(key);
      }
    }
  }, 300000);
  (cleanupTimer as unknown as { unref?: () => void }).unref?.();
}

/**
 * Checks if a key (e.g. `ip:endpoint`) has exceeded the allowed rate limit.
 * @param key Unique identifier (IP + Action)
 * @param maxRequests Maximum requests allowed within windowMs
 * @param windowMs Time window in milliseconds
 * @returns { allowed: boolean, remaining: number, resetMs: number }
 */
export function checkRateLimit(
  key: string,
  maxRequests: number = 20,
  windowMs: number = 60000
): { allowed: boolean; remaining: number; resetMs: number } {
  const now = Date.now();
  let record = rateLimitMap.get(key);

  if (!record) {
    if (rateLimitMap.size >= MAX_RATE_LIMIT_KEYS) {
      for (const [entryKey, entry] of rateLimitMap) {
        if (entry.timestamps.every(ts => now - ts >= 600000)) rateLimitMap.delete(entryKey);
      }
      if (rateLimitMap.size >= MAX_RATE_LIMIT_KEYS) return { allowed: false, remaining: 0, resetMs: windowMs };
    }
    record = { timestamps: [] };
    rateLimitMap.set(key, record);
  }

  // Filter timestamps within the current window
  record.timestamps = record.timestamps.filter(ts => now - ts < windowMs);

  if (record.timestamps.length >= maxRequests) {
    const oldest = record.timestamps[0];
    const resetMs = Math.max(0, windowMs - (now - oldest));
    return {
      allowed: false,
      remaining: 0,
      resetMs,
    };
  }

  record.timestamps.push(now);
  return {
    allowed: true,
    remaining: maxRequests - record.timestamps.length,
    resetMs: windowMs,
  };
}

// 2. Input Sanitization Helpers (Anti-XSS, Anti-Injection)

// Linear plain-text extraction. Nested/unclosed delimiters cannot reconstruct
// another tag, and hostile runs of '<' do not cause regex backtracking.
// Callers must still use React/context-appropriate escaping when rendering.
function boundedPlainText(input:string,maxLen:number,codeOnly=false):string {
  if(!Number.isFinite(maxLen)||maxLen<=0)return '';
  const limit=Math.floor(maxLen),output:string[]=[];
  let insideTag=false,length=0;
  for(const character of input){
    if(character==='<'){insideTag=true;continue;}
    if(character==='>'){insideTag=false;continue;}
    if(insideTag||/[\x00-\x1F\x7F]/.test(character))continue;
    const candidate=codeOnly?character.toUpperCase().replace(/[^A-Z0-9_-]/g,''):character;
    if(!candidate||(!length&&!candidate.trim()))continue;
    const chunk=candidate.slice(0,limit-length);output.push(chunk);length+=chunk.length;
    if(length>=limit)break;
  }
  return output.join('').trim();
}

/** Converts input to bounded plain text without HTML or control characters. */
export function sanitizeInput(input: unknown, maxLen: number = 255): string {
  return typeof input==='string'?boundedPlainText(input,maxLen):'';
}

/**
 * Sanitizes alphanumeric codes (such as coupons, slugs, codes).
 * Allows only letters, numbers, hyphens and underscores.
 */
export function sanitizeAlphaNumeric(input: unknown, maxLen: number = 40): string {
  return typeof input==='string'?boundedPlainText(input,maxLen,true):'';
}

/**
 * Validates UUID v4 format to prevent invalid or SQL-injectable ID queries.
 */
export function isValidUUID(id: unknown): boolean {
  if (typeof id !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

// 3. Data Privacy Masking (LGPD Compliance)

/**
 * Masks CPF: 123.456.789-00 -> 123.***.***-00
 */
export function maskCPF(cpf: string | null | undefined): string {
  if (!cpf) return '';
  const clean = cpf.replace(/\D/g, '');
  if (clean.length !== 11) return cpf;
  return `${clean.slice(0, 3)}.***.***-${clean.slice(9, 11)}`;
}

/**
 * Masks Email: marcos.patricio@gmail.com -> m***@gmail.com
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email || !email.includes('@')) return '';
  const [user, domain] = email.split('@');
  if (user.length <= 2) return `${user[0]}***@${domain}`;
  return `${user.slice(0, 2)}***${user.slice(-1)}@${domain}`;
}

/**
 * Masks Phone: (47) 99123-4567 -> (47) 9****-**67
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const clean = phone.replace(/\D/g, '');
  if (clean.length < 10) return phone;
  const ddd = clean.slice(0, 2);
  const end = clean.slice(-2);
  return `(${ddd}) 9****-**${end}`;
}

/**
 * Validates Email format and length
 */
export function isValidEmail(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 120;
}

/**
 * Validates Coupon request payload without external dependencies
 */
export function validateCouponPayload(body: any): { valid: boolean; code: string; cartTotal: number; error?: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, code: '', cartTotal: 0, error: 'Payload inválido.' };
  }
  const rawCode = typeof body.code === 'string' ? body.code.trim() : '';
  if (!rawCode || rawCode.length > 40) {
    return { valid: false, code: '', cartTotal: 0, error: 'Código de cupom inválido.' };
  }
  const cleanCode = sanitizeAlphaNumeric(rawCode);
  if (!cleanCode) {
    return { valid: false, code: '', cartTotal: 0, error: 'Código de cupom inválido.' };
  }
  const cartTotal = typeof body.cartTotal === 'number' && Number.isFinite(body.cartTotal) && body.cartTotal >= 0
    ? body.cartTotal
    : 0;
  return { valid: true, code: cleanCode, cartTotal };
}

/**
 * Validates Log Login request payload without external dependencies
 */
export function validateLogLoginPayload(body: any): { valid: boolean; email: string; success: boolean; clientIp?: string; error?: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, email: '', success: false, error: 'Invalid payload' };
  }
  if (!isValidEmail(body.email)) {
    return { valid: false, email: '', success: false, error: 'Invalid email' };
  }
  const success = Boolean(body.success);
  const clientIp = typeof body.clientIp === 'string' ? sanitizeInput(body.clientIp, 45) : undefined;
  return { valid: true, email: sanitizeInput(body.email, 120), success, clientIp };
}

/**
 * Extracts and sanitizes client IP from request headers.
 */
export function getClientIp(req: Request): string {
  // Only trust the header explicitly overwritten by the hosting reverse proxy.
  // A missing/invalid header shares a conservative bucket; never trust a fallback
  // forwarded header that a visitor can supply to bypass the limiter.
  const header = process.env.DOWNLOAD_IP_HEADER?.trim().toLowerCase();
  if (!header || !/^[a-z0-9-]+$/.test(header)) return 'unknown';
  const rawIp = req.headers.get(header)?.trim() || '';
  if (!rawIp || rawIp.length > 45 || rawIp.includes(',')) return 'unknown';
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(rawIp)) {
    return rawIp.split('.').every(part => Number(part) <= 255) ? rawIp.split('.').map(Number).join('.') : 'unknown';
  }
  if (rawIp.includes(':') && /^[0-9a-f:.]+$/i.test(rawIp)) {
    try { return new URL(`http://[${rawIp}]/`).hostname.slice(1, -1); } catch { return 'unknown'; }
  }
  return 'unknown';
}
