import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { legacyFixture } from './fixtures/legacy-sql.mjs';

const read = file => fs.readFile(new URL('../' + file, import.meta.url), 'utf8');
const migration = await read('supabase/migrations/202612040005_security_advisor_hardening.sql');
const rollback = await read('supabase/rollback/202612040005_security_advisor_hardening.sql');
const prior = await Promise.all(['202612030002_integracao_novo_site.sql','202612040001_am3d_studio_v2.sql','202612040002_store_mode_auth.sql','202612040003_model_customization_credits.sql','202612040004_private_download_statistics.sql'].map(f => read('supabase/migrations/' + f)));
const uuid = n => `a0000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const userA=uuid(901),userB=uuid(902),admin=uuid(903),model=uuid(1),file=uuid(3),asset=uuid(904);
const privateTables=['customer_addresses','digital_templates','digital_template_versions','model3d_download_limits','studio_project_assets','studio_storage_cleanup','studio_usage_events'];
const internal=['generate_category_slugs','rls_auto_enable','studio_configuration_guard','studio_queue_asset_cleanup','studio_queue_model_asset_cleanup'];

async function fixture() {
 const db=new PGlite();await legacyFixture(db);await db.exec(prior[0]);
 await db.exec(`CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz DEFAULT now(),raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
 CREATE TABLE public.login_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text NOT NULL,success boolean NOT NULL,ip_address text,user_agent text,created_at timestamptz DEFAULT now(),attempt_type text DEFAULT 'login');
 CREATE TABLE public.customer_addresses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),customer_id uuid,street text);
 CREATE TABLE public.model3d_download_limits(visitor_hash text PRIMARY KEY,attempts integer);
 ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY; ALTER TABLE public.model3d_download_limits ENABLE ROW LEVEL SECURITY;`);
 for(const sql of prior.slice(1))await db.exec(sql);
 // Reproduce the owner's REAL preflight, including drift and inherited PUBLIC defaults.
 await db.exec(`CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN (auth.jwt() ->> 'email' = 'marcos.patricio1998@gmail.com'); END; $$;
 ALTER FUNCTION public.is_admin() RESET ALL;
 CREATE FUNCTION public.generate_category_slugs() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
   NEW.slug := lower(regexp_replace(NEW.name, '[^a-zA-Z0-9]+', '-', 'g'));
   NEW.slug := trim(both '-' from NEW.slug);
  END IF; RETURN NEW; END; $$;
 CREATE TRIGGER trg_generate_category_slug BEFORE INSERT OR UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.generate_category_slugs();
 CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ DECLARE cmd record; BEGIN
  FOR cmd IN SELECT * FROM pg_event_trigger_ddl_commands() WHERE command_tag IN('CREATE TABLE','CREATE TABLE AS','SELECT INTO') AND object_type IN('table','partitioned table') LOOP
   IF cmd.schema_name='public' THEN EXECUTE format('alter table if exists %s enable row level security',cmd.object_identity); END IF;
  END LOOP; END; $$;
 CREATE EVENT TRIGGER ensure_rls ON ddl_command_end WHEN TAG IN('CREATE TABLE','CREATE TABLE AS','SELECT INTO') EXECUTE FUNCTION public.rls_auto_enable();
 CREATE POLICY "System can insert login logs" ON public.login_logs FOR INSERT WITH CHECK(true);
 CREATE POLICY "Imagens publicas" ON storage.objects FOR SELECT USING(bucket_id='images');
 CREATE POLICY "Permitir upload de imagens" ON storage.objects FOR INSERT WITH CHECK(bucket_id='images');
 CREATE POLICY "Permitir update de imagens" ON storage.objects FOR UPDATE USING(bucket_id='images');
 CREATE POLICY "Permitir delete de imagens" ON storage.objects FOR DELETE USING(bucket_id='images');
 GRANT ALL ON public.login_logs,public.customer_addresses,public.model3d_download_limits TO anon,authenticated,service_role;
 GRANT INSERT(email) ON public.login_logs TO PUBLIC;
 GRANT SELECT(street) ON public.customer_addresses TO PUBLIC;
 GRANT EXECUTE ON FUNCTION public.is_admin(),public.generate_category_slugs(),public.rls_auto_enable(),public.studio_configuration_guard(),public.studio_queue_asset_cleanup(),public.studio_queue_model_asset_cleanup() TO PUBLIC,anon,authenticated,service_role;
 INSERT INTO storage.objects(bucket_id,name) VALUES('images','cover.webp');
 INSERT INTO public.customer_addresses(street) VALUES('Private address');
 INSERT INTO public.login_logs(email,success) VALUES('legitimate@example.test',true);`);
 await db.query("INSERT INTO auth.users(id,email) VALUES($1,'a@example.test'),($2,'b@example.test'),($3,'marcos.patricio1998@gmail.com')",[userA,userB,admin]);
 // Hosted Supabase gives service_role table privileges as well as BYPASSRLS.
 await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role');
 return db;
}
async function role(db,name,user=userA) {
 await db.exec('RESET ROLE');
 await db.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify(name==='anon'?{}:{sub:user,email:user===admin?'marcos.patricio1998@gmail.com':user===userB?'b@example.test':'a@example.test',user_metadata:{role:'admin'}})]);
 await db.exec(`SET ROLE ${name}`);
}
async function rejectsTransaction(db,sql,pattern){await assert.rejects(db.exec(sql),pattern);await db.exec('ROLLBACK');}

test('real Security Advisor: minimal privileges, preserved triggers, RLS isolation, backend APIs and exact rollback',async(t)=>{
 const db=await fixture();try{
  await db.exec(await read('supabase/diagnostics/security_readonly.sql'));
  const preflight=await db.exec(await read('supabase/diagnostics/security_advisor_preflight_readonly.sql'));
  assert.ok(preflight.some(r=>r.rows?.[0]?.security_advisor_preflight));
  const originals=(await db.query('SELECT bucket_id,name FROM storage.objects ORDER BY bucket_id,name')).rows;
  const counts=(await db.query('SELECT id,downloads_count FROM public.digital_models ORDER BY id')).rows;
  await db.exec(migration);await db.exec(migration);
  const after=await db.exec(await read('supabase/diagnostics/security_advisor_after_readonly.sql'));
  assert.equal(after.find(r=>r.rows?.[0]?.security_advisor_after).rows[0].security_advisor_after.snapshot.unchanged_since_apply,true);
  assert.deepEqual((await db.query('SELECT bucket_id,name FROM storage.objects ORDER BY bucket_id,name')).rows,originals);
  assert.deepEqual((await db.query('SELECT id,downloads_count FROM public.digital_models ORDER BY id')).rows,counts);
  assert.equal((await db.query("SELECT public FROM storage.buckets WHERE id='images'")).rows[0].public,true,'URLs públicas continuam públicas');
  assert.equal((await db.query("SELECT count(*)::int n FROM pg_policies WHERE tablename=ANY($1)",[privateTables])).rows[0].n,0,'Nenhuma policy criada só para remover a sugestão');

  await t.test('anon, users A/B, admin and service_role get only their intended direct/RPC rights',async()=>{
   for(const [name,actor]of[['anon',null],['authenticated',userA],['authenticated',userB],['authenticated',admin],['service_role',userA]]){
    await role(db,name,actor);
    for(const fn of internal)assert.equal((await db.query('SELECT has_function_privilege(current_user,$1,\'EXECUTE\') ok',['public.'+fn+'()'])).rows[0].ok,false);
    await assert.rejects(db.query('SELECT public.studio_configuration_guard()'),/permission denied/);
    assert.equal((await db.query('SELECT public.am3d_store_enabled() enabled')).rows[0].enabled,true);
    assert.equal((await db.query('SELECT public.is_am3d_admin() ok')).rows[0].ok===true,actor===admin);
    if(name!=='service_role'){
     for(const table of privateTables){await assert.rejects(db.query('SELECT * FROM public.'+table),/permission denied/);await assert.rejects(db.query('INSERT INTO public.'+table+' DEFAULT VALUES'),/permission denied/);}
     await assert.rejects(db.query("INSERT INTO public.login_logs(email,success) VALUES('forged',true)"),/permission denied/);
     await assert.rejects(db.query('SELECT * FROM am3d_security_private.advisor_rollback'),/permission denied/);
    }else for(const table of privateTables)await db.query('SELECT count(*) FROM public.'+table);
    if(actor===admin){const result=await db.query("SELECT public.am3d_update_store_settings('{\"store_name\":\"Verified admin\"}') settings");assert.equal(result.rows[0].settings.store_name,'Verified admin');}
    else await assert.rejects(db.query("SELECT public.am3d_update_store_settings('{\"store_name\":\"forged\"}')"),/permission denied|Administrator required/);
   }
   await db.exec('RESET ROLE');
  });

  await t.test('images listing and all client writes denied; authorized CRUD and unrelated buckets preserved',async()=>{
   for(const[name,actor]of[['anon',null],['authenticated',userA],['authenticated',userB]]){
    await role(db,name,actor);
    assert.equal((await db.query("SELECT * FROM storage.objects WHERE bucket_id='images'")).rows.length,0);
    await assert.rejects(db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('images','forged.webp')"),/row-level security/);
    assert.equal((await db.query("UPDATE storage.objects SET name='forged.webp' WHERE bucket_id='images' RETURNING name")).rows.length,0);
    assert.equal((await db.query("DELETE FROM storage.objects WHERE bucket_id='images' RETURNING name")).rows.length,0);
    assert.equal((await db.query("SELECT name FROM storage.objects WHERE bucket_id='unrelated'")).rows.length,1);
   }
   for(const[name,actor]of[['authenticated',admin],['service_role',admin]]){
    await role(db,name,actor);assert.ok((await db.query("SELECT * FROM storage.objects WHERE bucket_id='images'")).rows.length);
    await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('images','new.webp')");
    assert.equal((await db.query("UPDATE storage.objects SET name='updated.webp' WHERE bucket_id='images' AND name='new.webp' RETURNING name")).rows.length,1);
    assert.equal((await db.query("DELETE FROM storage.objects WHERE bucket_id='images' AND name='updated.webp' RETURNING name")).rows.length,1);
   }
   await db.exec('RESET ROLE');
  });

  await t.test('admin identity requires current confirmed Auth user, not email or editable JWT metadata',async()=>{
   await role(db,'authenticated',userB);
   await db.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:userB,email:'marcos.patricio1998@gmail.com',user_metadata:{email_verified:true,is_admin:true}})]);
   assert.equal((await db.query('SELECT public.is_admin() ok')).rows[0].ok,false);
   await db.exec('RESET ROLE');
   await db.query('UPDATE auth.users SET email_confirmed_at=null WHERE id=$1',[admin]);
   await role(db,'authenticated',admin);
   assert.equal((await db.query('SELECT public.is_admin() ok')).rows[0].ok,false);
   await db.exec('RESET ROLE');
   await db.query("UPDATE auth.users SET email_confirmed_at=now(),email='changed@example.test' WHERE id=$1",[admin]);
   await role(db,'authenticated',admin);
   assert.equal((await db.query('SELECT public.is_admin() ok')).rows[0].ok,false,'stale JWT email is insufficient');
   await db.exec('RESET ROLE');
   await db.query("UPDATE auth.users SET email='marcos.patricio1998@gmail.com' WHERE id=$1",[admin]);
   await role(db,'authenticated',admin);
   assert.equal((await db.query('SELECT public.is_admin() ok')).rows[0].ok,true);
   await db.exec('RESET ROLE');
  });

  await t.test('slug and automatic RLS triggers still execute without RPC grants',async()=>{
   await db.exec("CREATE SCHEMA attacker; GRANT USAGE ON SCHEMA attacker TO service_role; CREATE FUNCTION attacker.lower(text) RETURNS text LANGUAGE sql AS $$ SELECT 'hijacked'::text $$;");
   await role(db,'service_role');
   await db.exec('SET search_path=attacker,public');
   const result=await db.query("INSERT INTO public.categories(name,slug) VALUES('---Test model---','') RETURNING slug");assert.equal(result.rows[0].slug,'test-model');
   await db.exec('RESET ROLE; RESET search_path; CREATE TABLE public.advisor_event_probe(id integer)');
   assert.equal((await db.query("SELECT relrowsecurity FROM pg_class WHERE oid='public.advisor_event_probe'::regclass")).rows[0].relrowsecurity,true);
  });

  await t.test('persistent downloads, private statistics, project/asset cleanup and two-account isolation remain functional',async()=>{
   await role(db,'service_role',userA);
   await db.query("INSERT INTO public.login_logs(email,success,ip_address) VALUES('server@example.test',true,'redacted')");
   await db.query('SELECT public.studio_record_user_download($1,$2,false,$3)',[file,'b'.repeat(64),userA]);
   await db.query('SELECT public.studio_record_user_download($1,$2,false,$3)',[file,'b'.repeat(64),userA]);
   assert.equal(Number((await db.query('SELECT downloads_count FROM public.digital_models WHERE id=$1',[model])).rows[0].downloads_count),Number(counts[0].downloads_count)+1);
   await db.query("SELECT public.studio_reserve_user_asset($1,$2,$3,'svg','logo.svg',100,$4)",[asset,userA,userA+'/'+asset+'.svg','a'.repeat(64)]);
   const source=(await db.query('SELECT * FROM public.digital_model_files WHERE id=$1',[file])).rows[0];
   const template=(await db.query("SELECT public.studio_save_template(null,$1,'Template',$2,$3,'{}','[{}]',true) item",[model,file,'a'.repeat(64)])).rows[0].item;
   const project=(await db.query('SELECT public.studio_save_project(null,$1,$2,$3,$4,$5) item',[userA,template.versionId,'A project','{"format":1,"edits":[]}',[asset]])).rows[0].item;
   await assert.rejects(db.query('SELECT public.studio_save_project($1,$2,$3,$4,$5,$6)',[project.id,userB,template.versionId,'forged','{}',[]]),/Projeto inválido/);
   const generator=(await db.query("SELECT public.studio_save_generator_project($1,null,'chaveiro-nfc','Generator','{}',null) item",[userA])).rows[0].item;
   for(const actor of[userA,userB,admin]){
    await role(db,'authenticated',actor);
    const found=(await db.query('SELECT id FROM public.model_configurations WHERE id=$1',[project.id])).rows.length;
    assert.equal(found,actor===userA?1:0);
    assert.equal((await db.query('SELECT id FROM public.studio_user_assets WHERE id=$1',[asset])).rows.length,actor===userA?1:0);
    if(actor!==admin)await assert.rejects(db.query('SELECT downloads_count FROM public.digital_models'),/permission denied/);
   }
   await role(db,'service_role',userA);
   await db.query('DELETE FROM public.model_configurations WHERE id=$1',[project.id]);
   await db.query('DELETE FROM public.studio_user_assets WHERE id=$1',[asset]);
   assert.equal((await db.query('SELECT * FROM public.studio_storage_cleanup WHERE path=$1',[userA+'/'+asset+'.svg'])).rows.length,1);
   await db.query('DELETE FROM public.model_configurations WHERE id=$1',[generator.id]);
   // Unpinned model image/file cleanup uses its unchanged SECURITY DEFINER trigger.
   const imageId=uuid(920),path='temporary/clean.webp';
   await db.query("INSERT INTO public.digital_model_images(id,model_id,storage_bucket,storage_path,file_name,file_size_bytes,position) VALUES($1,$2,'studio-images',$3,'clean.webp',100,50)",[imageId,model,path]);
   await db.query('DELETE FROM public.digital_model_images WHERE id=$1',[imageId]);
   assert.equal((await db.query("SELECT * FROM public.studio_storage_cleanup WHERE bucket='studio-images' AND path=$1",[path])).rows.length,1);
   assert.equal(source.storage_bucket,'model3d-files');
   await db.exec('RESET ROLE');
  });

  await t.test('rollback rejects structural drift and restores exact permissions without removing application data',async()=>{
   const saved=(await db.query("SELECT before_state FROM am3d_security_private.advisor_rollback WHERE version='202612040005'")).rows[0].before_state;
   const logCount=Number((await db.query('SELECT count(*) n FROM public.login_logs')).rows[0].n);
   await db.exec('GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO anon');
   const pinned=(await db.query("SELECT before_state,after_state FROM am3d_security_private.advisor_rollback WHERE version='202612040005'")).rows[0];
   await rejectsTransaction(db,migration,/Reaplicação recusada/);
   assert.deepEqual((await db.query("SELECT before_state,after_state FROM am3d_security_private.advisor_rollback WHERE version='202612040005'")).rows[0],pinned);
   assert.equal((await db.query("SELECT has_function_privilege('anon','public.rls_auto_enable()','EXECUTE') ok")).rows[0].ok,true,'failed reapply does not overwrite later changes');
   await rejectsTransaction(db,rollback,/mudaram depois/);
   await db.exec('REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon');
   await db.exec(rollback);await db.exec(rollback);
   assert.deepEqual((await db.query('SELECT am3d_security_private.advisor_state() state')).rows[0].state,saved);
   assert.equal(Number((await db.query('SELECT count(*) n FROM public.login_logs')).rows[0].n),logCount);
   await rejectsTransaction(db,migration,/já sofreu rollback/);
  });
 }finally{await db.close();}
});

test('preconditions fail atomically for inherited EXECUTE and unseen table policies',async()=>{
 const db=await fixture();try{
  await db.exec('CREATE ROLE unsafe_executor; GRANT unsafe_executor TO anon; GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO unsafe_executor');
  await rejectsTransaction(db,migration,/EXECUTE herdado/);
  assert.equal((await db.query("SELECT to_regclass('am3d_security_private.advisor_rollback') exists")).rows[0].exists,null);
  assert.equal((await db.query("SELECT prosecdef FROM pg_proc WHERE oid='public.is_admin()'::regprocedure")).rows[0].prosecdef,true);
  await db.exec('REVOKE unsafe_executor FROM anon; REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM unsafe_executor');
  await db.exec('CREATE POLICY unexpected ON public.customer_addresses FOR SELECT USING(true)');
  await rejectsTransaction(db,migration,/ganhou políticas/);
  assert.equal((await db.query("SELECT to_regclass('am3d_security_private.advisor_rollback') exists")).rows[0].exists,null);
 }finally{await db.close();}
});

test('revised SQL cannot silently adopt an already applied older revision of the same version',async()=>{
 const db=await fixture();try{
  await db.exec(migration);
  await db.exec(`CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$ BEGIN RETURN (auth.jwt() ->> 'email' = 'marcos.patricio1998@gmail.com'); END; $$;
   UPDATE am3d_security_private.advisor_rollback SET after_state=am3d_security_private.advisor_state() WHERE version='202612040005';`);
  const pinned=(await db.query("SELECT before_state,after_state FROM am3d_security_private.advisor_rollback WHERE version='202612040005'")).rows[0];
  await rejectsTransaction(db,migration,/Revisão incompatível/);
  assert.deepEqual((await db.query("SELECT before_state,after_state FROM am3d_security_private.advisor_rollback WHERE version='202612040005'")).rows[0],pinned);
  assert.equal((await db.query("SELECT prosecdef FROM pg_proc WHERE oid='public.is_admin()'::regprocedure")).rows[0].prosecdef,false);
 }finally{await db.close();}
});
