-- AM3DBR Studio v2 — executar integralmente após 202612030001 e 202612030002.
-- Adições somente; não apaga produtos, clientes, vendas, modelos ou objetos Storage.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';
DO $$ BEGIN
 IF to_regclass('public.digital_models') IS NULL OR to_regprocedure('public.is_am3d_admin()') IS NULL THEN
  RAISE EXCEPTION 'Execute primeiro a migration 202612030002_integracao_novo_site.sql.';
 END IF;
END $$;

-- Compatibilidade completa com o formulário de configurações. filters estava ausente
-- no projeto consultado; isso fazia todo o upsert e o SELECT público falharem.
ALTER TABLE public.store_settings
 ADD COLUMN IF NOT EXISTS store_name text DEFAULT 'AM3D Impressões',
 ADD COLUMN IF NOT EXISTS whatsapp text DEFAULT '',
 ADD COLUMN IF NOT EXISTS address text DEFAULT '',
 ADD COLUMN IF NOT EXISTS shipping_cost numeric(14,4) DEFAULT 0,
 ADD COLUMN IF NOT EXISTS free_shipping_threshold numeric(14,4) DEFAULT 0,
 ADD COLUMN IF NOT EXISTS instagram_url text DEFAULT 'https://www.instagram.com/am3dbr/',
 ADD COLUMN IF NOT EXISTS instagram_handle text DEFAULT '@am3dbr',
 ADD COLUMN IF NOT EXISTS facebook_url text DEFAULT '',
 ADD COLUMN IF NOT EXISTS contact_email text DEFAULT '',
 ADD COLUMN IF NOT EXISTS support_message text DEFAULT 'Olá! Vim pelo site da AM3D Impressões e gostaria de atendimento.',
 ADD COLUMN IF NOT EXISTS pix_discount_enabled boolean DEFAULT false,
 ADD COLUMN IF NOT EXISTS pix_discount_percent numeric(14,4) DEFAULT 0,
 ADD COLUMN IF NOT EXISTS welcome_coupon_enabled boolean DEFAULT false,
 ADD COLUMN IF NOT EXISTS welcome_coupon_code text DEFAULT '',
 ADD COLUMN IF NOT EXISTS welcome_coupon_discount numeric(14,4) DEFAULT 0,
 ADD COLUMN IF NOT EXISTS primary_color text DEFAULT '#f97316',
 ADD COLUMN IF NOT EXISTS banner_text text DEFAULT '',
 ADD COLUMN IF NOT EXISTS banner_image_url text DEFAULT '/images/mobile-banner-3d.webp',
 ADD COLUMN IF NOT EXISTS filters jsonb DEFAULT '[]'::jsonb,
 ADD COLUMN IF NOT EXISTS default_kwh_cost numeric(14,4) DEFAULT 0,
 ADD COLUMN IF NOT EXISTS default_profit_margin numeric(14,4) DEFAULT 0,
 ADD COLUMN IF NOT EXISTS default_production_deadline_days integer DEFAULT 5,
 ADD COLUMN IF NOT EXISTS pix_key text DEFAULT '',
 ADD COLUMN IF NOT EXISTS pix_receiver_name text DEFAULT '',
 ADD COLUMN IF NOT EXISTS pix_receiver_city text DEFAULT '',
 ADD COLUMN IF NOT EXISTS mobile_hero_subtitle text DEFAULT 'Peças em impressão 3D sob medida, articulados, decoração e presentes exclusivos.',
 ADD COLUMN IF NOT EXISTS mobile_hero_image_url text DEFAULT '/images/mobile-hero-3d.webp',
 ADD COLUMN IF NOT EXISTS mobile_banner_title text DEFAULT 'Tem uma ideia',
 ADD COLUMN IF NOT EXISTS mobile_banner_highlight text DEFAULT 'ou arquivo 3D?',
 ADD COLUMN IF NOT EXISTS mobile_banner_description text DEFAULT 'Envie sua referência, STL ou medida e receba seu orçamento rápido pelo WhatsApp.',
 ADD COLUMN IF NOT EXISTS mobile_banner_image_url text DEFAULT '/images/mobile-banner-3d.webp',
 ADD COLUMN IF NOT EXISTS mobile_primary_color text DEFAULT '#ffad47',
 ADD COLUMN IF NOT EXISTS mobile_bg_color text DEFAULT '#121212',
 ADD COLUMN IF NOT EXISTS mobile_card_color text DEFAULT '#1f1f1f',
 ADD COLUMN IF NOT EXISTS desktop_badge_text text DEFAULT 'Impressão 3D Premium',
 ADD COLUMN IF NOT EXISTS desktop_hero_headline text DEFAULT 'Transforme suas',
 ADD COLUMN IF NOT EXISTS desktop_hero_highlight text DEFAULT 'ideias em 3D',
 ADD COLUMN IF NOT EXISTS desktop_hero_subheadline text DEFAULT 'Peças personalizadas, chaveiros, decorações e articulados feitos com impressão 3D de alta precisão.',
 ADD COLUMN IF NOT EXISTS desktop_hero_image_url text DEFAULT '/images/am3d-logo.webp',
 ADD COLUMN IF NOT EXISTS pickup_enabled boolean DEFAULT false,
 ADD COLUMN IF NOT EXISTS pickup_address text DEFAULT '',
 ADD COLUMN IF NOT EXISTS fixed_shipping_enabled boolean DEFAULT false,
 ADD COLUMN IF NOT EXISTS shipping_on_request_enabled boolean DEFAULT true,
 ADD COLUMN IF NOT EXISTS origin_zip text DEFAULT '',
 ADD COLUMN IF NOT EXISTS extra_shipping_days integer DEFAULT 3,
 ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

