// Isolated test service. Never imported by application code or connected to Supabase.
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';

export const fixtureEnv = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:45441',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-public-fixture-key',
  SUPABASE_SERVICE_ROLE_KEY: 'local-private-fixture-key',
  SITE_URL: 'http://localhost:3011',
  DOWNLOAD_HASH_SECRET: 'isolated-http-fixture-secret-not-a-real-credential',
  DOWNLOAD_IP_HEADER: 'x-real-ip',
};
export const modelId = 'b0000000-0000-4000-8000-000000000001';
export const fileId = 'b0000000-0000-4000-8000-000000000002';
export const imageId = 'b0000000-0000-4000-8000-000000000003';
export const draftId = 'b0000000-0000-4000-8000-000000000004';
const userId = 'b0000000-0000-4000-8000-000000000005';

function constants(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports });
  return exports;
}
export async function startFixture() {
  const controls = { settingsUnavailable: false };
  const user = { email_confirmed_at: new Date().toISOString(), id: userId, email: 'marcos.patricio1998@gmail.com', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'google' }, user_metadata: {}, identities: [], created_at: new Date().toISOString() };
  const jwtHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const jwtBody = Buffer.from(JSON.stringify({ ...user, sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  const token = `${jwtHeader}.${jwtBody}.${crypto.createHmac('sha256', 'isolated-fixture-only').update(`${jwtHeader}.${jwtBody}`).digest('base64url')}`;
  const tables = {
    digital_models: [{ id: modelId, slug: 'homologacao-local', title: 'Chaveiro — homologação local', description: 'Arquivo exclusivo dos testes locais. Nenhum dado será gravado na produção.', category_id: null, collection_id: null, license_id: null, tags: ['homologação'], cover_image_url: `/api/studio/images/${imageId}`, gallery_images: [`/api/studio/images/${imageId}`], is_free: true, price: 0, is_customizable: false, active: true, archived_demo: false, featured: false, is_new: true, downloads_count: 0, favorites_count: 0, sort_order: 0, author: 'AM3DBR — teste local', license_text: 'Somente homologação', nozzle_diameter_mm: 0.4, layer_height_mm: 0.2, supports_required: false, recommended_material: 'PLA', infill_percent: 20, created_at: new Date().toISOString() }, { id: draftId, slug: 'rascunho-local', title: 'Rascunho protegido', active: false, archived_demo: false, is_free: true, price: 0, downloads_count: 0 }],
    digital_model_files: [{ id: fileId, model_id: modelId, file_name: 'homologacao.stl', format: 'stl', storage_bucket: 'model3d-files', storage_path: 'fixture.stl', file_size_bytes: 134, version_label: 'v1.0', is_primary: true, is_previewable: true, position: 0, created_at: new Date().toISOString() }],
    digital_model_images: [{ id: imageId, model_id: modelId, storage_bucket: 'model3d-images', storage_path: 'fixture.png', file_name: 'Homologação local.png', file_size_bytes: 100, position: 0 }],
    studio_settings: [{ id: crypto.randomUUID(), ...constants('lib/studio/constants.ts').DEFAULT_STUDIO_SETTINGS }],
    store_settings: [{ ...constants('lib/constants.ts').DEFAULT_SITE_SETTINGS, id: '00000000-0000-0000-0000-000000000000', whatsapp: '5500000000000', default_kwh_cost: 0, default_profit_margin: 0, pix_key: '', pix_receiver_name: '', pix_receiver_city: '', store_name: 'AM3DBR — homologação local' }],
    model_generators: [
      { id: crypto.randomUUID(), slug: 'chaveiro-retangular', name: 'Chaveiro retangular', active: true, generator_type: 'rectangular_keychain', preview_image_url: '/images/studio/model-keychain-rect.svg', default_params: {}, sort_order: 0 },
      { id: crypto.randomUUID(), slug: 'chaveiro-logotipo', name: 'Chaveiro com logotipo', active: true, generator_type: 'logo_keychain', preview_image_url: '/images/studio/model-keychain-logo.svg', default_params: {}, sort_order: 1 },
      { id: crypto.randomUUID(), slug: 'chaveiro-nfc', name: 'Chaveiro NFC', active: true, generator_type: 'nfc_keychain', preview_image_url: '/images/studio/model-nfc-keychain.svg', default_params: {}, sort_order: 2 },
    ],
  };
  const seen = new Set();
  const requestCounts = {};
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, fixtureEnv.NEXT_PUBLIC_SUPABASE_URL);
      requestCounts[url.pathname] = (requestCounts[url.pathname] || 0) + 1;
      res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3011');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks);
      const json = () => { try { return JSON.parse(raw); } catch { return {}; } };
      const send = (body, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      if (url.pathname === '/auth/v1/authorize') {
        const redirect = new URL(url.searchParams.get('redirect_to'));
        if (redirect.origin !== fixtureEnv.SITE_URL) return send({ error: 'Invalid local redirect' }, 400);
        redirect.searchParams.set('code', 'isolated-local-code'); res.writeHead(302, { Location: redirect.href }).end(); return;
      }
      if (url.pathname === '/auth/v1/token') return send({ access_token: token, refresh_token: 'local-refresh-fixture', expires_in: 3600, token_type: 'bearer', user });
      if (url.pathname === '/auth/v1/user') return req.headers.authorization === `Bearer ${token}` ? send(user) : send({ msg: 'No session' }, 401);
      if (url.pathname.startsWith('/auth/')) return send({});
      if (url.pathname.startsWith('/storage/v1/object/sign/')) {
        const target = url.pathname.replace('/storage/v1', '');
        if (req.method === 'POST') return send({ signedURL: `${target}?token=isolated` });
        if (url.pathname.endsWith('.stl')) { const stl = Buffer.alloc(134); stl.writeUInt32LE(1, 80); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="homologacao.stl"' }).end(stl); return; }
        res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(fs.readFileSync('public/images/studio/model-keychain-rect.svg')); return;
      }
      if (url.pathname.startsWith('/storage/')) return send({ Key: url.pathname, Id: crypto.randomUUID() });
      if (url.pathname.startsWith('/rest/v1/rpc/')) {
        const rpc = url.pathname.split('/').at(-1), body = json();
        if (rpc === 'am3d_update_store_settings') {
          if (req.headers.authorization !== `Bearer ${token}` || user.email !== 'marcos.patricio1998@gmail.com') return send({code:'42501',message:'Administrator required'},403);
          Object.assign(tables.store_settings[0],body.p_patch);
          return send(tables.store_settings[0]);
        }
        if (rpc === 'studio_record_download' || rpc === 'studio_record_user_download') {
          if (!body.p_preview && !seen.has(`${body.p_file_id}:${body.p_visitor_hash}`)) { seen.add(`${body.p_file_id}:${body.p_visitor_hash}`); const file = tables.digital_model_files.find(f => f.id === body.p_file_id); const model = tables.digital_models.find(m => m.id === file?.model_id); if (model) model.downloads_count++; }
          if (body.p_user_id && !body.p_preview) {
            const f = tables.digital_model_files.find(f => f.id === body.p_file_id);
            const history = tables.digital_download_history ||= [];
            if (f && !history.some(h => h.user_id === body.p_user_id && h.file_id === f.id)) history.push({ id: crypto.randomUUID(), user_id: body.p_user_id, model_id: f.model_id, file_id: f.id, format: f.format, source: 'catalog', created_at: new Date().toISOString() });
          }
          return send(true);
        }
        if (rpc === 'studio_stats') return send({ total_models: tables.digital_models.length, published_models: tables.digital_models.filter(m => m.active).length, draft_models: tables.digital_models.filter(m => !m.active).length, total_downloads: seen.size, period_downloads: seen.size, storage_bytes: 234, ranking: [], daily: [] });
        if(rpc==='studio_save_project'){
          const row={id:body.p_id||crypto.randomUUID(),user_id:body.p_user_id,template_version_id:body.p_version_id,title:body.p_title,params:body.p_params};(tables.model_configurations||=[]).push(row);return send(row);
        }
        return send(true);
      }
      if (url.pathname.startsWith('/rest/v1/')) {
        const table = url.pathname.split('/').at(-1);
        if (table === 'store_settings' && controls.settingsUnavailable) return send({code:'down',message:'Isolated settings failure'},503);
        const all = tables[table] ||= [];
        const match = row => [...url.searchParams].every(([key, value]) => {
          if (['select', 'order', 'limit', 'offset'].includes(key)) return true;
          const [op, expected] = value.split('.', 2);
          if (key.startsWith('digital_models.')) { const m = tables.digital_models.find(m => m.id === row.model_id); return String(m?.[key.split('.')[1]]) === expected; }
          return op === 'eq' ? String(row[key]) === expected : op === 'neq' ? String(row[key]) !== expected : true;
        });
        let rows = all.filter(match);
        if (req.method === 'POST') { const body = json(); const added = (Array.isArray(body) ? body : [body]).map(row => ({ ...(table === 'digital_models' ? { archived_demo: false, downloads_count: 0, favorites_count: 0 } : {}), id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row })); all.push(...added); rows = added; }
        if (req.method === 'PATCH') { const body = json(); rows.forEach(row => Object.assign(row, body)); }
        if (req.method === 'DELETE') { tables[table] = all.filter(row => !rows.includes(row)); }
        rows = rows.slice(0, Number(url.searchParams.get('limit') || rows.length));
        const select = url.searchParams.get('select') || '';
        const enriched = rows.map(row => {
          if (table === 'digital_models') return { ...row, digital_categories: null, digital_collections: null, digital_licenses: null, digital_model_files: tables.digital_model_files.filter(f => f.model_id === row.id).map(f => ({ format: f.format })) };
          if (select.includes('digital_models')) return { ...row, digital_models: tables.digital_models.find(m => m.id === row.model_id) };
          return row;
        });
        if (req.headers.accept?.includes('application/vnd.pgrst.object+json')) return send(enriched[0] || null);
        return send(enriched);
      }
      send({ error: 'Local fixture route not implemented' }, 404);
    } catch { res.writeHead(500).end('{}'); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(45441, '127.0.0.1', resolve); });
  return { tables, requestCounts, user, controls, close: () => new Promise(resolve => server.close(resolve)) };
}
