-- Somente leitura: não exibe senhas, cookies, tokens ou dados de clientes.
BEGIN READ ONLY;
SELECT column_name,data_type,is_nullable,column_default FROM information_schema.columns
 WHERE table_schema='public' AND table_name='store_settings' AND column_name='store_enabled';
SELECT id,store_enabled FROM public.store_settings ORDER BY id;
SELECT routine_name,security_type FROM information_schema.routines WHERE routine_schema='public'
 AND routine_name IN('am3d_store_enabled','am3d_update_store_settings','am3d_require_store_open','am3d_guard_new_order');
SELECT tablename,policyname,permissive,roles,cmd FROM pg_policies WHERE schemaname='public'
 AND (policyname LIKE 'am3d_store_%' OR policyname LIKE 'am3d_settings_guard_%' OR policyname='am3d_mode_audit_admin');
SELECT position('PERFORM public.am3d_require_store_open();' IN pg_get_functiondef('public.am3d_create_order(jsonb)'::regprocedure))>0 AS checkout_gate_installed;
SELECT trigger_name,event_object_table FROM information_schema.triggers WHERE trigger_name IN('am3d_store_order_guard','am3d_store_mode_audit');
SELECT count(*) AS mode_changes,max(changed_at) AS last_change FROM public.store_mode_audit;
SELECT has_function_privilege('anon','public.am3d_update_store_settings(jsonb)','EXECUTE') AS anon_can_change_mode,
 has_function_privilege('authenticated','public.am3d_create_order(jsonb)','EXECUTE') AS user_can_call_checkout_directly;
COMMIT;
