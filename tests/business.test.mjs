import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import ts from 'typescript';

function load(file, dependencies = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, {
    exports, require: name => {
      if(name==='@/lib/auth-callback') return load('lib/auth-callback.ts',{'server-only':{},'@supabase/ssr':{},'next/headers':{},'next/server':{}});
      if (!(name in dependencies)) throw new Error(`Unexpected dependency ${name}`);
      return dependencies[name];
    }, process, URL, crypto, console, Buffer, Request, Response, Headers,
    setInterval: () => ({ unref() {} }),
  }, { filename: file });
  return exports;
}

const requestBodies = load('lib/request-body.ts');
const security = load('lib/security.ts');
const erp = load('lib/erp-status.ts');
const ledger = [
  { sale_status: 'draft', final_sale_price: 200 },
  { sale_status: 'cancelled', final_sale_price: 300 },
  { sale_status: 'quoted', final_sale_price: 100 },
  { sale_status: 'awaiting_payment', final_sale_price: 700 },
  { sale_status: 'confirmado', final_sale_price: 900 },
  { sale_status: 'paid', final_sale_price: 100 },
  { sale_status: 'in_production', final_sale_price: 80 },
  { sale_status: 'shipped', final_sale_price: 60 },
  { sale_status: 'completed', final_sale_price: 40 },
  { sale_status: 'unexpected', final_sale_price: 999 },
];
assert.equal(ledger.reduce((total, sale) => total + erp.getRecognizedRevenue(sale), 0), 280, 'Drafts, quotes, unpaid requests and cancelled sales must not inflate confirmed sales');
assert.equal(erp.normalizeSaleStatus('confirmado'), 'quoted', 'Confirmation alone must never imply payment');
assert.equal(erp.getRecognizedRevenue({ sale_status: 'pago', final_sale_price: null, total_price: 75 }), 75, 'Historical real prices remain usable');
assert.equal(erp.getRecognizedRevenue({ sale_status: 'paid', final_sale_price: 0, total_price: 75 }), 0, 'A real zero price must not be replaced by a legacy value');
const compatibility = erp.buildLegacySaleFields('Peça personalizada', 123.45);
assert.equal(compatibility.product_name, 'Peça personalizada');
assert.equal(compatibility.total_price, 123.45);
assert.throws(() => erp.buildLegacySaleFields('Peça', Infinity));
assert.throws(() => erp.buildLegacySaleFields('', 123.45));
const originalHeader = process.env.DOWNLOAD_IP_HEADER;
process.env.DOWNLOAD_IP_HEADER = 'x-real-ip';
assert.equal(security.getClientIp(new Request('https://site.test', { headers: {
  'x-real-ip': '203.0.113.12', 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2',
} })), '203.0.113.12');
for (const badIp of ['999.1.1.1', '1.1.1.1, 2.2.2.2', 'abc', '::nope']) {
  assert.equal(security.getClientIp(new Request('https://site.test', { headers: { 'x-real-ip': badIp } })), 'unknown');
}
assert.equal(security.getClientIp(new Request('https://site.test', { headers: { 'x-real-ip': '2001:db8::1' } })), '2001:db8::1');
delete process.env.DOWNLOAD_IP_HEADER;
assert.equal(security.getClientIp(new Request('https://site.test', { headers: { 'x-forwarded-for': '1.1.1.1' } })), 'unknown');
assert.equal(security.checkRateLimit('test', 1).allowed, true);
assert.equal(security.checkRateLimit('test', 1).allowed, false);
if (originalHeader === undefined) delete process.env.DOWNLOAD_IP_HEADER;
else process.env.DOWNLOAD_IP_HEADER = originalHeader;