ALTER TABLE public.studio_settings
 ADD COLUMN IF NOT EXISTS digital_commerce_enabled boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS user_asset_quota_bytes bigint NOT NULL DEFAULT 20971520;
ALTER TABLE public.digital_model_files ADD COLUMN IF NOT EXISTS print_metadata jsonb;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='studio_file_metadata_limit' AND conrelid='public.digital_model_files'::regclass) THEN
 ALTER TABLE public.digital_model_files ADD CONSTRAINT studio_file_metadata_limit CHECK(print_metadata IS NULL OR (jsonb_typeof(print_metadata)='object' AND octet_length(print_metadata::text)<=65536)); END IF; END $$;

CREATE TABLE IF NOT EXISTS public.studio_profiles (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 display_name text NOT NULL DEFAULT '' CHECK(length(display_name)<=100),
 avatar_asset_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.studio_profiles(user_id,display_name)
 SELECT id,left(coalesce(raw_user_meta_data->>'display_name',raw_user_meta_data->>'full_name',''),100)
 FROM auth.users ON CONFLICT(user_id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.studio_create_profile() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 INSERT INTO public.studio_profiles(user_id,display_name)
 VALUES(NEW.id,left(coalesce(NEW.raw_user_meta_data->>'display_name',NEW.raw_user_meta_data->>'full_name',''),100))
 ON CONFLICT(user_id) DO NOTHING;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.studio_create_profile() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS am3d_studio_profile_created ON auth.users;
CREATE TRIGGER am3d_studio_profile_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.studio_create_profile();

CREATE TABLE IF NOT EXISTS public.studio_library_items (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 model_id uuid NOT NULL REFERENCES public.digital_models(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,model_id)
);
CREATE TABLE IF NOT EXISTS public.studio_user_assets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 storage_path text NOT NULL UNIQUE CHECK(storage_path NOT LIKE '%..%' AND storage_path NOT LIKE '/%'),
 kind text NOT NULL CHECK(kind IN('svg','avatar')),
 file_name text NOT NULL CHECK(length(file_name)<=180),
 size_bytes bigint NOT NULL CHECK(size_bytes>0 AND size_bytes<=2097152),
 sha256 text NOT NULL CHECK(sha256~'^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_user_assets_owner ON public.studio_user_assets(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.digital_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), model_id uuid NOT NULL REFERENCES public.digital_models(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
 active boolean NOT NULL DEFAULT false, current_version_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS digital_templates_model ON public.digital_templates(model_id,active);
CREATE TABLE IF NOT EXISTS public.digital_template_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), template_id uuid NOT NULL REFERENCES public.digital_templates(id) ON DELETE RESTRICT,
 revision integer NOT NULL CHECK(revision>0), file_id uuid REFERENCES public.digital_model_files(id) ON DELETE SET NULL,
 source_bucket text NOT NULL CHECK(source_bucket IN('digital-files','model3d-files')),
 source_path text NOT NULL CHECK(source_path NOT LIKE '%..%' AND source_path NOT LIKE '/%'),
 source_sha256 text NOT NULL CHECK(source_sha256~'^[a-f0-9]{64}$'), source_format text NOT NULL CHECK(source_format IN('stl','3mf')),
 manifest jsonb NOT NULL CHECK(jsonb_typeof(manifest)='object' AND octet_length(manifest::text)<=262144),
 regions jsonb NOT NULL CHECK(jsonb_typeof(regions)='array' AND jsonb_array_length(regions) BETWEEN 1 AND 32 AND octet_length(regions::text)<=131072),
 format_version integer NOT NULL DEFAULT 1 CHECK(format_version=1),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(template_id,revision)
);
CREATE INDEX IF NOT EXISTS digital_template_source ON public.digital_template_versions(source_bucket,source_path);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='digital_templates_current_version_fkey' AND conrelid='public.digital_templates'::regclass) THEN
 ALTER TABLE public.digital_templates ADD CONSTRAINT digital_templates_current_version_fkey FOREIGN KEY(current_version_id) REFERENCES public.digital_template_versions(id) ON DELETE RESTRICT;
 END IF;
