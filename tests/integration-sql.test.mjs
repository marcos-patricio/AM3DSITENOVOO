import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migration = await fs.readFile(new URL('../supabase/migrations/202612030002_integracao_novo_site.sql', import.meta.url), 'utf8');
const migrationV2 = await fs.readFile(new URL('../supabase/migrations/202612040001_am3d_studio_v2.sql', import.meta.url), 'utf8');
const migrationMode = await fs.readFile(new URL('../supabase/migrations/202612040002_store_mode_auth.sql', import.meta.url), 'utf8');
const migrationCustomization = await fs.readFile(new URL('../supabase/migrations/202612040003_model_customization_credits.sql', import.meta.url), 'utf8');
const migrationDownloadPrivacy = await fs.readFile(new URL('../supabase/migrations/202612040004_private_download_statistics.sql', import.meta.url), 'utf8');
const id = (n) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const model = id(1), draft = id(2), file = id(3), image = id(4), product = id(5), cat = id(6), image2 = id(7);
const hash = 'a'.repeat(64);

test('download statistics: column grants, RLS, views and definer RPCs remain admin-only without resetting counts',async()=>{
 const db=new PGlite();try{
  await fixture(db);await db.exec(migration);
  await db.exec("CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}'::jsonb); CREATE TABLE IF NOT EXISTS public.login_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text,success boolean,ip_address text,user_agent text,created_at timestamptz DEFAULT now());");
  await db.exec(migrationV2);await db.exec(migrationMode);await db.exec(migrationCustomization);
  const visitor=id(601);await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[visitor,'visitor@example.com']);
  await db.query('SELECT public.studio_record_user_download($1,$2,false,$3)',[file,'b'.repeat(64),visitor]);
  await db.exec(`GRANT SELECT ON public.model3d_models,public.model3d_download_events TO anon,authenticated;
   GRANT SELECT(downloads_count) ON public.digital_models TO PUBLIC;
   CREATE VIEW public.test_safe_models AS SELECT id,title FROM public.digital_models;
   CREATE VIEW public.test_count_view AS SELECT id,downloads_count AS amount FROM public.digital_models;
   CREATE VIEW public.test_nested_count AS SELECT * FROM public.test_count_view;
   CREATE VIEW public.test_event_view AS SELECT count(*) AS amount FROM public.digital_download_history;
   GRANT SELECT ON public.test_safe_models,public.test_count_view,public.test_nested_count,public.test_event_view TO anon,authenticated;
   CREATE FUNCTION public.test_count_rpc() RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$ SELECT sum(downloads_count)::bigint FROM public.digital_models $$;
   CREATE FUNCTION public.test_count_wrapper() RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$ SELECT public.test_count_rpc() $$;
  `);
  const before=(await db.query('SELECT id,downloads_count FROM public.digital_models ORDER BY id')).rows;
  const events=(await db.query('SELECT count(*)::integer AS n FROM public.digital_download_history')).rows[0].n;
  const statsBefore=(await db.query('SELECT public.studio_stats(null,null) AS stats')).rows[0].stats;
  const functionBefore=(await db.query("SELECT pg_get_functiondef('public.studio_record_download(uuid,text,boolean)'::regprocedure) AS body")).rows[0].body;
  await db.exec(migrationDownloadPrivacy);await db.exec(migrationDownloadPrivacy);
  assert.deepEqual((await db.query('SELECT id,downloads_count FROM public.digital_models ORDER BY id')).rows,before);
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM public.digital_download_history')).rows[0].n,events);
  assert.deepEqual((await db.query('SELECT public.studio_stats(null,null) AS stats')).rows[0].stats,statsBefore,'Administrative totals and rankings are preserved');
  assert.equal((await db.query("SELECT pg_get_functiondef('public.studio_record_download(uuid,text,boolean)'::regprocedure) AS body")).rows[0].body,functionBefore);
  for(const role of ['anon','authenticated']){
   await db.exec(`SET ROLE ${role}; SET request.jwt.claims='{"sub":"${visitor}","email":"visitor@example.com"}'`);
   assert.ok((await db.query('SELECT id,title,original_download_allowed FROM public.digital_models')).rows.length);
   assert.ok((await db.query('SELECT id,title FROM public.test_safe_models')).rows.length);
   for(const sql of ['SELECT downloads_count FROM public.digital_models','SELECT * FROM public.digital_models','SELECT row_to_json(m) FROM public.digital_models m','SELECT id FROM public.digital_models ORDER BY downloads_count','SELECT download_count FROM public.model3d_models','SELECT * FROM public.test_count_view','SELECT * FROM public.test_nested_count','SELECT public.test_count_rpc()','SELECT public.test_count_wrapper()','SELECT public.studio_stats(null,null)'])await assert.rejects(db.query(sql),/permission denied/i,`${role}: ${sql}`);
   if(role==='anon')await assert.rejects(db.query('SELECT * FROM public.digital_download_history'),/permission denied/i);
   else {assert.equal((await db.query('SELECT * FROM public.digital_download_history')).rows.length,0);assert.equal((await db.query('SELECT * FROM public.model3d_download_events')).rows.length,0);assert.equal(Number((await db.query('SELECT * FROM public.test_event_view')).rows[0].amount),0);}
   await db.exec('RESET ROLE');
  }
  await db.exec(`SET ROLE authenticated; SET request.jwt.claims='{"sub":"${id(602)}","email":"marcos.patricio1998@gmail.com"}'`);
  assert.equal((await db.query('SELECT * FROM public.digital_download_history')).rows.length,events);
  await db.exec('RESET ROLE; SET ROLE service_role');
  const count=Number((await db.query('SELECT downloads_count FROM public.digital_models WHERE id=$1',[model])).rows[0].downloads_count);
  await db.query('SELECT public.studio_record_user_download($1,$2,false,$3)',[file,'c'.repeat(64),visitor]);
  assert.equal(Number((await db.query('SELECT downloads_count FROM public.digital_models WHERE id=$1',[model])).rows[0].downloads_count),count+1);
  assert.ok((await db.query('SELECT public.studio_stats(null,null) AS stats')).rows[0].stats.total_downloads>0);
 }finally{await db.close();}
});