const productId = '11111111-1111-4111-8111-111111111111';
let rpcCalls = 0;
let rpcError = null;
let receivedOrder;
const db = {
  from(table) {
    const result = table === 'products'
      ? { data: [{ id: productId, name: 'Produto real', active: true, price: 25, in_stock: true, made_to_order: false, stock_quantity: 3, sizes: [] }], error: null }
      : { data: { whatsapp: '5547999999999' }, error: null };
    const chain = { order() { return chain; }, limit() { return chain; }, select() { return chain; }, in() { return chain; }, eq() { return chain; }, maybeSingle() { return Promise.resolve(result); }, then(resolve) { resolve(result); } };
    return chain;
  },
  async rpc(name, args) {
    assert.equal(name, 'am3d_create_order');
    rpcCalls++;
    receivedOrder = args.p_order;
    return { data: rpcError ? null : { order_id: productId, reference_code: 'PED-PERSISTED' }, error: rpcError };
  },
};
const pricing = load('lib/pricing.ts');
const { POST } = load('app/api/orders/route.ts', {
  'next/server': { NextResponse: { json: (body, options) => ({ status: options?.status || 200, body }) } },
  '@/lib/supabase-server': { createSupabaseAdminClient: () => db },
  '@/lib/request-body': requestBodies, '@/lib/security': security, '@/lib/pricing': pricing,
  '@/lib/whatsapp': { buildOrderWhatsAppMessage: () => 'Pedido', buildWhatsAppLink: () => 'https://wa.me/test' },
  '@/lib/constants': { DEFAULT_SITE_SETTINGS: {} },
  '@/lib/store-mode': { requireStoreOpen: async () => null },
});
function order(items) {
  return POST(new Request('https://site.test/api/orders', { method: 'POST', body: JSON.stringify({
    customerName: 'Pessoa', customerWhatsapp: '(47) 99999-9999', deliveryMode: 'retirada', items,
    idempotencyKey: productId,
  }) }));
}
assert.equal((await order([{ product_id: productId, quantity: 2 }, { product_id: productId, quantity: 2 }])).status, 400);
assert.equal(rpcCalls, 0, 'Aggregate stock must be checked before persistence');
assert.equal((await order([{ product_id: productId, quantity: -1 }])).status, 400);
assert.equal((await order([{ product_id: productId, quantity: 1, variationId: 'unknown' }])).status, 400);
rpcError = { code: 'PGRST202' };
assert.equal((await order([{ product_id: productId, quantity: 1 }])).status, 503, 'Missing migration must not report success');
rpcError = { code: 'P0001' };
assert.equal((await order([{ product_id: productId, quantity: 1 }])).status, 409, 'Database rejection must not report success');
rpcError = null;
const success = await order([{ product_id: productId, quantity: 2, price: 0.01 }]);
assert.equal(success.status, 200);
assert.equal(success.body.referenceCode, 'PED-PERSISTED');
assert.equal(receivedOrder.subtotal, 50, 'Client price must never determine checkout totals');
assert.equal(receivedOrder.idempotency_key, productId);
assert.equal(receivedOrder.customer_whatsapp, '47999999999');

let statusCalls = 0;
let statusFailure = false;
const { PATCH } = load('app/api/admin/orders/route.ts', {
  'next/server': { NextResponse: { json: (body, options) => ({ status: options?.status || 200, body }) } },
  '@/lib/security': security,
  '@/lib/supabase-server': { requireAdminUser: async () => ({ authorized: true, supabase: {
    async rpc(name, args) {
      statusCalls++;
      assert.equal(name, 'am3d_update_order_status', 'Status/ERP/stock must change through the atomic RPC');
      assert.equal(args.p_order_id, productId);
      assert.equal(args.p_status, 'confirmado');
      return statusFailure ? { data: null, error: { code: 'P0001' } } : { data: { id: productId, status: 'confirmado' }, error: null };
    },
  } }) },
});
const updateStatus = status => PATCH(new Request('https://site.test/api/admin/orders', { method: 'PATCH', body: JSON.stringify({ id: productId, status }) }));
assert.equal((await updateStatus('paid')).status, 400, 'An admin order status must not assert payment');
assert.equal(statusCalls, 0);
statusFailure = true;
assert.equal((await updateStatus('confirmado')).status, 503);
statusFailure = false;
assert.equal((await updateStatus('confirmado')).body.order.status, 'confirmado');

