import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import net from 'node:net';
import ts from 'typescript';

execFileSync(process.execPath, ['tests/model-presentation.test.mjs'], { stdio: 'inherit' });

function load(file, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: name => { if (!(name in dependencies)) throw Error(`Unexpected import: ${name}`); return dependencies[name]; }, process, URL, Headers, Request, Response, File, Buffer, Uint8Array, DataView, TextDecoder, console }, { filename: file });
  return exports;
}

const env = { ...process.env };
process.env.SITE_URL = 'https://am3dimpressoes.com.br';
process.env.DOWNLOAD_IP_HEADER = 'x-real-ip';
process.env.DOWNLOAD_HASH_SECRET = 'isolated-test-secret-'.repeat(3);
const requestBodies = load('lib/request-body.ts');
const security = load('lib/studio/download-security.ts', { 'node:crypto': crypto, 'node:net': net });
const first = security.downloadVisitorHash(new Headers({ 'x-real-ip': '203.0.113.12' }), new Date('2026-12-03'));
assert.match(first, /^[a-f0-9]{64}$/);
assert.notEqual(first, security.downloadVisitorHash(new Headers({ 'x-real-ip': '203.0.113.12' }), new Date('2026-12-04')));
for (const value of ['', '1.1.1.1, 2.2.2.2', 'bad-ip', '999.1.1.1']) assert.equal(security.downloadVisitorHash(new Headers({ 'x-real-ip': value })), null);
assert.equal(security.downloadVisitorHash(new Headers({ 'x-forwarded-for': '1.1.1.1' })), null);

const modelId = 'a0000000-0000-4000-8000-000000000001';
const fileId = 'a0000000-0000-4000-8000-000000000002';
const zipId = 'a0000000-0000-4000-8000-000000000003';
const model = { id: modelId, title: 'Fixture local', active: true, archived_demo: false, is_free: true, price: 0 };
const files = [{ id: fileId, model_id: modelId, file_name: 'Fixture.stl', storage_bucket: 'model3d-files', storage_path: `${modelId}/file.stl`, format: 'stl', is_primary: true }, { id: zipId, model_id: modelId, file_name: 'Fixture.zip', storage_bucket: 'digital-files', storage_path: `${modelId}/file.zip`, format: 'zip' }];
let permitted = true, recorded = true, rpcError = null, signedBucket, rpcArgs;
const db = {
  from(table) {
    const filters = [];
    const chain = {
      select() { return chain; }, eq(key, value) { filters.push([key, value]); return chain; }, order() { return chain; }, limit() { return chain; },
      maybeSingle() { return Promise.resolve({ data: filters.every(([key, value]) => model[key] === value) ? model : null, error: null }); },
      then(resolve) { resolve({ data: table === 'digital_model_files' ? files.filter(f => filters.every(([key, value]) => f[key] === value)) : [], error: null }); },
    };
    return chain;
  },
  storage: { from(bucket) { signedBucket = bucket; return { createSignedUrl: async () => ({ data: { signedUrl: 'https://storage.invalid/signed-test' }, error: null }) }; } },
  rpc: async (_name, args) => { rpcArgs = args; return { data: recorded, error: rpcError }; },
};
const { POST } = load('app/api/studio/download/route.ts', {
  'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
  '@/lib/supabase-server': { createSupabaseAdminClient: () => db, createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) },
  '@/lib/studio/server': { isUuid: v => /^[a-f0-9-]{36}$/i.test(v), checkUserEntitlement: async () => permitted },
  '@/lib/studio/download-security': security,
  '@/lib/request-body': requestBodies,
});
function request(body = {}, headers = {}) { return POST(new Request('https://am3dimpressoes.com.br/api/studio/download', { method: 'POST', headers: { origin: 'https://am3dimpressoes.com.br', 'x-real-ip': '203.0.113.12', 'content-type': 'application/json', ...headers }, body: JSON.stringify({ modelId, ...body }) })); }
assert.equal((await request()).status, 200, 'Free anonymous download requires no user');
assert.equal(signedBucket, 'model3d-files', 'Imported objects keep their original private bucket');
assert.match(rpcArgs.p_visitor_hash, /^[a-f0-9]{64}$/);
assert.equal(JSON.stringify(rpcArgs).includes('203.0.113.12'), false);
assert.equal((await request({}, { origin: 'https://evil.invalid' })).status, 403);
assert.equal((await request({}, { 'x-real-ip': '' })).status, 503);
assert.equal((await request({ fileId: 'invalid' })).status, 400);
assert.equal((await request({ fileId: 'a0000000-0000-4000-8000-000000000099' })).status, 404);
model.active = false;
assert.equal((await request()).status, 404, 'Drafts cannot be downloaded');
model.active = true;
permitted = false;
assert.equal((await request({ previewOnly: true })).status, 403, 'Preview cannot bypass entitlement');
permitted = true;
recorded = false;
assert.equal((await request()).status, 429, 'No URL is returned when the persistent budget is exhausted');
recorded = true;
assert.equal((await request({ previewOnly: true, fileId })).status, 200);
assert.equal(rpcArgs.p_preview, true, 'Preview still goes through the persistent budget');
assert.equal((await request({ mode: 'bundle' })).status, 200);
assert.equal(signedBucket, 'digital-files', 'Bundle uses an uploaded ZIP rather than server-side compression');
rpcError = { code: 'PGRST202' };
assert.equal((await request()).status, 503, 'Missing migration fails closed');

await assert.rejects(requestBodies.readBoundedJson(new Request('https://local.test', { method: 'POST', body: JSON.stringify({ value: 'x'.repeat(9000) }) }), 8192), /limite/);
const { validateUpload } = load('lib/studio/upload-validation.ts');
await assert.rejects(validateUpload(new File(['<svg onload="alert(1)"/>'], 'test.svg'), true), /Formato/);
await assert.rejects(validateUpload(new File(['not png'], 'test.png'), true), /conteúdo/);
await assert.rejects(validateUpload(new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'test.png'), true), /limite/);
await assert.rejects(validateUpload(new File(['not zip'], 'test.zip'), false), /inválido/);
const stl = new Uint8Array(134); new DataView(stl.buffer).setUint32(80, 1, true);
assert.equal(await validateUpload(new File([stl], 'part.stl'), false), 'stl');
assert.equal(await validateUpload(new File([new Uint8Array([137,80,78,71,13,10,26,10])], 'part.png'), true), 'png');

for (const name of ['SITE_URL', 'DOWNLOAD_IP_HEADER', 'DOWNLOAD_HASH_SECRET']) { if (env[name] === undefined) delete process.env[name]; else process.env[name] = env[name]; }
console.log('Studio tests passed: anonymous downloads, private legacy objects, origins, rotating hashes, drafts, entitlement, rate failures, ZIP, previews, upload signatures and limits.');

execFileSync(process.execPath, ['tests/auth-email.test.mjs'], { stdio: 'inherit' });
