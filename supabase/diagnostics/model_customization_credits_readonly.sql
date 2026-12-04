BEGIN READ ONLY;
SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns
 WHERE table_schema='public' AND (table_name,column_name) IN (('digital_models','original_download_allowed'),('studio_settings','credits_enabled'));
SELECT credits_enabled FROM public.studio_settings;
SELECT conname,pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.studio_settings'::regclass AND conname='studio_credits_not_available';
SELECT c.relname,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relname IN('digital_models','studio_settings','digital_templates','digital_template_versions','model_configurations');
SELECT tablename,policyname,roles,cmd FROM pg_policies WHERE schemaname='public'
 AND tablename IN('digital_models','studio_settings','digital_templates','digital_template_versions','model_configurations');
SELECT count(*) AS text_only_template_versions FROM public.digital_template_versions v WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(v.regions) r WHERE r->>'textOnly'='true');
COMMIT;