const previousSiteUrl = process.env.SITE_URL;
const previousMode = process.env.NODE_ENV;
try {
  process.env.NODE_ENV = 'production';
  process.env.SITE_URL = 'https://am3d.example';
  const { GET: callback } = load('app/auth/callback/route.ts', {
    '@/lib/auth-callback': load('lib/auth-callback.ts', { 'server-only': {}, '@supabase/ssr': {}, 'next/headers': {}, 'next/server': {} }),
    '@supabase/ssr': { createServerClient() { throw new Error('No auth code should be exchanged'); } },
    'next/headers': { cookies() { throw new Error('No cookies should be read'); } },
    'next/server': { NextResponse: {
      redirect: url => ({ url, cookies: {set(){}}, headers: new Headers() }), json: (body, options) => ({ status: options?.status || 200, body, headers: new Headers() }),
    } },
    '@/lib/supabase-server': { createSupabaseAdminClient: () => null },
    '@/lib/auth-redirect': load('lib/auth-redirect.ts'),
  });
  const redirected = await callback(new Request('https://internal.test/auth/callback', {
    headers: { 'x-forwarded-host': 'attacker.example', 'x-forwarded-proto': 'http' },
  }));
  assert.equal(new URL(redirected.url).origin, 'https://am3d.example', 'Callback must never trust forwarded host');
  process.env.SITE_URL = 'http://attacker.example';
  assert.equal((await callback(new Request('http://internal.test/auth/callback'))).status, 503);
  process.env.SITE_URL = 'http://localhost:3011';
  assert.equal(new URL((await callback(new Request('http://localhost:3011/auth/callback'))).url).origin, 'http://localhost:3011');
  delete process.env.SITE_URL;
  assert.equal((await callback(new Request('https://internal.test/auth/callback'))).status, 503);
} finally {
  if (previousSiteUrl === undefined) delete process.env.SITE_URL; else process.env.SITE_URL = previousSiteUrl;
  if (previousMode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousMode;
}
// Refreshes may set multiple session-cookie chunks; recreating NextResponse must retain all.
function cookieStore() {
  const values = new Map();
  return { get: name => values.has(name) ? { value: values.get(name).value } : undefined,
    set: (cookie, value) => { const c = typeof cookie === 'string' ? { name: cookie, value } : cookie; values.set(c.name, c); },
    delete: cookie => values.delete(typeof cookie === 'string' ? cookie : cookie.name),
    getAll: () => [...values.values()] };
}
const { middleware: refreshMiddleware } = load('middleware.ts', {
  '@/lib/request-origin': load('lib/request-origin.ts'),
  '@/lib/store-mode-paths': load('lib/store-mode-paths.ts'),
  '@supabase/ssr': { createServerClient: (_url, _key, options) => ({ auth: { getUser: async () => {
    options.cookies.setAll([{name:'session.0', value:'chunk-a', options:{httpOnly:true}},{name:'session.1',value:'chunk-b',options:{httpOnly:true}}], {});
    return { data: { user: { email_confirmed_at: '2026-01-01', email: process.env.ADMIN_EMAIL || process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'marcos.patricio1998@gmail.com' } } };
  } } }) },
  'next/server': { NextResponse: { next: () => ({ cookies: cookieStore(), headers: new Headers() }) } },
});
const refreshed = await refreshMiddleware({ headers: new Headers(), cookies: cookieStore(), nextUrl: { pathname: '/admin/studio' }, url: 'https://am3d.example/admin/studio' });
assert.equal(refreshed.cookies.getAll().length, 2, 'Every refreshed cookie chunk must reach the browser');
assert.equal(refreshed.cookies.get('session.0').value, 'chunk-a');
assert.equal(refreshed.cookies.get('session.1').value, 'chunk-b');
console.log('Business tests passed: real confirmed sales, legacy sales fields, trusted proxy, rate limit, aggregate stock, authoritative pricing, persistence failures, idempotency, atomic ERP status, OAuth origin.');