END $$;

ALTER TABLE public.model_configurations
 ADD COLUMN IF NOT EXISTS template_version_id uuid REFERENCES public.digital_template_versions(id) ON DELETE RESTRICT,
 ADD COLUMN IF NOT EXISTS format_version integer NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS model_configurations_template ON public.model_configurations(template_version_id);
CREATE TABLE IF NOT EXISTS public.studio_usage_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 model_id uuid REFERENCES public.digital_models(id) ON DELETE SET NULL,
 template_version_id uuid REFERENCES public.digital_template_versions(id) ON DELETE SET NULL,
 event_type text NOT NULL CHECK(event_type IN('preview','customization','export_original','export_stl','export_3mf','export_zip')),
 visitor_hash text NOT NULL CHECK(visitor_hash~'^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_usage_period ON public.studio_usage_events(created_at,event_type,model_id);

-- Tabelas pessoais: sem acesso implícito de outros usuários ou administrador.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['studio_profiles','studio_library_items','studio_user_assets'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM anon,authenticated',t);
 EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO authenticated',t);
 EXECUTE format('DROP POLICY IF EXISTS studio_v2_owner ON public.%I',t);
 EXECUTE format('CREATE POLICY studio_v2_owner ON public.%I FOR ALL TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid())',t);
 EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['digital_templates','digital_template_versions','studio_usage_events'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM anon,authenticated',t);
 EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 END LOOP;
END $$;
-- Escritas em assets passam pela API para preservar quota, MIME e path autorizado.
REVOKE INSERT,UPDATE,DELETE ON public.studio_user_assets FROM authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('studio-user-assets','studio-user-assets',false,2097152,ARRAY['image/svg+xml','image/webp'])
 ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=2097152,allowed_mime_types=ARRAY['image/svg+xml','image/webp'];
DROP POLICY IF EXISTS studio_v2_user_assets_guard ON storage.objects;
CREATE POLICY studio_v2_user_assets_guard ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(bucket_id<>'studio-user-assets') WITH CHECK(bucket_id<>'studio-user-assets');
-- A API verifica proprietário e quota e emite URLs curtas; não há acesso direto ao bucket privado.

CREATE OR REPLACE FUNCTION public.studio_storage_referenced(p_bucket text,p_path text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.digital_template_versions WHERE source_bucket=p_bucket AND source_path=p_path);
$$;
REVOKE ALL ON FUNCTION public.studio_storage_referenced(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_storage_referenced(text,text) TO service_role;

-- Snapshot de versão não pode ser retargetado para outro arquivo/caminho.
CREATE OR REPLACE FUNCTION public.studio_template_version_guard() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
 IF (to_jsonb(NEW)-'file_id') IS DISTINCT FROM (to_jsonb(OLD)-'file_id') OR (NEW.file_id IS NOT NULL AND NEW.file_id IS DISTINCT FROM OLD.file_id) THEN
 RAISE EXCEPTION 'Versão imutável: crie uma nova revisão.'; END IF;
 RETURN NEW; END $$;
DROP TRIGGER IF EXISTS studio_template_version_immutable ON public.digital_template_versions;
CREATE TRIGGER studio_template_version_immutable BEFORE UPDATE ON public.digital_template_versions
 FOR EACH ROW EXECUTE FUNCTION public.studio_template_version_guard();

CREATE TABLE IF NOT EXISTS public.studio_project_assets (
 configuration_id uuid NOT NULL REFERENCES public.model_configurations(id) ON DELETE CASCADE,
 asset_id uuid NOT NULL REFERENCES public.studio_user_assets(id) ON DELETE RESTRICT,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 PRIMARY KEY(configuration_id,asset_id)
);
CREATE TABLE IF NOT EXISTS public.studio_storage_cleanup (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket text NOT NULL CHECK(bucket IN('studio-user-assets','digital-files','studio-images')),
 path text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(bucket,path)
);
ALTER TABLE public.studio_project_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_storage_cleanup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.studio_project_assets,public.studio_storage_cleanup FROM anon,authenticated;
GRANT ALL ON public.studio_project_assets,public.studio_storage_cleanup TO service_role;
ALTER TABLE public.studio_storage_cleanup DROP CONSTRAINT IF EXISTS studio_storage_cleanup_bucket_check;
ALTER TABLE public.studio_storage_cleanup ADD CONSTRAINT studio_storage_cleanup_bucket_check CHECK(bucket IN('studio-user-assets','digital-files','studio-images'));
ALTER TABLE public.studio_storage_cleanup DROP CONSTRAINT IF EXISTS studio_storage_cleanup_path_key;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='studio_storage_cleanup_bucket_path_key' AND conrelid='public.studio_storage_cleanup'::regclass) THEN
 ALTER TABLE public.studio_storage_cleanup ADD CONSTRAINT studio_storage_cleanup_bucket_path_key UNIQUE(bucket,path); END IF; END $$;
CREATE OR REPLACE FUNCTION public.studio_queue_asset_cleanup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 INSERT INTO public.studio_storage_cleanup(bucket,path) VALUES('studio-user-assets',OLD.storage_path) ON CONFLICT(bucket,path) DO NOTHING;
 RETURN OLD; END $$;
DROP TRIGGER IF EXISTS studio_asset_deleted ON public.studio_user_assets;
CREATE TRIGGER studio_asset_deleted AFTER DELETE ON public.studio_user_assets FOR EACH ROW EXECUTE FUNCTION public.studio_queue_asset_cleanup();
CREATE OR REPLACE FUNCTION public.studio_queue_model_asset_cleanup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF TG_OP='UPDATE' AND OLD.storage_path IS NOT DISTINCT FROM NEW.storage_path AND OLD.storage_bucket IS NOT DISTINCT FROM NEW.storage_bucket THEN RETURN NEW; END IF;
 IF OLD.storage_bucket IN('digital-files','studio-images') AND NOT public.studio_storage_referenced(OLD.storage_bucket,OLD.storage_path)
 AND NOT EXISTS(SELECT 1 FROM public.digital_model_files WHERE storage_bucket=OLD.storage_bucket AND storage_path=OLD.storage_path)
 AND NOT EXISTS(SELECT 1 FROM public.digital_model_images WHERE storage_bucket=OLD.storage_bucket AND storage_path=OLD.storage_path) THEN
 INSERT INTO public.studio_storage_cleanup(bucket,path) VALUES(OLD.storage_bucket,OLD.storage_path) ON CONFLICT(bucket,path) DO NOTHING;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF; END $$;
DROP TRIGGER IF EXISTS studio_file_cleanup ON public.digital_model_files;
CREATE TRIGGER studio_file_cleanup AFTER DELETE OR UPDATE OF storage_path,storage_bucket ON public.digital_model_files FOR EACH ROW EXECUTE FUNCTION public.studio_queue_model_asset_cleanup();
DROP TRIGGER IF EXISTS studio_image_cleanup ON public.digital_model_images;
CREATE TRIGGER studio_image_cleanup AFTER DELETE OR UPDATE OF storage_path,storage_bucket ON public.digital_model_images FOR EACH ROW EXECUTE FUNCTION public.studio_queue_model_asset_cleanup();

CREATE OR REPLACE FUNCTION public.studio_reserve_user_asset(p_id uuid,p_user_id uuid,p_path text,p_kind text,p_name text,p_size bigint,p_sha256 text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE quota bigint; BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,9283));
 SELECT coalesce(user_asset_quota_bytes,20971520) INTO quota FROM public.studio_settings ORDER BY id LIMIT 1;
 IF p_path NOT LIKE p_user_id::text||'/%' OR p_size<=0 OR p_size>2097152 THEN RAISE EXCEPTION 'Asset inválido'; END IF;
 IF coalesce((SELECT sum(size_bytes) FROM public.studio_user_assets WHERE user_id=p_user_id),0)+p_size>coalesce(quota,20971520) THEN RAISE EXCEPTION 'Quota atingida'; END IF;
 INSERT INTO public.studio_user_assets(id,user_id,storage_path,kind,file_name,size_bytes,sha256)
 VALUES(p_id,p_user_id,p_path,p_kind,p_name,p_size,p_sha256);
END $$;
REVOKE ALL ON FUNCTION public.studio_reserve_user_asset(uuid,uuid,text,text,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_reserve_user_asset(uuid,uuid,text,text,text,bigint,text) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_template_source_guard() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE source public.digital_model_files; expected_model uuid; BEGIN
 SELECT * INTO source FROM public.digital_model_files WHERE id=NEW.file_id FOR SHARE;
 SELECT model_id INTO expected_model FROM public.digital_templates WHERE id=NEW.template_id;
 IF source.id IS NULL OR source.model_id IS DISTINCT FROM expected_model OR source.storage_bucket IS DISTINCT FROM NEW.source_bucket OR source.storage_path IS DISTINCT FROM NEW.source_path OR source.format IS DISTINCT FROM NEW.source_format THEN
 RAISE EXCEPTION 'O arquivo de origem mudou. Importe novamente antes de salvar o template.'; END IF;
 RETURN NEW; END $$;
DROP TRIGGER IF EXISTS studio_template_source_matches ON public.digital_template_versions;
CREATE TRIGGER studio_template_source_matches BEFORE INSERT ON public.digital_template_versions FOR EACH ROW EXECUTE FUNCTION public.studio_template_source_guard();

CREATE OR REPLACE FUNCTION public.studio_preview_budget(p_hash text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE attempts integer; BEGIN
 IF p_hash !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 DELETE FROM public.studio_download_limits WHERE window_start<now()-interval '2 days';
 INSERT INTO public.studio_download_limits(visitor_hash,window_start,attempts) VALUES(p_hash,now(),1)
 ON CONFLICT(visitor_hash) DO UPDATE SET
 attempts=CASE WHEN studio_download_limits.window_start<now()-interval '1 hour' THEN 1 ELSE studio_download_limits.attempts+1 END,
 window_start=CASE WHEN studio_download_limits.window_start<now()-interval '1 hour' THEN now() ELSE studio_download_limits.window_start END
 RETURNING studio_download_limits.attempts INTO attempts;
 RETURN attempts<=120;
END $$;
REVOKE ALL ON FUNCTION public.studio_preview_budget(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_preview_budget(text) TO service_role;

-- Autenticação é removida pelo Auth Admin API; este trigger só remove os dados
-- pessoais do próprio titular e preserva os totais agregados dos modelos.
CREATE OR REPLACE FUNCTION public.studio_remove_personal_data() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 DELETE FROM public.model_configurations WHERE user_id=OLD.id;
 DELETE FROM public.digital_favorites WHERE user_id=OLD.id;
 DELETE FROM public.digital_entitlements WHERE user_id=OLD.id;
 DELETE FROM public.digital_download_history WHERE user_id=OLD.id;
 UPDATE public.digital_downloads SET user_id=NULL WHERE user_id=OLD.id;
 DELETE FROM public.login_logs WHERE email=OLD.email;
 RETURN OLD; END $$;
REVOKE ALL ON FUNCTION public.studio_remove_personal_data() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS am3d_studio_account_deleted ON auth.users;
CREATE TRIGGER am3d_studio_account_deleted BEFORE DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.studio_remove_personal_data();

ALTER TABLE public.digital_templates ADD COLUMN IF NOT EXISTS draft_version_id uuid REFERENCES public.digital_template_versions(id) ON DELETE RESTRICT;
CREATE OR REPLACE FUNCTION public.studio_save_template(p_template_id uuid,p_model_id uuid,p_title text,p_file_id uuid,p_sha256 text,p_manifest jsonb,p_regions jsonb,p_publish boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE tid uuid; revision integer; vid uuid:=gen_random_uuid(); source public.digital_model_files; BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_model_id::text,721));
 SELECT * INTO source FROM public.digital_model_files WHERE id=p_file_id AND model_id=p_model_id FOR SHARE;
 IF source.id IS NULL OR source.format NOT IN('stl','3mf') THEN RAISE EXCEPTION 'Arquivo inválido'; END IF;
 IF p_template_id IS NULL THEN
 INSERT INTO public.digital_templates(model_id,title) VALUES(p_model_id,p_title) RETURNING id INTO tid;
 ELSE SELECT id INTO tid FROM public.digital_templates WHERE id=p_template_id AND model_id=p_model_id FOR UPDATE;
 END IF;
 IF tid IS NULL THEN RAISE EXCEPTION 'Template inválido'; END IF;
 SELECT coalesce(max(v.revision),0)+1 INTO revision FROM public.digital_template_versions v WHERE template_id=tid;
 INSERT INTO public.digital_template_versions(id,template_id,revision,file_id,source_bucket,source_path,source_sha256,source_format,manifest,regions)
 VALUES(vid,tid,revision,p_file_id,source.storage_bucket,source.storage_path,p_sha256,source.format,p_manifest,p_regions);
 IF p_publish THEN
 UPDATE public.digital_templates SET active=false,updated_at=now() WHERE model_id=p_model_id AND id<>tid AND active;
 UPDATE public.digital_templates SET title=p_title,current_version_id=vid,draft_version_id=NULL,active=true,updated_at=now() WHERE id=tid;
 UPDATE public.digital_models SET is_customizable=true WHERE id=p_model_id;
 ELSE UPDATE public.digital_templates SET title=p_title,draft_version_id=vid,updated_at=now() WHERE id=tid;
 END IF;
 RETURN jsonb_build_object('id',tid,'versionId',vid,'revision',revision,'published',p_publish);
END $$;
REVOKE ALL ON FUNCTION public.studio_save_template(uuid,uuid,text,uuid,text,jsonb,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_save_template(uuid,uuid,text,uuid,text,jsonb,jsonb,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_save_project(p_id uuid,p_user_id uuid,p_version_id uuid,p_title text,p_params jsonb,p_asset_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result public.model_configurations; version public.digital_template_versions; model uuid; BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,9283));
 IF length(p_title) NOT BETWEEN 1 AND 120 OR octet_length(p_params::text)>131072 OR jsonb_typeof(p_params)<>'object' THEN RAISE EXCEPTION 'Projeto inválido'; END IF;
 IF p_id IS NULL AND (SELECT count(*) FROM public.model_configurations WHERE user_id=p_user_id)>=100 THEN RAISE EXCEPTION 'Limite de projetos atingido'; END IF;
 SELECT * INTO version FROM public.digital_template_versions WHERE id=p_version_id;
 SELECT model_id INTO model FROM public.digital_templates WHERE id=version.template_id;
 IF version.id IS NULL THEN RAISE EXCEPTION 'Versão inválida'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(p_asset_ids) a WHERE NOT EXISTS(SELECT 1 FROM public.studio_user_assets WHERE id=a AND user_id=p_user_id AND kind='svg')) THEN RAISE EXCEPTION 'Arquivo de outro proprietário'; END IF;
 IF p_id IS NULL THEN INSERT INTO public.model_configurations(user_id,model_id,generator_slug,title,params,template_version_id,format_version)
 VALUES(p_user_id,model,'prepared-model',p_title,p_params,p_version_id,1) RETURNING * INTO result;
 ELSE UPDATE public.model_configurations SET title=p_title,params=p_params,updated_at=now()
 WHERE id=p_id AND user_id=p_user_id AND template_version_id=p_version_id RETURNING * INTO result;
 END IF;
 IF result.id IS NULL THEN RAISE EXCEPTION 'Projeto inválido ou versão diferente'; END IF;
 DELETE FROM public.studio_project_assets WHERE configuration_id=result.id AND user_id=p_user_id;
 INSERT INTO public.studio_project_assets(configuration_id,asset_id,user_id) SELECT result.id,a,p_user_id FROM unnest(p_asset_ids) a ON CONFLICT DO NOTHING;
 RETURN to_jsonb(result);
END $$;
REVOKE ALL ON FUNCTION public.studio_save_project(uuid,uuid,uuid,text,jsonb,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_save_project(uuid,uuid,uuid,text,jsonb,uuid[]) TO service_role;
CREATE OR REPLACE FUNCTION public.studio_duplicate_project(p_id uuid,p_user_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE source public.model_configurations; result public.model_configurations; BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,9283));
 IF (SELECT count(*) FROM public.model_configurations WHERE user_id=p_user_id)>=100 THEN RAISE EXCEPTION 'Limite de projetos atingido'; END IF;
 SELECT * INTO source FROM public.model_configurations WHERE id=p_id AND user_id=p_user_id;
 IF source.id IS NULL THEN RAISE EXCEPTION 'Projeto não encontrado'; END IF;
 INSERT INTO public.model_configurations(user_id,model_id,generator_slug,title,params,template_version_id,format_version)
 VALUES(p_user_id,source.model_id,source.generator_slug,left(source.title||' — cópia',120),source.params,source.template_version_id,source.format_version) RETURNING * INTO result;
 INSERT INTO public.studio_project_assets(configuration_id,asset_id,user_id) SELECT result.id,asset_id,p_user_id FROM public.studio_project_assets WHERE configuration_id=source.id;
 RETURN to_jsonb(result);
END $$;
REVOKE ALL ON FUNCTION public.studio_duplicate_project(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_duplicate_project(uuid,uuid) TO service_role;
-- O JWT de administrador também não deve permitir SELECT direto em projetos alheios.
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['model_configurations','digital_favorites','digital_download_history','digital_entitlements'] LOOP
 EXECUTE format('DROP POLICY IF EXISTS am3d_user_guard ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_user_guard ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING(user_id=auth.uid())',t);
END LOOP; END $$;

CREATE OR REPLACE FUNCTION public.studio_v2_stats(p_from date DEFAULT NULL,p_to date DEFAULT NULL) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH events AS(SELECT * FROM public.studio_usage_events WHERE (p_from IS NULL OR created_at>=p_from) AND (p_to IS NULL OR created_at<p_to+1)),
 periods AS(SELECT (created_at AT TIME ZONE 'UTC')::date AS day,count(*) FILTER(WHERE event_type='preview') previews,
 count(*) FILTER(WHERE event_type LIKE 'export_%') exports FROM events GROUP BY 1),
 popular AS(SELECT e.model_id,m.title,count(*) attempts FROM events e LEFT JOIN public.digital_models m ON m.id=e.model_id
 WHERE event_type LIKE 'export_%' GROUP BY e.model_id,m.title ORDER BY attempts DESC LIMIT 10)
 SELECT jsonb_build_object(
 'registeredUsers',(SELECT count(*) FROM auth.users),
 'savedModels',(SELECT count(*) FROM public.studio_library_items),
 'personalProjects',(SELECT count(*) FROM public.model_configurations),
 'preparedProjects',(SELECT count(*) FROM public.model_configurations WHERE template_version_id IS NOT NULL),
 'previewsPrepared',(SELECT count(*) FROM events WHERE event_type='preview'),
 'stlExportsReported',(SELECT count(*) FROM events WHERE event_type='export_stl'),
 'projectExportsReported',(SELECT count(*) FROM events WHERE event_type='export_3mf'),
 'zipExportsReported',(SELECT count(*) FROM events WHERE event_type='export_zip'),
 'originalExportsReported',(SELECT count(*) FROM events WHERE event_type='export_original'),
 'pendingCleanup',(SELECT count(*) FROM public.studio_storage_cleanup),
 'personalAssetBytes',(SELECT coalesce(sum(size_bytes),0) FROM public.studio_user_assets),
 'mostFavorited',coalesce((SELECT jsonb_agg(to_jsonb(f)) FROM (SELECT id,title,favorites_count FROM public.digital_models WHERE active AND NOT archived_demo ORDER BY favorites_count DESC LIMIT 10) f),'[]'::jsonb),
 'mostCustomized',coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT t.model_id,m.title,count(*) projects FROM public.model_configurations c JOIN public.digital_template_versions v ON v.id=c.template_version_id JOIN public.digital_templates t ON t.id=v.template_id JOIN public.digital_models m ON m.id=t.model_id GROUP BY t.model_id,m.title ORDER BY count(*) DESC LIMIT 10) c),'[]'::jsonb),
 'eventsByDay',coalesce((SELECT jsonb_agg(to_jsonb(periods) ORDER BY day) FROM periods),'[]'::jsonb),
 'mostExported',coalesce((SELECT jsonb_agg(to_jsonb(popular)) FROM popular),'[]'::jsonb)
 ); $$;
REVOKE ALL ON FUNCTION public.studio_v2_stats(date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_v2_stats(date,date) TO service_role;
CREATE OR REPLACE FUNCTION public.studio_admin_user_counts(p_user_ids uuid[]) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('userId',u.id,'projects',(SELECT count(*) FROM public.model_configurations WHERE user_id=u.id),
 'savedModels',(SELECT count(*) FROM public.studio_library_items WHERE user_id=u.id),
 'favorites',(SELECT count(*) FROM public.digital_favorites WHERE user_id=u.id))), '[]'::jsonb)
 FROM auth.users u WHERE u.id=ANY(p_user_ids); $$;
REVOKE ALL ON FUNCTION public.studio_admin_user_counts(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_admin_user_counts(uuid[]) TO service_role;
CREATE TABLE IF NOT EXISTS public.login_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text,success boolean,ip_address text,user_agent text,created_at timestamptz DEFAULT now());
ALTER TABLE public.login_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS studio_v2_logs_admin ON public.login_logs;
CREATE POLICY studio_v2_logs_admin ON public.login_logs AS RESTRICTIVE FOR ALL TO anon,authenticated USING(public.is_am3d_admin()) WITH CHECK(public.is_am3d_admin());

-- Quotas e integridade também se aplicam ao acesso REST direto: nenhum cliente
-- consegue criar projetos ilimitados ou inserir metadados de arquivo de terceiros.
CREATE OR REPLACE FUNCTION public.studio_configuration_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,9283));
 IF TG_OP='UPDATE' AND (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.template_version_id IS DISTINCT FROM OLD.template_version_id) THEN RAISE EXCEPTION 'Proprietário e revisão são imutáveis'; END IF;
 IF TG_OP='INSERT' AND (SELECT count(*) FROM public.model_configurations WHERE user_id=NEW.user_id)>=100 THEN RAISE EXCEPTION 'Limite de projetos atingido'; END IF;
 IF octet_length(NEW.params::text)>131072 OR jsonb_typeof(NEW.params)<>'object' THEN RAISE EXCEPTION 'Parâmetros inválidos'; END IF;
 NEW.updated_at=now(); RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS studio_configuration_limits ON public.model_configurations;
