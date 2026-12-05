import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, dependencies) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, { exports, require: name => dependencies[name] || new Proxy({}, { get: (_, key) => { if (key === '__esModule') return true; return () => { throw Error(`Dependência executada antes da autorização: ${name}.${String(key)}`); }; } }), Request, Response, URL, Headers, File, Buffer, console });
  return exports;
}
const json = (data, options) => Response.json(data, options);
const denied = { requireAdminUser: async () => ({ authorized: false, user: null, supabase: null }) };
let handlers = 0, routes = 0;
for (const file of fs.readdirSync('app/api/admin', { recursive: true }).filter(p => p.endsWith('route.ts'))) {
  if (file.replaceAll('\\', '/') === 'log-login/route.ts') continue; // Deliberately public, bounded failed-login logger.
  const api = load(path.join('app/api/admin', file), { '@/lib/supabase-server': denied, 'next/server': { NextResponse: { json } } });
  for (const [method, handle] of Object.entries(api)) {
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) continue;
    const response = await handle(new Request('https://example.test/api/admin/test', { method }));
    assert.ok([401, 403].includes(response.status), `${file}:${method} deve negar sem middleware`);
    handlers++;
  }
  routes++;
}
console.log(`Admin: ${handlers} handlers em ${routes} rotas negam acesso diretamente, antes de consultar o banco ou interpretar o corpo.`);

for (const [file, action, limit] of [
  ['app/api/studio/favorites/route.ts', 'favorite', 30],
  ['app/api/studio/entitlements/request/route.ts', 'entitlement-request', 10],
]) {
  let queried = false, parsed = false, limited = false;
  const api = load(file, {
    '@/lib/supabase-server': {
      createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) } }),
      createSupabaseAdminClient: () => { queried = true; throw Error('Limite deve vir antes do banco'); },
    },
    '@/lib/studio/mode': { digitalCommerceEnabled: async () => true },
    '@/lib/studio/user': { userRequestAllowed: (_req, userId, name, max) => { assert.equal(userId, 'owner'); assert.equal(name, action); assert.equal(max, limit); limited = true; return false; } },
    '@/lib/request-body': { readBoundedJson: () => { parsed = true; } },
    'next/server': { NextResponse: { json } },
  });
  const response = await api.POST(new Request('https://example.test/api/studio/test', { method: 'POST' }));
  assert.equal(response.status, 429); assert.equal(limited, true); assert.equal(queried, false); assert.equal(parsed, false);
}
console.log('Favoritos e liberações: limites por conta/rede aplicados antes de corpo, leitura e escrita.');

const logs = [];
const diagnosticsSource = ts.transpileModule(fs.readFileSync('lib/runtime-diagnostics.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const diagnostics = {};
vm.runInNewContext(diagnosticsSource, { exports: diagnostics, require: name => { assert.equal(name, 'server-only'); return {}; }, process: { version: 'v22.23.5', versions: { undici: '6.29.1', openssl: 'not-reported' }, env: { SUPABASE_SERVICE_ROLE_KEY: 'never-log-this' } }, console: { info: (...args) => logs.push(args) } });
diagnostics.logRuntimeVersions();
assert.equal(logs[0][0], '[AM3DBR runtime]');
assert.deepEqual(JSON.parse(logs[0][1]), { node: 'v22.23.5', undici: '6.29.1' });
assert.doesNotMatch(JSON.stringify(logs), /never-log-this|SUPABASE|openssl/);
const instrumentation = {};
const instrumentationSource = ts.transpileModule(fs.readFileSync('instrumentation.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
vm.runInNewContext(instrumentationSource, { exports: instrumentation, process: { env: { NEXT_RUNTIME: 'edge' } }, require: () => { throw Error('Edge não deve importar diagnóstico Node'); } });
await instrumentation.register();
console.log('Diagnóstico: somente Node/Undici nos logs privados; nenhum segredo, endpoint ou execução Edge.');
