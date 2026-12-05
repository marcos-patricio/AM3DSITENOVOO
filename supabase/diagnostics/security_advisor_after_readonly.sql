-- Executar como proprietário, APÓS aplicar 202612040005. Somente metadados.
BEGIN READ ONLY;
SET LOCAL statement_timeout='30s';
WITH functions AS (
 SELECT p.oid,p.proname,p.prosecdef,p.proconfig FROM pg_catalog.pg_proc p
 JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN('is_admin','generate_category_slugs','rls_auto_enable',
 'am3d_store_enabled','am3d_update_store_settings','studio_configuration_guard','studio_queue_asset_cleanup','studio_queue_model_asset_cleanup')
), roles AS (SELECT unnest(ARRAY['anon','authenticated','service_role']) AS name),
tables AS (
 SELECT c.oid,c.relname,c.relrowsecurity FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relname IN('customer_addresses','digital_template_versions','digital_templates',
 'model3d_download_limits','studio_project_assets','studio_storage_cleanup','studio_usage_events','login_logs')
)
SELECT jsonb_build_object(
 'functions',(SELECT jsonb_agg(jsonb_build_object('name',f.oid::regprocedure::text,'security_definer',f.prosecdef,
  'config',f.proconfig,'execute',(SELECT jsonb_object_agg(r.name,has_function_privilege(r.name,f.oid,'EXECUTE')) FROM roles r)) ORDER BY f.proname) FROM functions f),
 'tables',(SELECT jsonb_agg(jsonb_build_object('name',t.relname,'rls',t.relrowsecurity,
  'policies',(SELECT count(*) FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename=t.relname),
  'privileges',(SELECT jsonb_object_agg(r.name,jsonb_build_object('select',has_table_privilege(r.name,t.oid,'SELECT'),
   'insert',has_table_privilege(r.name,t.oid,'INSERT'),'update',has_table_privilege(r.name,t.oid,'UPDATE'),
   'delete',has_table_privilege(r.name,t.oid,'DELETE'))) FROM roles r)) ORDER BY t.relname) FROM tables t),
 'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY schemaname,tablename,policyname) FROM pg_catalog.pg_policies p
  WHERE(schemaname='storage' AND tablename='objects') OR(schemaname='public' AND tablename='login_logs')),
 'images_public',(SELECT public FROM storage.buckets WHERE id='images'),
 'snapshot',(SELECT jsonb_build_object('version',version,'applied',after_state IS NOT NULL,'rolled_back',rolled_back_at IS NOT NULL,
  'unchanged_since_apply',after_state=am3d_security_private.advisor_state())
  FROM am3d_security_private.advisor_rollback WHERE version='202612040005')
) AS security_advisor_after;
ROLLBACK;
