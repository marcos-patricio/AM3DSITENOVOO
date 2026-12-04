import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServerClient } from '@supabase/ssr';
import { startFixture, fixtureEnv, modelId, fileId } from './fixtures/studio-supabase.mjs';

const fixture = await startFixture();
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3011'], { env: { ...process.env, ...fixtureEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
server.stdout.on('data', data => { output = (output + data).slice(-5000); });
server.stderr.on('data', data => { output = (output + data).slice(-5000); });
const base = fixtureEnv.SITE_URL;
try {
  let ready = false;
  for (let i = 0; i < 50; i++) { try { const r = await fetch(base); if (r.status === 200) { ready = true; break; } } catch {} await sleep(300); }
  assert.ok(ready, `Next did not start: ${output}`);
  if (process.argv.includes('--serve')) { console.log('Isolated preview ready: http://localhost:3011 (fixture data only, no production writes).'); await new Promise(() => {}); }
  const catalog = await fetch(`${base}/modelos-3d`);
  assert.equal(catalog.status, 200);
  const html = await catalog.text(); assert.match(html, /homologação local/); assert.doesNotMatch(html, /Rascunho protegido/);
  assert.match(html, /Content-Security-Policy|Modelos 3D/);
  assert.equal((await fetch(`${base}/modelos-3d/homologacao-local`)).status, 200);
  const draftPage = await fetch(`${base}/modelos-3d/rascunho-local`);
  const draftHtml = await draftPage.text();
  // Next's streamed loading boundary may already have sent HTTP 200 before notFound.
  assert.ok([200, 404].includes(draftPage.status));
  assert.doesNotMatch(draftHtml, /Rascunho protegido/);
  assert.match(draftHtml, /noindex/);
  assert.equal((await fetch(`${base}/api/studio/models/rascunho-local`)).status, 404);
  for (const [oldPath, target] of [['/modelos', '/modelos-3d'], ['/modelos/homologacao-local', '/modelos-3d/homologacao-local'], ['/admin/modelos', '/admin/studio']]) { const r = await fetch(base + oldPath, { redirect: 'manual' }); assert.equal(r.status, 308); assert.ok(r.headers.get('location')?.endsWith(target)); }
  for (const path of ['/', '/produtos', '/catalogo', '/categorias', '/carrinho', '/orcamento', '/contato', '/projetos', '/como-funciona', '/modelos-3d/personalizar', '/modelos-3d/personalizar/chaveiro-nfc', '/admin/login']) assert.equal((await fetch(base + path)).status, 200, path);
  assert.equal((await fetch(`${base}/api/admin/studio/overview`)).status, 401);
  assert.equal((await fetch(`${base}/admin/studio`, { redirect: 'manual' })).status, 307);
  assert.equal((await fetch(`${base}/admin/studio/${modelId}/preview`, { redirect: 'manual' })).status, 307);
  const download = headers => fetch(`${base}/api/studio/download`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base, ...headers }, body: JSON.stringify({ modelId, fileId }) });
  assert.equal((await download({})).status, 503, 'Untrusted/missing IP fails closed');
  assert.equal((await download({ 'x-real-ip': '203.0.113.12', origin: 'https://evil.invalid' })).status, 403);
  const response = await download({ 'x-real-ip': '203.0.113.12' }); assert.equal(response.status, 200);
  const result = await response.json(); assert.ok(result.signedUrl); assert.equal(result.fileName, 'homologacao.stl');
  const bytes = await fetch(result.signedUrl); assert.equal(bytes.status, 200); assert.equal((await bytes.arrayBuffer()).byteLength, 134);
  assert.equal((await download({ 'x-real-ip': '203.0.113.12' })).status, 200); assert.equal(fixture.tables.digital_models[0].downloads_count, 1);
  // Exercise the actual PKCE callback and middleware against the local auth fixture.
  const jar = new Map();
  const auth = createServerClient(fixtureEnv.NEXT_PUBLIC_SUPABASE_URL, fixtureEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, { cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: values => values.forEach(c => jar.set(c.name, c.value)),
  } });
  const { data: oauth } = await auth.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${base}/auth/callback?next=/admin/studio`, skipBrowserRedirect: true } });
  assert.equal(new URL(oauth.url).origin, fixtureEnv.NEXT_PUBLIC_SUPABASE_URL);
  const provider = await fetch(oauth.url, { redirect: 'manual' });
  const callbackUrl = provider.headers.get('location'); assert.equal(new URL(callbackUrl).origin, base);
  const cookieHeader = () => [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  const callback = await fetch(callbackUrl, { redirect: 'manual', headers: { cookie: cookieHeader() } });
  assert.equal(callback.status, 307); assert.equal(callback.headers.get('location'), `${base}/admin/studio`);
  for (const value of callback.headers.getSetCookie()) { const pair = value.split(';')[0]; const at = pair.indexOf('='); jar.set(pair.slice(0, at), pair.slice(at + 1)); }
  const admin = (path, options = {}) => fetch(`${base}${path}`, { ...options, headers: { cookie: cookieHeader(), ...options.headers } });
  assert.equal((await admin('/admin/studio')).status, 200);
  assert.equal((await admin(`/admin/studio/${modelId}/preview`)).status, 200);
  const overview = await admin('/api/admin/studio/overview'); assert.equal(overview.status, 200); assert.equal((await overview.json()).models.length, 2);
  const personalDownload = await admin('/api/studio/download', { method: 'POST', headers: { 'content-type': 'application/json', origin: base, 'x-real-ip': '203.0.113.12' }, body: JSON.stringify({ modelId, fileId }) }); assert.equal(personalDownload.status, 200);
  const library = await (await admin('/api/studio/library')).json(); assert.equal(library.downloads.length, 1); assert.equal(library.downloads[0].model_id, modelId);
  const created = await admin('/api/admin/studio/models', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Rascunho criado pelo teste HTTP', description: 'Somente ambiente isolado', active: false }) });
  assert.equal(created.status, 200); const createdModel = (await created.json()).model; assert.ok(createdModel.id); assert.equal(createdModel.active, false);
  const upload = new FormData(); upload.set('modelId', createdModel.id); upload.set('kind', 'digital_file');
  const stl = new Uint8Array(134); new DataView(stl.buffer).setUint32(80, 1, true); upload.set('file', new File([stl], 'HTTP-test.stl'));
  const uploaded = await admin('/api/admin/studio/files', { method: 'POST', body: upload }); assert.equal(uploaded.status, 200);
  const storedFile = (await uploaded.json()).file; assert.equal(storedFile.storage_bucket, 'digital-files');
  const photoIds = [];
  for (let index = 0; index < 2; index++) {
    const photo = new FormData(); photo.set('modelId', createdModel.id); photo.set('kind', 'cover_image');
    photo.set('file', new File([new Uint8Array([137,80,78,71,13,10,26,10])], `photo-${index}.png`, { type: 'image/png' }));
    const response = await admin('/api/admin/studio/files', { method: 'POST', body: photo }); assert.equal(response.status, 200);
    const saved = await response.json(); photoIds.push(saved.image.id); assert.equal(saved.url, `/api/studio/images/${saved.image.id}`);
  }
  const cover = await admin('/api/admin/studio/files', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: photoIds[1], kind: 'image', isCover: true }) }); assert.equal(cover.status, 200);
  assert.equal((await fetch(`${base}/api/studio/images/${photoIds[0]}`, { redirect: 'manual' })).status, 404, 'Draft photo is private');
  assert.equal((await admin(`/api/studio/images/${photoIds[0]}`, { redirect: 'manual' })).status, 307, 'Admin may inspect a draft photo');
  const category = await admin('/api/admin/studio/taxonomies', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Categoria de teste', type: 'category' }) }); assert.equal(category.status, 200);
  const publish = await admin('/api/admin/studio/models', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...createdModel, active: true, cover_image_url: 'stale-value', gallery_images: [] }) }); assert.equal(publish.status, 200);
  const published = (await publish.json()).model;
  assert.equal(published.cover_image_url, `/api/studio/images/${photoIds[1]}`, 'Metadata save cannot overwrite a freshly selected cover');
  assert.equal(published.gallery_images.length, 2, 'Metadata save cannot remove freshly uploaded photos');
  assert.equal((await fetch(`${base}/api/studio/models/${published.slug}`)).status, 200);
  assert.equal((await fetch(`${base}/api/studio/images/${photoIds[0]}`, { redirect: 'manual' })).status, 307);
  const renamed = await admin('/api/admin/studio/files', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: storedFile.id, kind: 'file', name: 'Arquivo renomeado' }) }); assert.equal(renamed.status, 200);
  assert.equal(fixture.tables.digital_model_files.find(f => f.id === storedFile.id).file_name, 'Arquivo renomeado.stl');
  const badImage = new FormData(); badImage.set('modelId', createdModel.id); badImage.set('kind', 'cover_image'); badImage.set('file', new File(['<svg/>'], 'bad.svg'));
  assert.equal((await admin('/api/admin/studio/files', { method: 'POST', body: badImage })).status, 400);
  const quote = new FormData(); quote.set('name', 'Pessoa do teste local'); quote.set('whatsapp', '47999999999'); quote.set('description', 'Somente homologação isolada de anexo.');
  quote.set('file', new File(['<html>not a pdf</html>'], 'invalid.pdf', { type: 'text/html' }));
  assert.equal((await fetch(`${base}/api/quotes`, { method: 'POST', body: quote, headers: { 'x-real-ip': '203.0.113.20' } })).status, 400);
  quote.set('file', new File(['%PDF-1.7\nLocal test'], 'test.pdf', { type: 'text/html' }));
  assert.equal((await fetch(`${base}/api/quotes`, { method: 'POST', body: quote, headers: { 'x-real-ip': '203.0.113.20' } })).status, 200);
  const deleted = await admin(`/api/admin/studio/models?id=${createdModel.id}`, { method: 'DELETE' }); assert.equal(deleted.status, 200);
  assert.equal(server.exitCode, null, 'Test must use the server it started, without a port conflict');
  console.log('HTTP integration passed: production Next server, public/draft pages, legacy redirects, existing routes, admin protection, trusted IP, signed download bytes and deduplication.');
} finally { server.kill(); await fixture.close(); }
