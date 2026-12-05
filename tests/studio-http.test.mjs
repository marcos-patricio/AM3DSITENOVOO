import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServerClient } from '@supabase/ssr';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import { startFixture, fixtureEnv, modelId, fileId } from './fixtures/studio-supabase.mjs';

const fixture = await startFixture();
fixture.tables.products = [{ id: 'b0000000-0000-4000-8000-000000000099', name: 'Peça de homologação SSR', description: 'Descrição real do serviço isolado de testes, renderizada sem JavaScript.', price: 25, filters: [], active: true, featured: true, image_url: '/images/am3d-logo.webp', created_at: new Date().toISOString() }];
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3011'], { env: { ...process.env, ...fixtureEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
server.stdout.on('data', data => { output = (output + data).slice(-5000); });
server.stderr.on('data', data => { output = (output + data).slice(-5000); });
const base = fixtureEnv.SITE_URL;
try {
  let ready = false;
  for (let i = 0; i < 50; i++) { try { const r = await fetch(base); if (r.status === 200) { ready = true; break; } } catch {} await sleep(300); }
  assert.ok(ready, `Next did not start: ${output}`);
  assert.match(output, /\[AM3DBR runtime\] \{"node":"v[^"]+","undici":(?:"[^"]+"|null)\}/, 'Versões somente no log de inicialização do servidor');
  for (const file of fs.readdirSync('.next/static', { recursive: true }).filter(name => name.endsWith('.js'))) {
    assert.ok(!fs.readFileSync(path.join('.next/static', file), 'utf8').includes('[AM3DBR runtime]'), 'Diagnóstico privado não pode entrar no JavaScript público');
  }
  if (process.argv.includes('--serve')) { console.log('Isolated preview ready: http://localhost:3011 (fixture data only, no production writes).'); await new Promise(() => {}); }
  const requestsBeforeShortLink = { ...fixture.requestCounts };
  const shortLinkDestination = '/modelos-3d/chaveiro-suporte-de-celular-personalizavel-com-abridor-de-latas-com-e-sem-nfc';
  const tracking = '?utm_source=instagram&utm_medium=direct&utm_campaign=suporte%20celular&tag=a&tag=b&texto=a%2Bb%26c&empty=';
  for (const userAgent of ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram']) {
    for (const query of ['', tracking]) {
      const response = await fetch(`${base}/suportecelular${query}`, { redirect: 'manual', headers: { 'User-Agent': userAgent } });
      assert.equal(response.status, 307);
      const destination = new URL(response.headers.get('location'), base);
      assert.equal(destination.origin, new URL(base).origin);
      assert.equal(destination.pathname, shortLinkDestination);
      assert.deepEqual([...destination.searchParams], [...new URLSearchParams(query)]);
    }
  }
  for (const method of ['HEAD', 'POST']) {
    const response = await fetch(`${base}/suportecelular${tracking}`, { method, redirect: 'manual' });
    assert.equal(response.status, 307);
    const destination = new URL(response.headers.get('location'), base);
    assert.equal(destination.pathname, shortLinkDestination);
    assert.deepEqual([...destination.searchParams], [...new URLSearchParams(tracking)]);
  }
  assert.deepEqual(fixture.requestCounts, requestsBeforeShortLink, 'O link curto não deve consultar o Supabase nem registrar downloads');
  const otpBefore=fixture.requestCounts['/auth/v1/verify']||0;
  for(const ua of ['Desktop email scanner','Mozilla/5.0 (iPhone) Instagram']){
    const r=await fetch(base+'/auth/confirm?token_hash='+'a'.repeat(64)+'&type=email',{headers:{'User-Agent':ua}});
    assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('referrer-policy'),'no-referrer');
    const d=new JSDOM(await r.text()).window.document;assert.equal(d.querySelector('form').method,'post');assert.ok(d.querySelector('input[name="token_hash"]'));
  }
  assert.equal(fixture.requestCounts['/auth/v1/verify']||0,otpBefore,'GET/scanner cannot consume an OTP');
  const missingVerifier=await fetch(base+'/auth/callback?code=synthetic-secret',{redirect:'manual'});
  assert.match(missingVerifier.headers.get('location'),/error=pkce_missing/);
  assert.ok(!output.includes('synthetic-secret'),'Diagnostic must not contain the authorization code');
  const crossEmail=await fetch(base+'/auth/confirm/complete',{method:'POST',headers:{Origin:'https://evil.invalid','Content-Type':'application/x-www-form-urlencoded'},body:'type=email&token_hash='+'a'.repeat(64)});
  assert.equal(crossEmail.status,403);
  const catalog = await fetch(`${base}/modelos-3d`);
  assert.equal(catalog.status, 200);
  const html = await catalog.text(); assert.match(html, /homologação local/); assert.doesNotMatch(html, /Rascunho protegido/);
  assert.doesNotMatch(html,/downloads_count|download_count|total_downloads/,'No analytics in public HTML/RSC');
  for(const path of ['/','/api/studio/models','/api/studio/models/homologacao-local','/modelos-3d/homologacao-local'])assert.doesNotMatch(await(await fetch(base+path)).text(),/downloads_count|download_count|total_downloads/,path);
  assert.match(html, /Content-Security-Policy|Modelos 3D/);
  assert.equal((await fetch(`${base}/modelos-3d/homologacao-local`)).status, 200);
  assert.equal((await fetch(`${base}/conta`)).status,200);
  const emailLogo=await fetch(`${base}/images/am3d-email-logo.png`,{redirect:'manual',headers:{Accept:'image/avif,image/webp,image/*,*/*;q=0.8'}});
  assert.equal(emailLogo.status,200);
  assert.match(emailLogo.headers.get('content-type'),/^image\/png(?:;|$)/);
  assert.equal(emailLogo.headers.get('location'),null);
  assert.match(emailLogo.headers.get('cache-control'),/no-transform/);
  assert.match(emailLogo.headers.get('cdn-cache-control'),/no-transform/);
  const emailLogoMetadata=await sharp(Buffer.from(await emailLogo.arrayBuffer())).metadata();
  assert.equal(emailLogoMetadata.format,'png');assert.equal(emailLogoMetadata.hasAlpha,true);
  for(const path of ['/api/studio/assets','/api/studio/profile','/api/studio/projects','/api/admin/studio/templates','/api/admin/studio/users','/api/admin/studio/metrics','/api/admin/settings'])assert.equal((await fetch(base+path)).status,401,`private endpoint ${path}`);
  assert.equal((await fetch(`${base}/api/studio/templates/invalid`)).status,400);
  assert.equal((await fetch(`${base}/api/studio/template-source`,{method:'POST',headers:{Origin:'https://evil.invalid','Content-Type':'application/json'},body:JSON.stringify({versionId:modelId})})).status,403);
  const draftPage = await fetch(`${base}/modelos-3d/rascunho-local`);
  const draftHtml = await draftPage.text();
  // Next's streamed loading boundary may already have sent HTTP 200 before notFound.
  assert.ok([200, 404].includes(draftPage.status));
  assert.doesNotMatch(draftHtml, /Rascunho protegido/);
  assert.match(draftHtml, /noindex/);
  assert.equal((await fetch(`${base}/api/studio/models/rascunho-local`)).status, 404);
  for (const [oldPath, target] of [['/modelos', '/modelos-3d'], ['/modelos/homologacao-local', '/modelos-3d/homologacao-local'], ['/admin/modelos', '/admin/studio']]) { const r = await fetch(base + oldPath, { redirect: 'manual' }); assert.equal(r.status, oldPath.startsWith('/admin') ? 308 : 301); assert.ok(r.headers.get('location')?.endsWith(target)); }
  const robots = await (await fetch(base + '/robots.txt')).text();
  assert.ok(robots.includes('GPTBot') && robots.includes('Allow: /') && robots.includes('/sitemap.xml'));
  const sitemap = await (await fetch(base + '/sitemap.xml')).text();
  assert.ok(sitemap.includes('/modelos-3d/homologacao-local'));
  assert.ok(!sitemap.includes('/rascunho-local'));
  const titles = new Set(), descriptions = new Set();
  for (const path of ['/', '/produtos', '/produtos/b0000000-0000-4000-8000-000000000099', '/categorias', '/contato', '/orcamento', '/como-funciona', '/projetos', '/modelos-3d', '/modelos-3d/homologacao-local', '/modelos-3d/personalizar/chaveiro-nfc', '/politica-de-privacidade', '/termos-de-uso']) {
    const response = await fetch(base + path);
    const document = new JSDOM(await response.text()).window.document;
    assert.equal(document.querySelectorAll('h1').length, 1, `H1 único no HTML SSR: ${path}`);
    const title = document.title, description = document.querySelector('meta[name="description"]')?.content;
    assert.ok(title && description && !titles.has(title) && !descriptions.has(description), `Metadados únicos: ${path}`);
    titles.add(title); descriptions.add(description);
    assert.equal(document.querySelector('link[rel="canonical"]')?.href, base + path);
    assert.ok(!/noindex/i.test(document.querySelector('meta[name="robots"]')?.content || ''));
    for (const block of document.querySelectorAll('script[type="application/ld+json"]')) JSON.parse(block.textContent);
    for (const image of document.querySelectorAll('img')) assert.ok(image.hasAttribute('alt'), `ALT: ${path}`);
    if (path === '/contato') assert.ok(document.body.textContent.includes('5500000000000'), 'Contato real presente sem executar JavaScript');
    if (['/', '/produtos'].includes(path)) assert.ok(document.querySelector('main').textContent.includes('Peça de homologação SSR'), `Produto no conteúdo HTML sem executar JavaScript: ${path}`);
    if (['/politica-de-privacidade','/termos-de-uso'].includes(path)) {
      assert.equal(response.status,200,'Legal documents are public without any session');
      assert.equal(response.headers.get('location'),null);
      assert.ok(!/noindex/i.test(response.headers.get('x-robots-tag')||''));
      assert.ok(document.querySelector('article').textContent.includes('AM3DBR'));
      assert.ok(document.querySelector('main a[href^="https://wa.me/"]'),'Use the configured public contact, not a fictitious business email');
      for(const anchor of document.querySelectorAll('nav[aria-label="Nesta página"] a'))assert.ok(document.querySelector(anchor.getAttribute('href')),'Working section anchors');
    }
    for(const legalPath of ['/politica-de-privacidade','/termos-de-uso'])assert.ok(document.querySelector(`footer a[href="${legalPath}"]`),'Public footer links in server HTML');
  }
  const customizableIndex=await fetch(base+'/modelos-3d/personalizar',{redirect:'manual'});assert.ok([200,307].includes(customizableIndex.status));if(customizableIndex.status===307)assert.ok(customizableIndex.headers.get('location').endsWith('/modelos-3d?personalizaveis=1'));else assert.ok((await customizableIndex.text()).includes('/modelos-3d?personalizaveis=1'),'Streamed Next redirect retains the catalog filter');
  const denied = await fetch(base + '/api/quotes', { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' });
  assert.equal(denied.status, 403, 'CSRF antes de processar a solicitação');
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
  assert.equal(callback.status, 303); assert.equal(callback.headers.get('location'), `${base}/admin/studio`);
  for (const value of callback.headers.getSetCookie()) { const pair = value.split(';')[0]; const at = pair.indexOf('='); jar.set(pair.slice(0, at), pair.slice(at + 1)); }
  const admin = (path, options = {}) => fetch(`${base}${path}`, { ...options, headers: { cookie: cookieHeader(), ...options.headers } });
  assert.equal((await admin('/admin/studio')).status, 200);
  assert.equal((await admin(`/admin/studio/${modelId}/preview`)).status, 200);
  const overview = await admin('/api/admin/studio/overview'); assert.equal(overview.status, 200); assert.equal((await overview.json()).models.length, 2);
  // A visitor's scene never replaces the server-owned region or protected parameters.
  const designerVersion='b0000000-0000-4000-8000-000000000080',designerTemplate='b0000000-0000-4000-8000-000000000081';
  const designRegion={id:'design',name:'Design',plateId:'1',targetPartId:'base',replacePartIds:['old'],protectedPartIds:['base'],origin:[0,0,1],normal:[0,0,1],tangent:[1,0,0],polygon:[[-42,-6],[42,-6],[42,6],[-42,6]],marginMm:.4,maxWidthMm:83.2,maxHeightMm:11.2,minFeatureMm:.4,minReliefMm:.4,maxReliefMm:.4,minRotationDeg:0,maxRotationDeg:0,modes:['replace'],fonts:['DejaVuSans-Bold'],colors:['#D92332','#218048'],allowText:true,allowSvg:true,defaults:{widthMm:83.2,heightMm:11.2},designer:{version:1,maxElements:16,initialScene:{version:1,elements:[]}}};
  fixture.tables.digital_templates=[{id:designerTemplate,model_id:modelId,title:'Designer isolado',active:false,current_version_id:designerVersion}];
  fixture.tables.digital_template_versions=[{id:designerVersion,template_id:designerTemplate,regions:[designRegion],manifest:{}}];
  const designEdit={regionId:'design',mode:'replace',text:'',font:'DejaVuSans-Bold',widthMm:83.2,heightMm:11.2,offsetX:0,offsetY:0,rotationDeg:0,reliefMm:.4,color:'#D92332',letterSpacingMm:0,design:{version:1,elements:[{id:'text',kind:'text',label:'Texto',visible:true,x:0,y:0,widthMm:30,heightMm:6,rotationDeg:0,color:'#D92332',text:'Família Silva',font:'DejaVuSans-Bold'}]}};
  const saveDesign=edit=>admin('/api/studio/projects',{method:'POST',headers:{'content-type':'application/json',origin:base},body:JSON.stringify({title:'Designer HTTP',templateVersionId:designerVersion,edits:[edit]})});
  const savedDesign=await saveDesign(designEdit);assert.equal(savedDesign.status,200);assert.equal((await savedDesign.json()).project.params.edits[0].design.elements[0].text,'Família Silva');
  const beforeRejected=fixture.requestCounts['/rest/v1/rpc/studio_save_project'];
  const maliciousSvg={id:'svg',kind:'svg',label:'Logo',visible:false,x:0,y:0,widthMm:5,heightMm:5,rotationDeg:0,color:'#D92332',svgContent:'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'};
  for(const invalid of [{...designEdit,reliefMm:.6},{...designEdit,targetPartId:'forged'},{...designEdit,design:{version:1,elements:[{id:'forged',kind:'original',label:'Base',visible:true,partId:'base'}]}},{...designEdit,design:{version:1,elements:[maliciousSvg]}}])assert.equal((await saveDesign(invalid)).status,400,'Invalid scenes fail before persistence');
  assert.equal(fixture.requestCounts['/rest/v1/rpc/studio_save_project'],beforeRejected);
  fixture.tables.digital_templates=[];fixture.tables.digital_template_versions=[];fixture.tables.model_configurations=[];
  const personalDownload = await admin('/api/studio/download', { method: 'POST', headers: { 'content-type': 'application/json', origin: base, 'x-real-ip': '203.0.113.12' }, body: JSON.stringify({ modelId, fileId }) }); assert.equal(personalDownload.status, 200);
  const library = await (await admin('/api/studio/library')).json(); assert.equal(Object.hasOwn(library,'downloads'),false);
  assert.equal(fixture.tables.digital_download_history.length,1,'Private history continues recording normally');
  const adminOverview=await(await admin('/api/admin/studio/overview')).json();assert.equal(adminOverview.models.find(m=>m.id===modelId).downloads_count,1);assert.equal(adminOverview.stats.total_downloads,1);
  fixture.tables.digital_favorites=[{id:'b0000000-0000-4000-8000-000000000090',model_id:modelId,user_id:fixture.user.id}];
  fixture.tables.digital_entitlements=[{id:'b0000000-0000-4000-8000-000000000091',model_id:modelId,user_id:fixture.user.id,status:'active'}];
  const originalEmail=fixture.user.email;fixture.user.email='visitor@example.com';
  try{
   for(const path of ['/api/studio/models','/api/studio/models/homologacao-local','/api/studio/favorites','/api/studio/library','/modelos-3d','/modelos-3d/homologacao-local']){const result=await admin(path);assert.equal(result.status,200,path);assert.doesNotMatch(await result.text(),/downloads_count|download_count|total_downloads/,`Signed-in visitor: ${path}`);}
   const hiddenHistory=await(await admin('/api/studio/library')).json();assert.equal(Object.hasOwn(hiddenHistory,'downloads'),false);assert.equal(hiddenHistory.favorites.length,1);assert.equal(hiddenHistory.entitlements.length,1);
   assert.equal((await admin('/api/admin/studio/overview')).status,403,'An authenticated ordinary account is forbidden by the admin middleware');
  }finally{fixture.user.email=originalEmail;fixture.tables.digital_favorites=[];fixture.tables.digital_entitlements=[];}
  const created = await admin('/api/admin/studio/models', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Rascunho criado pelo teste HTTP', description: 'Somente ambiente isolado', active: false }) });
  assert.equal(created.status, 200); const createdModel = (await created.json()).model; assert.ok(createdModel.id); assert.equal(createdModel.active, false);
  const upload = new FormData(); upload.set('modelId', createdModel.id); upload.set('kind', 'digital_file');
  const stl = new Uint8Array(134); new DataView(stl.buffer).setUint32(80, 1, true); upload.set('file', new File([stl], 'HTTP-test.stl'));
  const uploaded = await admin('/api/admin/studio/files', { method: 'POST', body: upload }); assert.equal(uploaded.status, 200);
  const storedFile = (await uploaded.json()).file; assert.equal(storedFile.storage_bucket, 'digital-files');
  const photoIds = [];
  const photoBytes = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#f97316' } }).png().toBuffer();
  for (let index = 0; index < 2; index++) {
    const photo = new FormData(); photo.set('modelId', createdModel.id); photo.set('kind', 'cover_image');
    photo.set('file', new File([photoBytes], `photo-${index}.png`, { type: 'image/png' }));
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
  // The same valid cookie jar survives navigation, reload and a simulated expiry.
  for(const path of ['/conta','/modelos-3d/biblioteca','/modelos-3d/favoritos','/conta']) {
    const r=await admin(path);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/private.*no-store/);
    if(path==='/conta')assert.ok((await r.text()).includes(fixture.user.email));
  }
  const sessionCookie=[...jar.keys()].find(n=>/^sb-.*-auth-token$/.test(n));assert.ok(sessionCookie);
  const stale=JSON.parse(Buffer.from(jar.get(sessionCookie).slice('base64-'.length),'base64url').toString());
  stale.expires_at=Math.floor(Date.now()/1000)-60;jar.set(sessionCookie,'base64-'+Buffer.from(JSON.stringify(stale)).toString('base64url'));
  const beforeRefresh=fixture.requestCounts['/auth/v1/token']||0;
  const refreshed=await admin('/conta');assert.equal(refreshed.status,200);assert.ok(refreshed.headers.getSetCookie().some(c=>c.startsWith(sessionCookie+'=')));
  for(const value of refreshed.headers.getSetCookie()){const pair=value.split(';')[0],at=pair.indexOf('=');jar.set(pair.slice(0,at),pair.slice(at+1));}
  assert.ok(fixture.requestCounts['/auth/v1/token']>beforeRefresh);
  assert.equal((await admin('/api/auth/session')).status,200);
  const settingsApi=await admin('/api/admin/settings');assert.equal(settingsApi.status,200);
  const creditsAttempt=await admin('/api/admin/studio/generators',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'settings',credits_enabled:true})});assert.equal(creditsAttempt.status,409);
  fixture.tables.digital_models.find(m=>m.id===modelId).original_download_allowed=false;
  assert.equal((await admin('/api/studio/download',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId,fileId})})).status,403);
  fixture.tables.digital_models.find(m=>m.id===modelId).original_download_allowed=true;
  const mode=enabled=>admin('/api/admin/settings',{method:'PATCH',headers:{'content-type':'application/json',origin:base},body:JSON.stringify({store_enabled:enabled})});
  const openHome=new JSDOM(await(await fetch(base)).text()).window.document;
  assert.ok(openHome.querySelector('nav[aria-label="Atalhos rápidos"] a[href="/produtos"]'));
  const productReads=fixture.requestCounts['/rest/v1/products']||0;
  assert.equal((await mode(false)).status,200);
  const studioHome=new JSDOM(await (await fetch(base)).text()).window.document;
  const shortcuts=studioHome.querySelector('nav[aria-label="Atalhos rápidos"]');assert.ok(shortcuts,'Same mobile home is preserved');
  assert.deepEqual([...shortcuts.querySelectorAll('a')].map(a=>a.textContent),['Modelos 3D','Personalizar','WhatsApp','Orçamento Rápido','Contato']);
  assert.equal(shortcuts.querySelector('a').className,openHome.querySelector('nav[aria-label="Atalhos rápidos"] a').className,'Same large button styling');
  assert.equal(studioHome.querySelector('main h2').textContent,openHome.querySelector('main h2').textContent,'Same desktop hero');
  assert.ok(!studioHome.querySelector('main').textContent.includes('Sua próxima criação começa aqui'));
  assert.ok(!studioHome.querySelector('main').textContent.includes('Peça de homologação SSR'));
  assert.equal(fixture.requestCounts['/rest/v1/products']||0,productReads,'Closed home does not query physical products');
  assert.ok(studioHome.querySelector('input[aria-label="Pesquisar modelos 3D"]'));
  assert.ok(studioHome.querySelector('button[aria-label="Entrar ou criar conta"]'));
  assert.deepEqual([...studioHome.querySelectorAll('nav[aria-label="Navegação principal mobile"] a')].map(a=>a.textContent),['Início','Explorar','Personalizar','Perfil']);
  assert.equal(studioHome.querySelector('a[href="/produtos"]'),null);assert.equal(studioHome.querySelector('button[aria-label^="Abrir carrinho"]'),null);
  for(const path of ['/produtos','/produtos/qualquer-produto','/catalogo','/categorias','/carrinho','/checkout']){
    const r=await fetch(base+path,{redirect:'manual'});assert.ok([301,307].includes(r.status));if(r.status===307)assert.ok(r.headers.get('location').endsWith('/modelos-3d'));
  }
  const contactQuote=await fetch(base+'/orcamento');assert.equal(contactQuote.status,200);
  const quotePage=new JSDOM(await contactQuote.text()).window.document;
  assert.ok(quotePage.querySelector('main a[href^="https://wa.me/"]'));
  assert.equal(quotePage.querySelector('main form'),null,'Institutional quote does not submit commercial requests');
  assert.equal(quotePage.querySelector('main input[type="file"]'),null);
  for(const [path,method]of [['/api/cart','GET'],['/api/cart','PUT'],['/api/orders','POST'],['/api/coupons/validate','POST'],['/api/quotes','POST']])assert.equal((await fetch(base+path,{method,headers:{origin:base}})).status,423);
  assert.equal((await fetch(base+'/api/studio/models')).status,200);assert.equal((await admin('/api/studio/library')).status,200);
  const closedSitemap=await(await fetch(base+'/sitemap.xml')).text();assert.ok(!closedSitemap.includes('/produtos'));assert.ok(closedSitemap.includes('/modelos-3d/homologacao-local'));assert.ok(closedSitemap.includes('/orcamento'));
  for(const path of ['/politica-de-privacidade','/termos-de-uso']){
    assert.ok(closedSitemap.includes(path),'Legal URLs remain discoverable with the store disabled');
    const r=await fetch(base+path,{redirect:'manual',headers:{'User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram'}});
    assert.equal(r.status,200,'Mobile/embedded browser can read legal pages without login');
    const doc=new JSDOM(await r.text()).window.document;
    assert.ok(doc.querySelector('footer a[href="/politica-de-privacidade"]'));
    assert.ok(doc.querySelector('footer a[href="/termos-de-uso"]'));
  }
  assert.equal((await mode(true)).status,200);assert.equal((await fetch(base+'/produtos')).status,200);assert.equal(fixture.tables.products[0].active,true);
  const reopenedHome=new JSDOM(await(await fetch(base)).text()).window.document;
  assert.ok(reopenedHome.querySelector('nav[aria-label="Atalhos rápidos"] a[href="/produtos"]'));
  assert.ok(reopenedHome.querySelector('button[aria-label^="Abrir carrinho"]'));
  assert.ok(reopenedHome.querySelector('main').textContent.includes('Peça de homologação SSR'));
  fixture.controls.settingsUnavailable=true;
  assert.equal((await fetch(base+'/api/orders',{method:'POST',headers:{origin:base}})).status,503);
  assert.equal((await fetch(base+'/api/studio/models')).status,200);
  for(const path of ['/politica-de-privacidade','/termos-de-uso']){
    const r=await fetch(base+path);assert.equal(r.status,200,'Legal document survives unavailable settings');
    const doc=new JSDOM(await r.text()).window.document;assert.equal(doc.querySelectorAll('h1').length,1);assert.ok(doc.querySelector('article a[href="/contato"]'));
  }
  fixture.controls.settingsUnavailable=false;
  // A public visitor with misleading metadata still has no administrator access.
  fixture.user.email='visitor@example.com';fixture.user.user_metadata={role:'admin',is_admin:true};
  const forbidden=await admin('/admin/studio',{redirect:'manual'});assert.equal(forbidden.status,307);assert.ok(forbidden.headers.get('location').includes('/conta?error=admin_forbidden'));
  const publicProfile=await(await admin('/api/auth/session')).json();assert.equal(publicProfile.isAdmin,false);
  const accountAfterDenial=await admin('/conta');assert.equal(accountAfterDenial.status,200);assert.ok((await accountAfterDenial.text()).includes('visitor@example.com'));
  assert.equal((await admin('/api/admin/settings')).status,403);
  await auth.auth.signOut();assert.equal((await admin('/api/auth/session')).status,401);
  assert.equal(server.exitCode, null, 'Test must use the server it started, without a port conflict');
  console.log('HTTP integration passed: production Next server, public/draft pages, legacy redirects, existing routes, admin protection, trusted IP, signed download bytes and deduplication.');
} finally { server.kill(); await fixture.close(); }
