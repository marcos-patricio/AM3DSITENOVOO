-- Diagnóstico somente leitura. Execute no mesmo projeto configurado na Hostinger.
-- Não contém dados de clientes, chaves, tokens ou conteúdo de arquivos.
SELECT current_database() AS database_name, current_user AS database_role, now() AS checked_at;
WITH expected(column_name) AS (VALUES
 ('filters'),('mobile_primary_color'),('mobile_bg_color'),('mobile_card_color'),
 ('mobile_hero_subtitle'),('mobile_hero_image_url'),('mobile_banner_title'),
 ('mobile_banner_highlight'),('mobile_banner_description'),('mobile_banner_image_url'),
 ('desktop_badge_text'),('desktop_hero_headline'),('desktop_hero_highlight'),
 ('desktop_hero_subheadline'),('desktop_hero_image_url'),('default_kwh_cost'),
 ('default_profit_margin'),('default_production_deadline_days'),('pix_key'),
 ('pix_receiver_name'),('pix_receiver_city'))
SELECT e.column_name, c.data_type, c.column_default, c.column_name IS NOT NULL AS present
FROM expected e LEFT JOIN information_schema.columns c
 ON c.table_schema='public' AND c.table_name='store_settings' AND c.column_name=e.column_name
ORDER BY e.column_name;
SELECT id AS selected_settings_row FROM public.store_settings ORDER BY id LIMIT 1;
SELECT count(*) AS settings_row_count FROM public.store_settings;
WITH expected(name) AS (VALUES('studio_profiles'),('studio_library_items'),('studio_user_assets'),
 ('digital_templates'),('digital_template_versions'),('studio_usage_events'),('model_configurations'),('studio_project_assets'),('studio_storage_cleanup'))
SELECT e.name, c.oid IS NOT NULL AS present, c.relrowsecurity AS rls_enabled
FROM expected e LEFT JOIN pg_class c ON c.oid=to_regclass('public.'||e.name);
SELECT tablename,policyname,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname IN('public','storage') AND (tablename IN('studio_profiles','studio_library_items',
 'studio_user_assets','digital_templates','digital_template_versions','studio_usage_events','model_configurations')
 OR policyname LIKE 'studio_v2_%') ORDER BY tablename,policyname;
SELECT proname,prosecdef,proconfig FROM pg_proc JOIN pg_namespace n ON n.oid=pronamespace
WHERE n.nspname='public' AND proname IN('is_am3d_admin','studio_record_download',
 'studio_record_user_download','studio_stats','studio_storage_referenced','studio_template_version_guard',
 'studio_save_project','studio_save_generator_project','studio_save_template','studio_duplicate_project',
 'studio_reserve_user_asset','studio_preview_budget','studio_v2_stats','studio_admin_user_counts','studio_configuration_guard');
SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets
WHERE id IN('digital-files','studio-images','model3d-files','model3d-images','studio-user-assets');
SELECT column_name,data_type FROM information_schema.columns
WHERE table_schema='public' AND table_name='studio_settings'
 AND column_name IN('digital_commerce_enabled','user_asset_quota_bytes');
-- Se um campo existir aqui mas a API informar PGRST204, confira o project-ref em
-- NEXT_PUBLIC_SUPABASE_URL e execute a migration completa (inclui NOTIFY de schema).
SELECT column_name,data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='digital_model_files' AND column_name='print_metadata';
