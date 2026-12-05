import fs from 'node:fs/promises';
import { legacyFixture } from '/src/tests/fixtures/legacy-sql.mjs';

// Capture ONLY the supported legacy public baseline. Managed schemas below come
// from the actual PostgreSQL image, GoTrue and Storage API, never from mocks.
const parts=[];
await legacyFixture({exec:async sql=>parts.push(sql)});
let legacy=parts.join('\n');
function remove(start,end){
 const from=legacy.indexOf(start),to=legacy.indexOf(end,from);
 if(from<0||to<=from)throw Error('Legacy fixture contract changed');
 legacy=legacy.slice(0,from)+legacy.slice(to);
}
remove('CREATE ROLE anon;', 'CREATE FUNCTION public.is_admin()');
remove('CREATE TABLE storage.buckets(', 'CREATE TABLE public.categories(');
legacy=legacy.replace(/INSERT INTO storage\.buckets VALUES[^;]+;/,'').replace(/INSERT INTO storage\.objects\(bucket_id,name\) VALUES[^;]+;/,'');
if(/CREATE (?:TABLE|SCHEMA|FUNCTION) (?:auth|storage)[.( ]/.test(legacy))throw Error('Managed schema must come from real services');
const read=file=>fs.readFile('/src/'+file,'utf8');
const migrations=['202612030002_integracao_novo_site.sql','202612040001_am3d_studio_v2.sql','202612040002_store_mode_auth.sql','202612040003_model_customization_credits.sql','202612040004_private_download_statistics.sql'];
const setup=`CREATE TABLE public.login_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text NOT NULL,success boolean NOT NULL,ip_address text,user_agent text,created_at timestamptz DEFAULT now(),attempt_type text DEFAULT 'login');
CREATE TABLE public.customer_addresses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),customer_id uuid,street text);
CREATE TABLE public.model3d_download_limits(visitor_hash text PRIMARY KEY,attempts integer);
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model3d_download_limits ENABLE ROW LEVEL SECURITY;
`;
const drift=`
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN (auth.jwt() ->> 'email' = 'marcos.patricio1998@gmail.com'); END; $$;
ALTER FUNCTION public.is_admin() RESET ALL;
CREATE FUNCTION public.generate_category_slugs() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.slug IS NULL OR NEW.slug = '' THEN NEW.slug := lower(regexp_replace(NEW.name, '[^a-zA-Z0-9]+', '-', 'g')); NEW.slug := trim(both '-' from NEW.slug); END IF; RETURN NEW; END; $$;
CREATE TRIGGER trg_generate_category_slug BEFORE INSERT OR UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.generate_category_slugs();
CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ DECLARE cmd record; BEGIN
 FOR cmd IN SELECT * FROM pg_event_trigger_ddl_commands() WHERE command_tag IN('CREATE TABLE','CREATE TABLE AS','SELECT INTO') AND object_type IN('table','partitioned table') LOOP
 IF cmd.schema_name='public' THEN EXECUTE format('alter table if exists %s enable row level security',cmd.object_identity); END IF; END LOOP; END; $$;
CREATE EVENT TRIGGER ensure_rls ON ddl_command_end WHEN TAG IN('CREATE TABLE','CREATE TABLE AS','SELECT INTO') EXECUTE FUNCTION public.rls_auto_enable();
CREATE POLICY "System can insert login logs" ON public.login_logs FOR INSERT WITH CHECK(true);
CREATE POLICY "Imagens publicas" ON storage.objects FOR SELECT USING(bucket_id='images');
CREATE POLICY "Permitir upload de imagens" ON storage.objects FOR INSERT WITH CHECK(bucket_id='images');
CREATE POLICY "Permitir update de imagens" ON storage.objects FOR UPDATE USING(bucket_id='images');
CREATE POLICY "Permitir delete de imagens" ON storage.objects FOR DELETE USING(bucket_id='images');
GRANT ALL ON public.login_logs,public.customer_addresses,public.model3d_download_limits TO anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(),public.generate_category_slugs(),public.rls_auto_enable(),public.studio_configuration_guard(),public.studio_queue_asset_cleanup(),public.studio_queue_model_asset_cleanup() TO PUBLIC,anon,authenticated,service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
UPDATE public.digital_models SET slug='synthetic-model',title='Synthetic test model',author='Fictitious author' WHERE id='a0000000-0000-4000-8000-000000000001';
NOTIFY pgrst,'reload schema';
`;
// Test-only identity constant substitution. Application source remains EXACTLY
// 3304801; its supported ADMIN_EMAIL setting points to this fictitious user.
const synthetic=sql=>sql.replaceAll('marcos.patricio1998@gmail.com','admin@example.com');
await fs.writeFile('/results/baseline.sql',synthetic(legacy+'\n'+setup+'\n'+(await Promise.all(migrations.map(f=>read('supabase/migrations/'+f)))).join('\n')+'\n'+drift));
await fs.writeFile('/results/hardening.sql',synthetic(await read('supabase/migrations/202612040005_security_advisor_hardening.sql')));
console.log('Synthetic baseline generated; real managed Auth/Storage schemas untouched.');