test('model customization complement preserves data, denies credits activation and keeps owner/admin RLS',async()=>{
 const db=new PGlite();try{
  await fixture(db);await db.exec(migration);
  await db.exec("CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}'::jsonb); CREATE TABLE IF NOT EXISTS public.login_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text,success boolean,ip_address text,user_agent text,created_at timestamptz DEFAULT now());");
  await db.exec(migrationV2);await db.exec(migrationMode);await db.exec(migrationCustomization);
  assert.equal((await db.query('SELECT original_download_allowed FROM public.digital_models WHERE id=$1',[model])).rows[0].original_download_allowed,true);
  assert.equal((await db.query('SELECT credits_enabled FROM public.studio_settings LIMIT 1')).rows[0].credits_enabled,false);
  await db.query('UPDATE public.digital_models SET original_download_allowed=false WHERE id=$1',[model]);await db.exec(migrationCustomization);
  assert.equal((await db.query('SELECT original_download_allowed FROM public.digital_models WHERE id=$1',[model])).rows[0].original_download_allowed,false);
  await assert.rejects(db.exec('UPDATE public.studio_settings SET credits_enabled=true'),/studio_credits_not_available/);
  await db.exec("SET ROLE anon");await assert.rejects(db.query('UPDATE public.studio_settings SET credits_enabled=false RETURNING id'),/permission denied|row-level security/i);
  await db.exec('RESET ROLE');assert.equal((await db.query('SELECT store_enabled FROM public.store_settings LIMIT 1')).rows[0].store_enabled,true);
  await db.exec(await fs.readFile(new URL('../supabase/diagnostics/model_customization_credits_readonly.sql',import.meta.url),'utf8'));
 }finally{await db.close();}
});

