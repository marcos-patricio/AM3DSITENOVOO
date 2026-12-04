import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://example.test', pretendToBeVisual: true });
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'HTMLInputElement']) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true });
globalThis.getComputedStyle = dom.window.getComputedStyle;
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
HTMLElement.prototype.setPointerCapture = () => {};
HTMLElement.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 });
const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { renderToStaticMarkup } = await import('react-dom/server');
const require = createRequire(import.meta.url);
const imageStub = 'data:text/javascript;base64,' + Buffer.from(`import React from ${JSON.stringify(pathToFileURL(require.resolve('react')).href)}; export default function Image({fill,unoptimized,sizes,...props}) {return React.createElement('img',props)}`).toString('base64');
const moduleUrl = (file) => {
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(source.replace(/from ['"]([^'"]+)['"]/g, (_, name) => `from ${JSON.stringify(name === 'next/image' ? imageStub : pathToFileURL(name === '@radix-ui/react-dialog' ? require.resolve(name).replace(/index\.js$/, 'index.mjs') : require.resolve(name)).href)}`)).toString('base64');
};
const Markdown = (await import(moduleUrl('components/studio/ModelMarkdown.tsx'))).default;
const markdown = '# Título\n\n## Seção\n\n**Negrito** e *itálico* 😀\nsegunda linha\n\nOutro parágrafo\n\n1. Um\n2. Dois\n\n- Item\n- Outro\n\n[Site](https://example.com)';
const html = renderToStaticMarkup(React.createElement(Markdown, null, markdown));
const formatted = new JSDOM(html).window.document;
assert.equal(formatted.querySelector('h1'), null);
assert.equal(formatted.querySelector('h3').textContent, 'Título');
assert.equal(formatted.querySelector('strong').textContent, 'Negrito');
assert.equal(formatted.querySelector('em').textContent, 'itálico');
assert.equal(formatted.querySelectorAll('ol li').length, 2);
assert.equal(formatted.querySelectorAll('ul li').length, 2);
assert.ok(formatted.body.textContent.includes('😀\nsegunda linha'));
assert.ok(formatted.querySelector('a').rel.includes('noopener'));
const unsafe = renderToStaticMarkup(React.createElement(Markdown, null, '<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[bad](javascript:alert%281%29)\n\n[data](data:text/html,test)\n\n![tracking](https://example.com/track)'));
assert.doesNotMatch(unsafe, /<script|<img|href="(?:javascript|data):|onerror=/i);
const plain = renderToStaticMarkup(React.createElement(Markdown, null, 'Linha 1\nLinha 2\n\nLinha 3'));
assert.ok(plain.includes('Linha 1\nLinha 2'));
assert.equal(new JSDOM(plain).window.document.querySelectorAll('p').length, 2);
console.log('Markdown: parágrafos, quebras, listas, títulos, links e bloqueio de HTML/XSS aprovados.');

const Gallery = (await import(moduleUrl('components/studio/ModelPhotoGallery.tsx'))).default;
const root = createRoot(document.getElementById('root'));
await React.act(async () => root.render(React.createElement(Gallery, { images: ['/a.jpg', '/b.jpg', '/c.jpg'], title: 'Modelo' })));
const button = name => [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === name);
const click = async node => { assert.ok(node); await React.act(async () => { node.focus(); node.click(); }); };
const key = async name => React.act(async () => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })); });
await click(button('Ampliar foto 2'));
assert.ok(document.querySelector('[role="dialog"]'));
assert.equal(document.querySelector('[aria-live="polite"]').textContent, '2/3');
const photo = () => document.querySelector('[role="dialog"] img');
assert.equal(photo().getAttribute('src'), '/b.jpg');
assert.ok(photo().className.includes('object-contain'));
await key('ArrowRight'); assert.equal(photo().getAttribute('src'), '/c.jpg');
await key('ArrowRight'); assert.equal(photo().getAttribute('src'), '/a.jpg');
await key('ArrowLeft'); assert.equal(photo().getAttribute('src'), '/c.jpg');
await click(button('Aumentar zoom')); assert.match(photo().style.transform, /scale\(1.5\)/);
await click(button('Restaurar imagem inteira')); assert.match(photo().style.transform, /scale\(1\)/);
const pointer = async (type, id, x, y) => React.act(async () => {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(event, { pointerId: { value: id }, pointerType: { value: 'touch' } });
  photo().parentElement.dispatchEvent(event);
});
await pointer('pointerdown', 1, 300, 300); await pointer('pointerdown', 2, 500, 300);
await pointer('pointermove', 2, 700, 300); assert.match(photo().style.transform, /scale\(2\)/);
await pointer('pointerup', 2, 700, 300); await pointer('pointerup', 1, 300, 300);
assert.equal(photo().getAttribute('src'), '/c.jpg', 'Pinch não deve trocar fotografia');
await click(button('Restaurar imagem inteira'));
await pointer('pointerdown', 1, 600, 300); await pointer('pointermove', 1, 300, 300); await pointer('pointerup', 1, 300, 300);
assert.equal(photo().getAttribute('src'), '/a.jpg', 'Swipe navega no celular');
await key('Escape');
assert.equal(document.querySelector('[role="dialog"]'), null);
assert.equal(button('Ampliar foto 1').getAttribute('aria-pressed'), 'true');
assert.equal(document.activeElement, button('Ampliar foto 2'), 'Foco volta ao acionador sem rolar a página');
assert.equal(document.body.style.overflow, '', 'Scroll liberado ao fechar');
await click(button('Ampliar foto 1 de Modelo')); await click(button('Fechar galeria'));
assert.equal(document.querySelector('[role="dialog"]'), null);
await React.act(async () => root.unmount());
console.log('Galeria: miniaturas, setas/teclado, zoom, pinch, swipe, Esc, fechamento e seleção preservada aprovados.');

// Exercise the real authenticated save handler with an isolated database double.
const exports = {};
let saved;
const response = (data, options = {}) => ({ status: options.status || 200, data });
const code = ts.transpileModule(fs.readFileSync('app/api/admin/studio/models/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const text = '\n\n  **Texto** 😀\nLinha 2\n\n- Item\n\n';
const body = { title: 'Teste', description: text, print_instructions: text, credits: text, license_text: text };
const dependencies = {
  '@/lib/request-body': { readBoundedJson: async () => body },
  'next/server': { NextResponse: { json: response } },
  '@/lib/supabase-server': { requireAdminUser: async () => ({ authorized: true, supabase: { from: table => ({ insert: payload => { if (table === 'digital_models') saved = payload; return { select: () => ({ single: async () => ({ data: payload, error: null }) }) }; } }) } }) },
  '@/lib/studio/server': { isUuid: () => false, slugifyStudio: () => 'teste' },
  '@/lib/studio/cad/generators/registry': { isSupportedGenerator: () => false },
};
vm.runInNewContext(code, { exports, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; } });
assert.equal((await exports.POST({})).status, 200);
for (const field of ['description', 'print_instructions', 'credits', 'license_text']) assert.equal(saved[field], text);
console.log('Salvamento: campos formatáveis preservados integralmente, incluindo linhas das extremidades.');
