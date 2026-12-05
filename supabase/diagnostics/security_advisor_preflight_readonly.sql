-- Somente metadados, sem dados pessoais/chaves. Devolve um único JSON.
BEGIN READ ONLY;
SET LOCAL statement_timeout='30s';
SELECT jsonb_build_object(
  'functions',(SELECT coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) FROM (SELECT p.oid::regprocedure AS signature,l.lanname,p.prosecdef,p.proconfig,
       pg_get_userbyid(p.proowner) AS owner,p.prorettype::regtype AS returns,
       pg_get_functiondef(p.oid) AS definition,p.proacl
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
JOIN pg_catalog.pg_language l ON l.oid=p.prolang
WHERE n.nspname='public' AND p.proname IN(
 'is_admin','generate_category_slugs','rls_auto_enable','am3d_store_enabled',
 'am3d_update_store_settings','studio_configuration_guard',
 'studio_queue_asset_cleanup','studio_queue_model_asset_cleanup')
ORDER BY 1) result),
  'function_acl',(SELECT coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) FROM (SELECT p.oid::regprocedure AS signature,
       CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
       pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
WHERE n.nspname='public' AND p.proname IN('is_admin','generate_category_slugs',
 'rls_auto_enable','am3d_store_enabled','am3d_update_store_settings',
 'studio_configuration_guard','studio_queue_asset_cleanup','studio_queue_model_asset_cleanup')
ORDER BY 1,2) result),
  'role_memberships',(SELECT coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) FROM (SELECT r.rolname AS role_name,parent.rolname AS inherited_role,m.admin_option
FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.member
JOIN pg_catalog.pg_roles parent ON parent.oid=m.roleid
WHERE r.rolname IN('anon','authenticated','service_role') ORDER BY 1,2) result),
  'triggers',(SELECT coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) FROM (SELECT t.tgrelid::regclass AS table_name,t.tgname,p.oid::regprocedure AS function_name,
       t.tgenabled,pg_get_triggerdef(t.oid,true) AS definition
FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid
WHERE NOT t.tgisinternal AND p.pronamespace='public'::regnamespace ORDER BY 1,2) result),
  'event_triggers',(SELECT coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) FROM (SELECT e.evtname,e.evtevent,e.evtenabled,p.oid::regprocedure AS function_name,e.evttags
FROM pg_catalog.pg_event_trigger e JOIN pg_catalog.pg_proc p ON p.oid=e.evtfoid ORDER BY 1) result),
  'policies',(SELECT coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) FROM (SELECT pol.schemaname,pol.tablename,pol.policyname,pol.permissive,pol.roles,pol.cmd,
       pol.qual,pol.with_check
FROM pg_catalog.pg_policies pol
WHERE (pol.schemaname='public' AND pol.tablename IN('login_logs','customer_addresses',
 'digital_template_versions','digital_templates','model3d_download_limits',
 'studio_project_assets','studio_storage_cleanup','studio_usage_events'))
OR (pol.schemaname='storage' AND pol.tablename IN('objects','buckets')) ORDER BY 1,2,3) result),
  'columns',(SELECT coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) FROM (SELECT n.nspname,c.relname,a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod) AS type_name
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
WHERE n.nspname='public' AND c.relname IN('customer_addresses','login_logs','categories') ORDER BY 1,2,a.attnum) result),
  'auth_confirmation_columns',(SELECT coalesce(jsonb_agg(jsonb_build_object('column',attname,'type',format_type(atttypid,atttypmod))),'[]'::jsonb)
FROM pg_catalog.pg_attribute WHERE attrelid='auth.users'::regclass AND attname IN('id','email','email_confirmed_at') AND NOT attisdropped),
  'login_log_constraints',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',conname,'definition',pg_get_constraintdef(oid))),'[]'::jsonb)
FROM pg_catalog.pg_constraint WHERE conrelid='public.login_logs'::regclass),
  'storage_helpers',(SELECT coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) FROM (-- Confere a disponibilidade das helpers Storage sem supor a versão instalada.
SELECT p.oid::regprocedure AS signature,pg_get_functiondef(p.oid) AS definition
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='storage' AND p.proname IN('operation','allow_only_operation','allow_any_operation')) result)
) AS security_advisor_preflight;
ROLLBACK;