CREATE TRIGGER studio_configuration_limits BEFORE INSERT OR UPDATE ON public.model_configurations FOR EACH ROW EXECUTE FUNCTION public.studio_configuration_guard();
-- Preparados são gravados exclusivamente pela API que verifica versão e assets.
DROP POLICY IF EXISTS studio_prepared_write_guard ON public.model_configurations;
CREATE POLICY studio_prepared_write_guard ON public.model_configurations AS RESTRICTIVE FOR ALL TO authenticated
 USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid() AND template_version_id IS NULL);
-- Sem escrita direta de perfil: avatar e dono são validados na API.
REVOKE INSERT,UPDATE,DELETE ON public.studio_profiles FROM authenticated;
DROP POLICY IF EXISTS studio_saved_public_guard ON public.studio_library_items;
CREATE POLICY studio_saved_public_guard ON public.studio_library_items AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(
 user_id=auth.uid() AND EXISTS(SELECT 1 FROM public.digital_models WHERE id=model_id AND active AND NOT archived_demo AND is_free AND price=0));

CREATE OR REPLACE FUNCTION public.studio_save_generator_project(p_user_id uuid,p_model_id uuid,p_generator text,p_title text,p_params jsonb,p_asset_id uuid DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE result public.model_configurations; BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,9283));
 IF p_generator NOT IN('chaveiro-retangular','chaveiro-logotipo','chaveiro-nfc') OR length(p_title)>120 OR jsonb_typeof(p_params)<>'object' OR octet_length(p_params::text)>131072 OR p_params ? 'svgContent' THEN RAISE EXCEPTION 'Configuração inválida'; END IF;
 IF p_asset_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.studio_user_assets WHERE id=p_asset_id AND user_id=p_user_id AND kind='svg') THEN RAISE EXCEPTION 'Arquivo de outro proprietário'; END IF;
 INSERT INTO public.model_configurations(user_id,model_id,generator_slug,title,params) VALUES(p_user_id,p_model_id,p_generator,p_title,p_params) RETURNING * INTO result;
 IF p_asset_id IS NOT NULL THEN INSERT INTO public.studio_project_assets(configuration_id,asset_id,user_id) VALUES(result.id,p_asset_id,p_user_id); END IF;
 RETURN to_jsonb(result); END $$;
REVOKE ALL ON FUNCTION public.studio_save_generator_project(uuid,uuid,text,text,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_save_generator_project(uuid,uuid,text,text,jsonb,uuid) TO service_role;
REVOKE INSERT,UPDATE ON public.model_configurations FROM authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