async function fixture(db) {
  // Isolated approximation of the supported legacy schema, including old NOT NULL
  // columns and the ERP status CHECK which previously broke public checkout.
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT auth.jwt()->>'email'='marcos.patricio1998@gmail.com' $$;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE POLICY legacy_open_storage ON storage.objects FOR ALL USING(true) WITH CHECK(true);
    GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated,service_role;
    GRANT ALL ON storage.objects TO anon,authenticated,service_role;
    CREATE TABLE public.categories(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text,active boolean DEFAULT true);
    CREATE TABLE public.products(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text,active boolean DEFAULT true,price numeric);
    CREATE TABLE public.customers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,email text);
    CREATE TABLE public.sales(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),customer_id uuid REFERENCES public.customers(id),
      product_id uuid REFERENCES public.products(id),product_name text NOT NULL,total_price numeric NOT NULL,
      sale_status text CHECK(sale_status IN('draft','quoted','awaiting_payment','paid','in_production','shipped','completed','cancelled')));
    CREATE TABLE public.store_settings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),store_name text,pickup_address text);
    INSERT INTO public.store_settings(store_name,pickup_address) VALUES('Real store','Original address');
    CREATE TABLE public.model3d_categories(id uuid PRIMARY KEY,name text,slug text UNIQUE);
    CREATE TABLE public.model3d_models(id uuid PRIMARY KEY,name text,slug text UNIQUE,description text,status text,
      category_id uuid,material text,nozzle text,layer_height text,supports text,print_notes text,author text,credits text,
      license text,license_url text,download_count bigint,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
    CREATE TABLE public.model3d_files(id uuid PRIMARY KEY,model_id uuid,path text,name text,format text,size_bytes bigint,position integer);
    CREATE TABLE public.model3d_images(id uuid PRIMARY KEY,model_id uuid,path text,name text,size_bytes bigint,position integer);
    CREATE TABLE public.model3d_download_events(id bigint PRIMARY KEY,model_id uuid,file_id uuid,file_key uuid,
      visitor_hash text,day date,created_at timestamptz DEFAULT now());
    INSERT INTO public.model3d_categories VALUES('${cat}','Real category','real-category');
    INSERT INTO public.model3d_models(id,name,slug,description,status,category_id,material,nozzle,layer_height,supports,
      print_notes,author,credits,license,license_url,download_count) VALUES
      ('${model}','Real model','real-model','A real description','published','${cat}','PETG','0.4 mm','0.2 mm','No',
       'Original instructions','Original author','Original credits','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/',1),
      ('${draft}','Private draft','private-draft','Draft description','draft',null,'','','','','','','','','',0);
    INSERT INTO public.model3d_files VALUES('${file}','${model}','${model}/${file}.stl','Real.stl','stl',100,0);
    INSERT INTO public.model3d_images VALUES('${image}','${model}','${model}/${image}.jpg','Cover.jpg',90,0),
      ('${image2}','${model}','${model}/${image2}.jpg','Second.jpg',80,1);
    INSERT INTO public.model3d_download_events(id,model_id,file_id,file_key,visitor_hash,day)
      VALUES(1,'${model}','${file}','${file}','${hash}',(now() AT TIME ZONE 'UTC')::date);
    INSERT INTO storage.buckets VALUES('images','images',true,null,null),('unrelated','unrelated',true,null,null);
    INSERT INTO storage.objects(bucket_id,name) VALUES('unrelated','untouched.jpg'),('digital-files','secret.stl'),('studio-images','draft.jpg');
  `);
}

test('complementary migration in isolated PostgreSQL, no production access', async (t) => {
  const db = new PGlite();
  const query = async (sql, params = []) => (await db.query(sql, params)).rows;
  const one = async (sql, params = []) => (await query(sql, params))[0];
  const role = async (name, admin = false) => {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claims',$1,false)", [JSON.stringify(name === 'anon' ? {} : { sub: id(99), email: admin ? 'marcos.patricio1998@gmail.com' : 'visitor@example.com' })]);
    await db.exec(`SET ROLE ${name}`);
  };
  try {
    await fixture(db);
    await db.exec(migration);
    await t.test('preserves legacy data, bytes and imports no fabricated catalog', async () => {
      assert.equal((await one('SELECT count(*)::int n FROM public.digital_models')).n, 2);
      assert.equal((await one('SELECT count(*)::int n FROM public.model_generators')).n, 3);
      const m = await one('SELECT * FROM public.digital_models WHERE id=$1', [model]);
      assert.equal(m.author, 'Original author');
      assert.equal(m.license_text, 'CC BY 4.0');
      assert.equal(m.downloads_count, 1);
      assert.equal(m.cover_image_url, `/api/studio/images/${image}`);
      assert.equal((await one('SELECT storage_bucket FROM public.digital_model_files WHERE id=$1', [file])).storage_bucket, 'model3d-files');
      assert.equal((await one('SELECT count(*)::int n FROM storage.objects')).n, 3);
      assert.equal((await one('SELECT pickup_address FROM public.store_settings')).pickup_address, 'Original address');
      assert.equal((await one('SELECT count(*)::int n FROM public.digital_downloads')).n, 1);
      assert.equal((await one('SELECT count(*)::int n FROM storage.buckets WHERE id IN(\'studio-images\',\'digital-files\',\'quote-files\') AND public')).n, 0);
    });
    await t.test('rerun is idempotent and does not overwrite new admin edits', async () => {
      await db.query("UPDATE public.digital_models SET title='Edited title' WHERE id=$1", [model]);
      await db.exec(migration);
      assert.equal((await one('SELECT title FROM public.digital_models WHERE id=$1', [model])).title, 'Edited title');
      assert.equal((await one('SELECT count(*)::int n FROM public.digital_downloads')).n, 1);
    });
    await t.test('anonymous RLS excludes drafts, secrets, private storage and writes', async () => {
      await db.exec(`INSERT INTO public.digital_model_versions(model_id,version_label) VALUES('${draft}','secret');`);
      await role('anon');
      assert.equal((await one('SELECT count(*)::int n FROM public.digital_models')).n, 1);
      assert.equal((await one('SELECT count(*)::int n FROM public.digital_model_versions')).n, 0);
      assert.equal((await one('SELECT count(*)::int n FROM storage.objects')).n, 1);
      await assert.rejects(db.query('SELECT storage_path FROM public.digital_model_files'), /permission denied/);
      await assert.rejects(db.query('SELECT * FROM public.digital_downloads'), /permission denied/);
      await assert.rejects(db.query('SELECT public.studio_record_download($1,$2,false)', [file, hash]), /permission denied/);
      await assert.rejects(db.query("INSERT INTO public.quotes(reference_code,name,whatsapp,description) VALUES('BYPASS','Fake','123456789','Should not bypass server')"), /permission denied/);
      await role('authenticated', true);
      await assert.rejects(db.query('UPDATE public.digital_models SET downloads_count=999'), /permission denied/);
      await assert.rejects(db.query("SELECT public.am3d_create_order('{}')"), /permission denied/);
      await db.exec('RESET ROLE');
    });
    await t.test('RPC deduplicates imported events, previews consume rate limit, attempts serialize', async () => {
      await role('service_role');
      assert.equal((await one('SELECT public.studio_record_download($1,$2,false) ok', [file, hash])).ok, true);
      assert.equal((await one('SELECT downloads_count FROM public.digital_models WHERE id=$1', [model])).downloads_count, 1);
      await Promise.all(Array.from({ length: 12 }, (_, n) => db.query('SELECT public.studio_record_download($1,$2,false)', [file, n.toString(16).padStart(64, '0')])));
      assert.equal((await one('SELECT downloads_count FROM public.digital_models WHERE id=$1', [model])).downloads_count, 13);
      const previewHash = 'e'.repeat(64);
      for (let n = 0; n < 60; n++) assert.equal((await one('SELECT public.studio_record_download($1,$2,true) ok', [file, previewHash])).ok, true);
      assert.equal((await one('SELECT public.studio_record_download($1,$2,true) ok', [file, previewHash])).ok, false);
      assert.equal((await one('SELECT downloads_count FROM public.digital_models WHERE id=$1', [model])).downloads_count, 13);
      await assert.rejects(db.query('SELECT public.studio_record_download($1,$2,false)', [file, 'raw-ip']), /Invalid visitor/);
      await db.exec('RESET ROLE');
    });
    await t.test('image order is atomic, complete and retains selected cover', async () => {
      await db.query('SELECT public.studio_reorder_images($1,$2::uuid[])', [model, [image2, image]]);
      const m = await one('SELECT cover_image_url,gallery_images FROM public.digital_models WHERE id=$1', [model]);
      assert.equal(m.cover_image_url, `/api/studio/images/${image}`);
      assert.deepEqual(m.gallery_images, [`/api/studio/images/${image2}`, `/api/studio/images/${image}`]);
      await assert.rejects(db.query('SELECT public.studio_reorder_images($1,$2::uuid[])', [model, [image, image]]), /exactly once/);
    });
    await t.test('favorite counters reflect real rows and survive migration rerun', async () => {
      await db.query('INSERT INTO public.digital_favorites(user_id,model_id) VALUES($1,$2)', [id(99), model]);
      assert.equal((await one('SELECT favorites_count FROM public.digital_models WHERE id=$1', [model])).favorites_count, 1);
      await db.exec(migration);
      assert.equal((await one('SELECT favorites_count FROM public.digital_models WHERE id=$1', [model])).favorites_count, 1);
      await db.query('DELETE FROM public.digital_favorites WHERE model_id=$1', [model]);
      assert.equal((await one('SELECT favorites_count FROM public.digital_models WHERE id=$1', [model])).favorites_count, 0);
    });
    const order = (key, qty = 2) => ({ idempotency_key: id(key), reference_code: `PED-${key}`, customer_name: 'Real Customer',
      customer_whatsapp: '47999999999', customer_email: 'customer@example.com', items: [{ product_id: product, name: 'Real product', quantity: qty, unit_price: 10, subtotal: qty * 10 }],
      subtotal: qty * 10, discount_amount: 0, pix_discount_amount: 0, delivery_mode: 'sob_consulta', shipping_cost: null, total: null });
    await t.test('checkout rollback, stock validation, idempotency and legacy NOT NULL compatibility', async () => {
      await db.query('INSERT INTO public.products(id,name,price,stock_quantity,in_stock,made_to_order) VALUES($1,\'Real product\',10,5,true,false)', [product]);
      const first = (await one('SELECT public.am3d_create_order($1) result', [JSON.stringify(order(100))])).result;
      assert.ok(first.order_id); assert.ok(first.sale_id); assert.equal(first.reference_code, 'PED-100');
      assert.equal((await one('SELECT stock_quantity FROM public.products WHERE id=$1', [product])).stock_quantity, 5);
      const retry = (await one('SELECT public.am3d_create_order($1) result', [JSON.stringify(order(100))])).result;
      assert.deepEqual(retry, first);
      assert.equal((await one('SELECT stock_quantity FROM public.products WHERE id=$1', [product])).stock_quantity, 5);
      await assert.rejects(db.query('SELECT public.am3d_create_order($1)', [JSON.stringify(order(100, 1))]), /different order/);
      const duplicateLines = order(101, 3); duplicateLines.items.push(...duplicateLines.items);
      await assert.rejects(db.query('SELECT public.am3d_create_order($1)', [JSON.stringify(duplicateLines)]), /Insufficient stock/);
      assert.equal((await one('SELECT count(*)::int n FROM public.orders')).n, 1);
      const badDelivery = { ...order(102, 1), delivery_mode: 'invalid' };
      await assert.rejects(db.query('SELECT public.am3d_create_order($1)', [JSON.stringify(badDelivery)]), /check constraint/);
      assert.equal((await one('SELECT stock_quantity FROM public.products WHERE id=$1', [product])).stock_quantity, 5);
      assert.equal((await one('SELECT count(*)::int n FROM public.sales')).n, 1);
      await db.query('SELECT public.am3d_update_order_status($1,$2)', [first.order_id, 'em produção']);
      assert.equal((await one('SELECT sale_status FROM public.sales WHERE id=$1', [first.sale_id])).sale_status, 'in_production');
      assert.equal((await one('SELECT stock_quantity FROM public.products WHERE id=$1', [product])).stock_quantity, 3);
      await db.query('SELECT public.am3d_update_order_status($1,$2)', [first.order_id, 'pronto']);
      assert.equal((await one('SELECT stock_quantity FROM public.products WHERE id=$1', [product])).stock_quantity, 3);
      await assert.rejects(db.query('SELECT public.am3d_update_order_status($1,$2)', [first.order_id, 'invalid']), /Invalid order status/);
      // PGlite serializes its connection, so this tests queued callers, not separate backend sessions.
      const pending = await Promise.all([103, 104].map(key => one('SELECT public.am3d_create_order($1) result', [JSON.stringify(order(key, 2))])));
      assert.equal((await one('SELECT stock_quantity FROM public.products WHERE id=$1', [product])).stock_quantity, 3);
      const results = await Promise.allSettled(pending.map(o => db.query('SELECT public.am3d_update_order_status($1,$2)', [o.result.order_id, 'confirmado'])));
      assert.equal(results.filter(x => x.status === 'fulfilled').length, 1);
      assert.equal((await one('SELECT stock_quantity FROM public.products WHERE id=$1', [product])).stock_quantity, 1);
    });
    await t.test('real statistics include imported downloads without double counting', async () => {
      const stats = (await one('SELECT public.studio_stats(null,null) stats')).stats;
      assert.equal(stats.total_models, 2); assert.equal(stats.published_models, 1); assert.equal(stats.draft_models, 1);
      assert.equal(stats.total_downloads, 13); assert.equal(stats.period_downloads, 13); assert.equal(stats.storage_bytes, 270);
      assert.equal(stats.ranking[0].downloads, 13);
      assert.equal(stats.daily.reduce((n, d) => n + d.downloads, 0), 13);
    });
    await t.test('a failing migration rolls back earlier statements', async () => {
      const broken = migration.replace('BEGIN;', "BEGIN; UPDATE public.store_settings SET pickup_address='must roll back';").replace('COMMIT;', "SELECT 1/0; COMMIT;");
      await assert.rejects(db.exec(broken), /division by zero/);
      await db.exec('ROLLBACK');
      assert.equal((await one('SELECT count(*)::int n FROM public.digital_models')).n, 2);
      assert.equal((await one('SELECT pickup_address FROM public.store_settings')).pickup_address, 'Original address');
    });
  } finally { await db.close(); }
});

test('historical Studio already applied: archive only untouched demos, preserve edited/uploaded models', async () => {
  const db = new PGlite();
  try {
    await fixture(db);
    // Historical SQL is executed ONLY inside this disposable database. It proves
    // compatibility with its real tables, policies and formerly public bucket.
    const studio = await fs.readFile(new URL('../supabase_migration_am3d_studio.sql', import.meta.url), 'utf8');
    await db.exec(studio);
    await db.exec(`
      UPDATE public.digital_models SET title='Customer-edited model',updated_at=created_at+interval '1 second'
       WHERE id='11111111-1111-4111-8111-111111111102';
      INSERT INTO public.digital_model_files(model_id,file_name,format,storage_path,file_size_bytes)
       VALUES('11111111-1111-4111-8111-111111111103','Uploaded.stl','stl','models/real-upload.stl',100);
      INSERT INTO public.store_settings(store_name,pickup_address) VALUES('Second historical row','Preserve this too');
    `);
    await db.exec(migration);
    const rows = (await db.query("SELECT id,active,archived_demo,downloads_count,favorites_count FROM public.digital_models WHERE id::text LIKE '11111111%' ORDER BY id")).rows;
    assert.equal(rows.length, 6, 'no demo data is deleted');
    assert.deepEqual(rows.map(r => r.archived_demo), [true, false, false, true, true, true]);
    assert.deepEqual(rows.filter(r => r.archived_demo).map(r => r.favorites_count), [34, 18, 27, 19], 'archived evidence remains unchanged');
    assert.equal((await db.query("SELECT public FROM storage.buckets WHERE id='studio-images'")).rows[0].public, false);
    assert.equal((await db.query('SELECT count(*)::int n FROM public.store_settings')).rows[0].n, 2);
    const stats = (await db.query('SELECT public.studio_stats(null,null) stats')).rows[0].stats;
    assert.equal(stats.total_models, 4, 'two genuine legacy rows plus edited model and uploaded model');
    assert.equal(stats.total_downloads, 1 + 112 + 96, 'archived fake counts are excluded');
    await db.exec(migration);
    assert.equal((await db.query('SELECT count(*)::int n FROM public.digital_models WHERE archived_demo')).rows[0].n, 4);
    await db.exec(`SET ROLE anon;`);
    assert.equal((await db.query('SELECT count(*)::int n FROM public.digital_models')).rows[0].n, 3);
    await db.exec('RESET ROLE');
    // Even a future accidental active=true on an archived row cannot expose it.
    await db.exec(`UPDATE public.digital_models SET active=true WHERE id='11111111-1111-4111-8111-111111111101'; SET ROLE anon;`);
    assert.equal((await db.query('SELECT count(*)::int n FROM public.digital_models')).rows[0].n, 3);
  } finally { await db.close(); }
});

test('historical Studio photos become private references without copying bytes or breaking cover/gallery order', async () => {
  const db = new PGlite();
  const original = 'https://kyzpcxawbnmztichlwrl.supabase.co/storage/v1/object/public/studio-images/covers/large%20photo.png';
  const unknown = '/storage/v1/object/public/studio-images/covers/unknown.webp';
  const external = 'https://external.example/photo.jpg';
  const otherProject = 'https://another-project.supabase.co/storage/v1/object/public/studio-images/covers/large%20photo.png';
  const shop = 'https://kyzpcxawbnmztichlwrl.supabase.co/storage/v1/object/public/images/shop.png';
  const largeSize = 17 * 1024 * 1024;
  try {
    await fixture(db);
    await db.exec(await fs.readFile(new URL('../supabase_migration_am3d_studio.sql', import.meta.url), 'utf8'));
    await db.exec('ALTER TABLE storage.objects ADD COLUMN metadata jsonb');
    await db.query("INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('studio-images','covers/large photo.png',$1),('studio-images','covers/unknown.webp','{}')", [JSON.stringify({ size: largeSize })]);
    await db.query('INSERT INTO public.digital_models(id,slug,title,description,cover_image_url,gallery_images) VALUES($1,\'legitimate-photos\',\'Real uploaded photos\',\'Real content\',$2,$3)', [id(201), original, [unknown, external, original, shop, otherProject]]);
    await db.query('INSERT INTO public.digital_models(id,slug,title,description,cover_image_url,gallery_images) VALUES($1,\'shared-photo\',\'Shared genuine photo\',\'Real content\',$2,$3)', [id(202), original, [original]]);
    const objectCount = (await db.query('SELECT count(*)::int n FROM storage.objects')).rows[0].n;
    await db.exec(migration);
    const photos = (await db.query('SELECT * FROM public.digital_model_images WHERE model_id=$1 ORDER BY position', [id(201)])).rows;
    assert.equal(photos.length, 2);
    assert.equal(photos[0].storage_path, 'covers/unknown.webp');
    assert.equal(photos[0].file_size_bytes, null, 'unknown sizes stay unknown');
    assert.equal(photos[1].storage_path, 'covers/large photo.png', 'URL percent encoding is decoded to the original Storage key');
    assert.equal(photos[1].file_size_bytes, largeSize, 'historical >8 MiB object is preserved accurately');
    const modelPhotos = (await db.query('SELECT cover_image_url,gallery_images FROM public.digital_models WHERE id=$1', [id(201)])).rows[0];
    assert.equal(modelPhotos.cover_image_url, `/api/studio/images/${photos[1].id}`);
    assert.deepEqual(modelPhotos.gallery_images, [`/api/studio/images/${photos[0].id}`, external, `/api/studio/images/${photos[1].id}`, shop, otherProject]);
    assert.equal((await db.query("SELECT count(*)::int n FROM public.digital_model_images WHERE storage_path='covers/large photo.png'")).rows[0].n, 2, 'two models can reference the same object');
    assert.equal((await db.query('SELECT count(*)::int n FROM storage.objects')).rows[0].n, objectCount);
    assert.equal((await db.query('SELECT public.studio_stats(null,null) s')).rows[0].s.storage_bytes, null);
    const bucket = (await db.query("SELECT public,file_size_limit FROM storage.buckets WHERE id='studio-images'")).rows[0];
    assert.equal(bucket.public, false);
    assert.equal(bucket.file_size_limit, 8 * 1024 * 1024, 'new upload limit remains 8 MiB');
    await db.exec(migration);
    assert.deepEqual((await db.query('SELECT cover_image_url,gallery_images FROM public.digital_models WHERE id=$1', [id(201)])).rows[0], modelPhotos);
    assert.equal((await db.query('SELECT count(*)::int n FROM public.digital_model_images WHERE model_id=$1', [id(201)])).rows[0].n, 2);
  } finally { await db.close(); }
});

test('legacy ID collisions fail closed and roll back instead of silently losing imports', async () => {
  const db = new PGlite();
  try {
    await fixture(db);
    await db.exec(await fs.readFile(new URL('../supabase_migration_am3d_studio.sql', import.meta.url), 'utf8'));
    await db.query("INSERT INTO public.digital_models(id,slug,title,description,cover_image_url) VALUES($1,'different-real-model','Keep me','Real content','https://external.example/photo.jpg')", [model]);
    await assert.rejects(db.exec(migration), /Colisao de ID/);
    await db.exec('ROLLBACK');
    assert.equal((await db.query('SELECT title FROM public.digital_models WHERE id=$1', [model])).rows[0].title, 'Keep me');
    assert.equal((await db.query("SELECT count(*)::int n FROM information_schema.columns WHERE table_name='digital_models' AND column_name='archived_demo'")).rows[0].n, 0, 'new schema changes roll back too');
  } finally { await db.close(); }
});

test('personal download history survives shared IP dedup, login, previews and model deletion', async () => {
  const db = new PGlite();
  const scalar = async (sql, params = []) => (await db.query(sql, params)).rows[0];
  try {
    await fixture(db);
    await db.exec(await fs.readFile(new URL('../supabase_migration_am3d_studio.sql', import.meta.url), 'utf8'));
    await db.query("INSERT INTO public.digital_models(id,slug,title,description,cover_image_url,downloads_count) VALUES($1,'historical-real-model','Historical real model','Real model','https://external.example/photo.jpg',1)", [id(301)]);
    await db.query("INSERT INTO public.digital_model_files(id,model_id,file_name,format,storage_path,file_size_bytes) VALUES($1,$2,'original.stl','stl','models/original.stl',100)", [id(302), id(301)]);
    await db.query("INSERT INTO public.digital_downloads(id,user_id,model_id,file_id,format) VALUES($1,$2,$3,$4,'stl')", [id(303), id(99), id(301), id(302)]);
    await db.exec(migration);
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_download_history')).n, 1, 'original authenticated history was imported');
    await db.exec(migration);
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_download_history')).n, 1, 'history import is idempotent');
    await db.exec('SET ROLE service_role');
    for (const user of [id(99), id(98)]) {
      assert.equal((await scalar('SELECT public.studio_record_user_download($1,$2,false,$3) ok', [file, hash, user])).ok, true);
    }
    assert.equal((await scalar('SELECT downloads_count FROM public.digital_models WHERE id=$1', [model])).downloads_count, 1, 'two users behind one IP retain the single IP/day count');
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_download_history WHERE file_key=$1', [file])).n, 2, 'both users retain their own library history');
    const guestHash = 'b'.repeat(64);
    await db.query('SELECT public.studio_record_user_download($1,$2,false,null)', [file, guestHash]);
    await db.query('SELECT public.studio_record_user_download($1,$2,false,$3)', [file, guestHash, id(97)]);
    await db.query('SELECT public.studio_record_user_download($1,$2,false,$3)', [file, guestHash, id(97)]);
    assert.equal((await scalar('SELECT downloads_count FROM public.digital_models WHERE id=$1', [model])).downloads_count, 2, 'login after guest download does not increment again');
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_download_history WHERE user_id=$1', [id(97)])).n, 1);
    await db.query('SELECT public.studio_record_user_download($1,$2,true,$3)', [file, 'c'.repeat(64), id(96)]);
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_download_history WHERE user_id=$1', [id(96)])).n, 0, 'preview never creates history');
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: id(99), email: 'visitor@example.com' })]);
    await db.exec('SET ROLE authenticated');
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_download_history')).n, 2, 'user sees only their own original and new downloads');
    await assert.rejects(db.query('SELECT public.studio_record_user_download($1,$2,false,$3)', [file, hash, id(98)]), /permission denied/);
    await assert.rejects(db.query("INSERT INTO public.digital_download_history(user_id,file_key,format) VALUES($1,$2,'stl')", [id(99), file]), /permission denied/);
    await db.exec('RESET ROLE');
    const count = (await scalar('SELECT count(*)::int n FROM public.digital_downloads')).n;
    const histories = (await scalar('SELECT count(*)::int n FROM public.digital_download_history')).n;
    await db.query('DELETE FROM public.digital_models WHERE id=ANY($1::uuid[])', [[model, id(301)]]);
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_downloads')).n, count, 'original CASCADE was safely replaced by SET NULL');
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_download_history')).n, histories);
    assert.equal((await scalar('SELECT count(*)::int n FROM public.digital_download_history WHERE model_id IS NULL')).n, histories);
    assert.equal((await scalar('SELECT public.studio_stats(null,null) stats')).stats.total_downloads, 3, 'deleted model downloads remain in total statistics');
  } finally { await db.close(); }
});

test('Studio v2 migration is additive, idempotent and isolates personal data', async () => {
 const db=new PGlite();
 try {
  await fixture(db);await db.exec(migration);
  await db.exec(`CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
   CREATE TABLE IF NOT EXISTS public.login_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text,success boolean,ip_address text,user_agent text,created_at timestamptz DEFAULT now());`);
  const settingsBefore=(await db.query('SELECT * FROM public.store_settings ORDER BY id LIMIT 1')).rows[0];
  await db.exec(migrationV2);await db.exec(migrationV2);
  const settings=(await db.query('SELECT * FROM public.store_settings ORDER BY id LIMIT 1')).rows[0];
  assert.equal(settings.store_name,settingsBefore.store_name);assert.deepEqual(settings.filters,[]);
  assert.equal(settings.mobile_primary_color,'#ffad47');
  await db.query("UPDATE public.store_settings SET mobile_primary_color='#123456' WHERE id=$1",[settings.id]);
  await db.exec(migrationV2);assert.equal((await db.query('SELECT mobile_primary_color FROM public.store_settings WHERE id=$1',[settings.id])).rows[0].mobile_primary_color,'#123456');
  await db.query("INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,'visitor@example.com','{\"role\":\"admin\"}'),($2,'other@example.com','{}')",[id(90),id(91)]);
  assert.equal((await db.query('SELECT count(*)::int n FROM public.studio_profiles')).rows[0].n,2);
  await db.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(90),email:'visitor@example.com'})]);await db.exec('SET ROLE authenticated');
  assert.equal((await db.query('SELECT count(*)::int n FROM public.studio_profiles')).rows[0].n,1);
  assert.equal((await db.query('SELECT public.is_am3d_admin() ok')).rows[0].ok,false);
  await assert.rejects(db.query("SELECT public.studio_reserve_user_asset($1,$2,'private.svg','svg','x.svg',100,$3)",[id(92),id(91),'a'.repeat(64)]),/permission denied/);
  await db.exec('RESET ROLE');
  await db.query("SELECT public.studio_reserve_user_asset($1,$2,$3,'svg','logo.svg',100,$4)",[id(92),id(90),id(90)+'/logo.svg','a'.repeat(64)]);
  const original=(await db.query('SELECT * FROM public.digital_model_files WHERE id=$1',[file])).rows[0];
  await db.query("INSERT INTO public.digital_templates(id,model_id,title) VALUES($1,$2,'Template real')",[id(93),original.model_id]);
  await db.query("INSERT INTO public.digital_template_versions(id,template_id,revision,file_id,source_bucket,source_path,source_sha256,source_format,manifest,regions) VALUES($1,$2,1,$3,$4,$5,$6,$7,'{}','[{}]')",[id(94),id(93),file,original.storage_bucket,original.storage_path,'a'.repeat(64),original.format]);
  assert.equal((await db.query('SELECT public.studio_storage_referenced($1,$2) pinned',[original.storage_bucket,original.storage_path])).rows[0].pinned,true);
  await assert.rejects(db.query("UPDATE public.digital_template_versions SET source_path='other.stl' WHERE id=$1",[id(94)]),/imutável/);
  await db.exec('SET ROLE service_role');
  const params={format:1,edits:[]};
  const saved=(await db.query('SELECT public.studio_save_project(null,$1,$2,$3,$4,$5) project',[id(90),id(94),'Projeto real',JSON.stringify(params),[id(92)]])).rows[0].project;
  assert.equal(saved.template_version_id,id(94));
  await assert.rejects(db.query('SELECT public.studio_save_project($1,$2,$3,$4,$5,$6)',[saved.id,id(91),id(94),'IDOR',JSON.stringify(params),[]]),/Projeto inválido/);
  await assert.rejects(db.query('SELECT public.studio_save_project(null,$1,$2,$3,$4,$5)',[id(91),id(94),'Asset alheio',JSON.stringify(params),[id(92)]]),/outro proprietário/);
  const copied=(await db.query('SELECT public.studio_duplicate_project($1,$2) project',[saved.id,id(90)])).rows[0].project;
  assert.notEqual(copied.id,saved.id);assert.equal(copied.template_version_id,saved.template_version_id);
  const publishArgs=[id(93),original.model_id,'Template atualizado',file,'a'.repeat(64),'{}','[{}]'];
  const published=(await db.query('SELECT public.studio_save_template($1,$2,$3,$4,$5,$6,$7,true) template',publishArgs)).rows[0].template;
  assert.equal(published.id,id(93));assert.equal(published.revision,2);
  const alternate=(await db.query('SELECT public.studio_save_template(null,$1,$2,$3,$4,$5,$6,true) template',[original.model_id,'Outro template',file,'a'.repeat(64),'{}','[{}]'])).rows[0].template;
  assert.notEqual(alternate.id,published.id);
  assert.equal((await db.query('SELECT count(*)::int n FROM public.digital_templates WHERE model_id=$1 AND active',[original.model_id])).rows[0].n,1);
  assert.equal((await db.query('SELECT template_version_id FROM public.model_configurations WHERE id=$1',[saved.id])).rows[0].template_version_id,id(94),'publishing a different template never migrates existing private projects');
  assert.equal((await db.query('SELECT count(*)::int n FROM public.studio_project_assets WHERE configuration_id=$1',[copied.id])).rows[0].n,1);
  await assert.rejects(db.query('DELETE FROM public.studio_user_assets WHERE id=$1',[id(92)]),/foreign key/);
  for(let attempt=1;attempt<=120;attempt++)assert.equal((await db.query('SELECT public.studio_preview_budget($1) ok',['c'.repeat(64)])).rows[0].ok,true);
  assert.equal((await db.query('SELECT public.studio_preview_budget($1) ok',['c'.repeat(64)])).rows[0].ok,false);
  assert.equal((await db.query('SELECT public.studio_preview_budget($1) ok',['raw-ip-not-accepted'])).rows[0].ok,false);
  await db.exec('RESET ROLE');
  await db.query('UPDATE public.studio_settings SET user_asset_quota_bytes=100');
  await assert.rejects(db.query("SELECT public.studio_reserve_user_asset($1,$2,$3,'svg','excess.svg',1,$4)",[id(95),id(90),id(90)+'/excess.svg','a'.repeat(64)]),/Quota/);
  const stats=(await db.query('SELECT public.studio_v2_stats(null,null) stats')).rows[0].stats;
  assert.equal(stats.registeredUsers,2);assert.equal(stats.personalProjects,2);assert.equal(stats.stlExportsReported,0);
  await db.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(91),email:'other@example.com'})]);await db.exec('SET ROLE authenticated');
  assert.equal((await db.query('SELECT count(*)::int n FROM public.model_configurations')).rows[0].n,0);
  await assert.rejects(db.query('SELECT public.studio_v2_stats(null,null)'),/permission denied/);
  await db.exec('RESET ROLE');
  await db.query("DELETE FROM auth.users WHERE id=$1",[id(90)]);
  assert.equal((await db.query('SELECT count(*)::int n FROM public.studio_user_assets')).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int n FROM public.studio_storage_cleanup')).rows[0].n,1,'deleted account files remain in a durable cleanup queue until removed from Storage');
  assert.equal((await db.query('SELECT count(*)::int n FROM public.digital_models WHERE id=$1',[model])).rows[0].n,1);
 } finally {await db.close();}
});


test('store mode: real PostgreSQL policies, transaction gate, audit, reactivation and idempotency', async(t)=>{
 const db=new PGlite();
 const one=async(sql,p=[]) => (await db.query(sql,p)).rows[0];
 async function role(name,admin=false){await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify(name==='anon'?{}:{sub:id(99),email:admin?'marcos.patricio1998@gmail.com':'visitor@example.com',user_metadata:{role:'admin'}})]);await db.exec('SET ROLE '+name);}
 try{
  await fixture(db);await db.exec(migration);
  await db.exec("CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}'::jsonb); CREATE TABLE IF NOT EXISTS public.login_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text,success boolean,ip_address text,user_agent text,created_at timestamptz DEFAULT now());");
  await db.exec(migrationV2);
  // Simulate permissive legacy policies: new restrictive guards must prevail.
  await db.exec('GRANT ALL ON public.products,public.orders,public.store_settings TO anon,authenticated; CREATE POLICY unsafe_legacy_products ON public.products FOR ALL TO anon,authenticated USING(true) WITH CHECK(true); CREATE POLICY unsafe_legacy_orders ON public.orders FOR ALL TO anon,authenticated USING(true) WITH CHECK(true); CREATE POLICY unsafe_legacy_settings ON public.store_settings FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);');
  await db.query("INSERT INTO public.products(id,name,price,stock_quantity,in_stock,made_to_order,active) VALUES($1,'Physical product',10,10,true,false,true),($2,'Inactive product',20,10,true,false,false)",[product,id(506)]);
  await db.exec(migrationMode);await db.exec(migrationMode);
  assert.equal((await one('SELECT store_enabled FROM public.store_settings')).store_enabled,true);
  assert.equal((await one('SELECT pickup_address FROM public.store_settings')).pickup_address,'Original address');
  const order={idempotency_key:id(500),reference_code:'PED-MODE',customer_name:'Customer',customer_whatsapp:'47999999999',items:[{product_id:product,name:'Physical product',quantity:1,unit_price:10,subtotal:10}],subtotal:10,discount_amount:0,pix_discount_amount:0,delivery_mode:'sob_consulta',shipping_cost:null,total:null};
  await role('anon');assert.equal((await one('SELECT count(*)::int n FROM public.products')).n,1);
  const forbiddenUpdate=await db.query("UPDATE public.store_settings SET store_enabled=false RETURNING id");
  assert.equal(forbiddenUpdate.rows.length,0,'RLS filters unauthorized UPDATE rows');
  assert.equal((await one('SELECT store_enabled FROM public.store_settings')).store_enabled,true);
  await assert.rejects(db.query('SELECT public.am3d_update_store_settings($1)',[{store_enabled:false}]),/permission denied/);
  await role('authenticated');await assert.rejects(db.query('SELECT public.am3d_update_store_settings($1)',[{store_enabled:false}]),/Administrator/);
  await assert.rejects(db.query("INSERT INTO public.orders(reference_code,customer_name,customer_whatsapp) VALUES('ATTACK','X','12345678')"),/row-level security|permission denied/);
  await role('service_role');const saved=(await one('SELECT public.am3d_create_order($1) v',[order])).v;assert.ok(saved.order_id);
  await role('authenticated',true);
  await assert.rejects(db.query('SELECT public.am3d_update_store_settings($1)',[{id:id(99)}]),/Unknown/);
  await assert.rejects(db.query('SELECT public.am3d_update_store_settings($1)',[{store_enabled:'false'}]),/boolean/);
  const closed=(await one('SELECT public.am3d_update_store_settings($1) v',[{store_enabled:false}])).v;assert.equal(closed.store_enabled,false);
  await role('anon');assert.equal((await one('SELECT count(*)::int n FROM public.products')).n,0);assert.equal((await one('SELECT count(*)::int n FROM public.categories')).n,0);assert.equal((await one('SELECT count(*)::int n FROM public.digital_models')).n,1);
  await role('service_role');await assert.rejects(db.query('SELECT public.am3d_create_order($1)',[{...order,idempotency_key:id(501),reference_code:'PED-CLOSED'}]),/STORE_CLOSED/);
  await assert.rejects(db.query('SELECT public.am3d_create_order($1)',[order]),/STORE_CLOSED/);
  await db.exec('RESET ROLE');
  assert.equal((await one('SELECT count(*)::int n FROM public.orders')).n,1);assert.equal((await one('SELECT count(*)::int n FROM public.sales')).n,1);
  await role('service_role');
  await db.query('SELECT public.am3d_update_order_status($1,$2)',[saved.order_id,'confirmado']);
  await db.exec('RESET ROLE');await db.exec(migrationMode);assert.equal((await one('SELECT store_enabled FROM public.store_settings')).store_enabled,false);
  await role('authenticated',true);await db.query('SELECT public.am3d_update_store_settings($1)',[{store_enabled:true}]);
  await role('anon');assert.equal((await one('SELECT count(*)::int n FROM public.products')).n,1);
  await db.exec('RESET ROLE');assert.equal((await one('SELECT count(*)::int n FROM public.products')).n,2);
  const audits=(await db.query('SELECT * FROM public.store_mode_audit ORDER BY id')).rows;assert.equal(audits.length,2);assert.equal(audits[0].administrator_user_id,id(99));assert.equal(audits[0].previous_enabled,true);assert.equal(audits[0].new_enabled,false);
  const definition=(await one("SELECT pg_get_functiondef('public.am3d_create_order(jsonb)'::regprocedure) v")).v;assert.equal(definition.split('PERFORM public.am3d_require_store_open();').length-1,1);
  assert.match((await one("SELECT pg_get_functiondef('public.am3d_require_store_open()'::regprocedure) v")).v,/FOR SHARE/);
  await db.exec(await fs.readFile(new URL('../supabase/diagnostics/store_mode_auth_readonly.sql',import.meta.url),'utf8'));
 }finally{await db.close();}
});
