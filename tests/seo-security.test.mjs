import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import sharp from 'sharp';

function load(file, dependencies = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText,
    { exports, require: name => { if (Object.hasOwn(dependencies, name)) return dependencies[name]; throw new Error(`Import inesperado: ${name}`); }, process, URL, Buffer, Request, Response, File, AbortSignal });
  return exports;
}
const seo = load('lib/seo.ts');
const payload = '</script><script>alert(1)</script>\u2028';
const serialized = seo.serializeJsonLd({ name: payload });
assert.ok(!serialized.includes('</script>'));
assert.equal(JSON.parse(serialized).name, payload);
assert.equal(new Set(seo.PUBLIC_PAGES.map(page => page.title)).size, seo.PUBLIC_PAGES.length);
assert.equal(new Set(seo.PUBLIC_PAGES.map(page => page.description)).size, seo.PUBLIC_PAGES.length);
const origin = load('lib/request-origin.ts');
const saved = process.env.SITE_URL;
process.env.SITE_URL = 'https://am3dimpressoes.com.br';
assert.equal(origin.isAllowedMutation(new Request('http://internal/api/orders', { method: 'POST', headers: { origin: 'https://evil.example' } })), false);
assert.equal(origin.isAllowedMutation(new Request('http://internal/api/orders', { method: 'POST', headers: { origin: 'https://am3dimpressoes.com.br' } })), true);
assert.equal(origin.isAllowedMutation(new Request('http://internal/api/orders', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' } })), false);
if (saved === undefined) delete process.env.SITE_URL; else process.env.SITE_URL = saved;
const media = load('lib/media-upload.ts', { 'server-only': {}, sharp });
await assert.rejects(() => media.preparePublicMedia(new File(['<svg onload="alert(1)"/>'], 'bad.svg')));
await assert.rejects(() => media.preparePublicMedia(new File(['<script>evil()</script>'], 'fake.png')));
const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#f97316' } }).png().toBuffer();
const webp = await media.preparePublicMedia(new File([png], 'photo.png'));
assert.equal(webp.contentType, 'image/webp');
assert.equal((await sharp(webp.data).metadata()).format, 'webp');
const bodies = load('lib/request-body.ts');
await assert.rejects(() => bodies.readBoundedForm(new Request('https://local/upload', { method: 'POST', body: 'x'.repeat(1025) }), 1024), /limite/);
console.log('SEO e segurança: JSON-LD contra XSS, metadados únicos, CSRF, mídia WebP e limite de upload aprovados.');
