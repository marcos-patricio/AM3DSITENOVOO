-- Complemento para o estado real conferido pelo security_advisor_preflight_readonly.sql.
-- Executar integralmente SOMENTE após revisão/homologação. Não executa SQL histórico.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';
SELECT pg_advisory_xact_lock(hashtextextended('am3d-security-advisor',9005));

-- Conferir ANTES de recriar helpers ou tocar ACL. Uma reaplicação nunca adota
-- alterações posteriores como se fossem parte da revisão original.
DO $$ DECLARE saved record; actual jsonb; BEGIN
 IF to_regclass('am3d_security_private.advisor_rollback') IS NOT NULL THEN
  EXECUTE 'SELECT true AS present,after_state,rolled_back_at FROM am3d_security_private.advisor_rollback WHERE version=$1'
   INTO saved USING '202612040005';
  IF saved.present THEN
   IF saved.rolled_back_at IS NOT NULL THEN RAISE EXCEPTION 'Esta revisão já sofreu rollback: preparar nova revisão antes de reaplicar.'; END IF;
   IF saved.after_state IS NULL THEN RAISE EXCEPTION 'Snapshot existente incompleto: revisão manual necessária.'; END IF;
   EXECUTE 'SELECT am3d_security_private.advisor_state()' INTO actual;
   IF actual IS DISTINCT FROM saved.after_state THEN RAISE EXCEPTION 'Reaplicação recusada: objetos alvo mudaram depois da migration; snapshot preservado.'; END IF;
  END IF;
 END IF;
END $$;

DO $$ DECLARE item record; body text; role_name text; BEGIN
 FOR item IN SELECT * FROM (VALUES
  ('public.is_admin()','boolean'),('public.generate_category_slugs()','trigger'),
  ('public.rls_auto_enable()','event_trigger'),('public.am3d_store_enabled()','boolean'),
  ('public.am3d_update_store_settings(jsonb)','jsonb'),('public.studio_configuration_guard()','trigger'),
  ('public.studio_queue_asset_cleanup()','trigger'),('public.studio_queue_model_asset_cleanup()','trigger')
 ) expected(signature,result_type) LOOP
  IF to_regprocedure(item.signature) IS NULL OR (SELECT prorettype FROM pg_catalog.pg_proc WHERE oid=to_regprocedure(item.signature))<>to_regtype(item.result_type) THEN
   RAISE EXCEPTION 'Pré-requisito incompatível: %. Execute o diagnóstico de leitura.',item.signature;
  END IF;
 END LOOP;
 SELECT lower(regexp_replace(prosrc,'[[:space:]()]','','g')) INTO body FROM pg_catalog.pg_proc WHERE oid='public.is_admin()'::regprocedure;
 IF body NOT IN (
  lower(regexp_replace($expected$BEGIN RETURN (auth.jwt() ->> 'email' = 'marcos.patricio1998@gmail.com'); END;$expected$,'[[:space:]()]','','g')),
  lower(regexp_replace($hardened$BEGIN RETURN EXISTS(SELECT 1 FROM auth.users u WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND pg_catalog.lower(u.email)='marcos.patricio1998@gmail.com'); END;$hardened$,'[[:space:]()]','','g'))
 ) THEN
  RAISE EXCEPTION 'is_admin customizada: não substituir sem nova revisão.';
 END IF;
 SELECT lower(regexp_replace(prosrc,'[[:space:]]','','g')) INTO body FROM pg_catalog.pg_proc WHERE oid='public.generate_category_slugs()'::regprocedure;
 IF body NOT IN(
  lower(regexp_replace($old$BEGIN IF NEW.slug IS NULL OR NEW.slug = '' THEN NEW.slug := lower(regexp_replace(NEW.name, '[^a-zA-Z0-9]+', '-', 'g')); NEW.slug := trim(both '-' from NEW.slug); END IF; RETURN NEW; END;$old$,'[[:space:]]','','g')),
  lower(regexp_replace($new$BEGIN IF NEW.slug IS NULL OR NEW.slug = '' THEN NEW.slug := pg_catalog.lower(pg_catalog.regexp_replace(NEW.name, '[^a-zA-Z0-9]+', '-', 'g')); NEW.slug := pg_catalog.btrim(NEW.slug, '-'); END IF; RETURN NEW; END;$new$,'[[:space:]]','','g'))
 ) THEN RAISE EXCEPTION 'Trigger de slug customizado: conferir o diagnóstico antes de aplicar.'; END IF;
 SELECT lower(regexp_replace(prosrc,'[[:space:]()]','','g')) INTO body FROM pg_catalog.pg_proc WHERE oid='public.am3d_store_enabled()'::regprocedure;
 IF body<>lower(regexp_replace($expected$SELECT coalesce((SELECT store_enabled FROM public.store_settings ORDER BY id LIMIT 1),false);$expected$,'[[:space:]()]','','g')) THEN
  RAISE EXCEPTION 'am3d_store_enabled customizada: revisão necessária antes de mudar o contexto.';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc WHERE oid='public.am3d_update_store_settings(jsonb)'::regprocedure AND prosecdef
  AND strpos(lower(regexp_replace(prosrc,'[[:space:]]','','g')),'ifnotpublic.is_am3d_admin()thenraiseexception')>0) THEN
  RAISE EXCEPTION 'RPC administrativa sem o guard esperado.';
 END IF;
 FOR item IN SELECT unnest(ARRAY['public.login_logs','storage.objects','public.customer_addresses','public.digital_template_versions',
  'public.digital_templates','public.model3d_download_limits','public.studio_project_assets','public.studio_storage_cleanup','public.studio_usage_events']) AS relation LOOP
  IF to_regclass(item.relation) IS NULL THEN RAISE EXCEPTION 'Tabela pré-requisito ausente: %',item.relation; END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='images' AND public) THEN RAISE EXCEPTION 'Bucket images não está no estado público esperado.'; END IF;
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF NOT has_column_privilege(role_name,'public.store_settings','store_enabled','SELECT') OR NOT has_column_privilege(role_name,'public.store_settings','id','SELECT') THEN
   RAISE EXCEPTION 'Leitura mínima de store_settings ausente para %: não alterar o helper sem revisão.',role_name;
  END IF;
 END LOOP;
END $$;

-- Snapshot estrutural privado, imutável na reaplicação. Não contém linhas de usuários.
CREATE SCHEMA IF NOT EXISTS am3d_security_private;
REVOKE ALL ON SCHEMA am3d_security_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE IF NOT EXISTS am3d_security_private.advisor_rollback (
 version text PRIMARY KEY,before_state jsonb NOT NULL,after_state jsonb,
 captured_at timestamptz NOT NULL DEFAULT now(),rolled_back_at timestamptz
);
ALTER TABLE am3d_security_private.advisor_rollback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON am3d_security_private.advisor_rollback FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION am3d_security_private.advisor_state() RETURNS jsonb
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
WITH functions AS (
 SELECT p.*,n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN('is_admin','generate_category_slugs','rls_auto_enable','am3d_store_enabled',
  'am3d_update_store_settings','studio_configuration_guard','studio_queue_asset_cleanup','studio_queue_model_asset_cleanup')
), relations AS (
 SELECT c.*,n.nspname FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE (n.nspname='public' AND c.relname IN('login_logs','customer_addresses','digital_template_versions','digital_templates',
  'model3d_download_limits','studio_project_assets','studio_storage_cleanup','studio_usage_events')) OR(n.nspname='storage' AND c.relname='objects')
)
SELECT jsonb_build_object(
 'functions',coalesce((SELECT jsonb_agg(jsonb_build_object('signature',format('%I.%I(%s)',f.nspname,f.proname,pg_get_function_identity_arguments(f.oid)),
  'definition',pg_get_functiondef(f.oid),'acl',coalesce((SELECT jsonb_agg(jsonb_build_object('role',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
   'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY a.grantee,a.privilege_type)
   FROM aclexplode(CASE WHEN f.proacl IS NULL THEN acldefault('f',f.proowner) WHEN cardinality(f.proacl)>0 THEN f.proacl END)a),'[]'::jsonb)) ORDER BY f.oid) FROM functions f),'[]'::jsonb),
 'tables',coalesce((SELECT jsonb_agg(jsonb_build_object('schema',r.nspname,'name',r.relname,'rls',r.relrowsecurity,
  'acl',coalesce((SELECT jsonb_agg(jsonb_build_object('role',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
   'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY a.grantee,a.privilege_type)
   FROM aclexplode(CASE WHEN r.relacl IS NULL THEN acldefault('r',r.relowner) WHEN cardinality(r.relacl)>0 THEN r.relacl END)a),'[]'::jsonb),
  'columns',coalesce((SELECT jsonb_agg(jsonb_build_object('name',c.attname,'acl',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'role',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable)
   ORDER BY a.grantee,a.privilege_type) FROM aclexplode(CASE WHEN cardinality(c.attacl)>0 THEN c.attacl END)a),'[]'::jsonb)) ORDER BY c.attnum)
   FROM pg_catalog.pg_attribute c WHERE c.attrelid=r.oid AND c.attnum>0 AND NOT c.attisdropped),'[]'::jsonb)) ORDER BY r.oid) FROM relations r),'[]'::jsonb),
 'policies',coalesce((SELECT jsonb_agg(to_jsonb(pol) ORDER BY pol.schemaname,pol.tablename,pol.policyname)
  FROM pg_catalog.pg_policies pol WHERE (pol.schemaname='public' AND pol.tablename='login_logs') OR(pol.schemaname='storage' AND pol.tablename='objects')),'[]'::jsonb)
);
$$;
REVOKE ALL ON FUNCTION am3d_security_private.advisor_state() FROM PUBLIC,anon,authenticated,service_role;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM am3d_security_private.advisor_rollback WHERE version='202612040005' AND rolled_back_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Esta revisão já sofreu rollback: preparar nova revisão antes de reaplicar.';
 END IF;
END $$;
INSERT INTO am3d_security_private.advisor_rollback(version,before_state)
 VALUES('202612040005',am3d_security_private.advisor_state()) ON CONFLICT(version) DO NOTHING;

-- Confirmação vem da fonte protegida, nunca de user_metadata/email_verified.
-- DEFINER é necessário somente para essa consulta; nenhum dado pessoal é retornado.
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 RETURN EXISTS(SELECT 1 FROM auth.users u WHERE u.id=auth.uid()
  AND u.email_confirmed_at IS NOT NULL AND pg_catalog.lower(u.email)='marcos.patricio1998@gmail.com');
END;
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon,authenticated,service_role;

-- É um TRIGGER real, não a função void do arquivo histórico. Não executa UPDATE em categorias.
CREATE OR REPLACE FUNCTION public.generate_category_slugs() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.slug IS NULL OR NEW.slug = '' THEN
  NEW.slug := pg_catalog.lower(pg_catalog.regexp_replace(NEW.name, '[^a-zA-Z0-9]+', '-', 'g'));
  NEW.slug := pg_catalog.btrim(NEW.slug, '-');
 END IF;
 RETURN NEW;
END;
$$;

-- store_settings já possui SELECT público por projeto. O helper não precisa elevar privilégios.
ALTER FUNCTION public.am3d_store_enabled() SECURITY INVOKER;
REVOKE ALL ON FUNCTION public.am3d_store_enabled() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.am3d_store_enabled() TO anon,authenticated,service_role;
-- O ator deve continuar vindo do JWT da sessão admin; não trocar por service_role.
REVOKE ALL ON FUNCTION public.am3d_update_store_settings(jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.am3d_update_store_settings(jsonb) TO authenticated;

-- Não presumir que os grants bastam: provar que a RLS real não esconde a
-- configuração ao retirar SECURITY DEFINER. Falha cancela a transação inteira.
DO $$ DECLARE role_name text; expected_count bigint; actual_count bigint; expected boolean; actual boolean; claims text; BEGIN
 SELECT count(id) INTO expected_count FROM public.store_settings;
 IF expected_count=0 THEN RAISE EXCEPTION 'Configurações da loja ausentes.'; END IF;
 expected:=public.am3d_store_enabled(); claims:=current_setting('request.jwt.claims',true);
 PERFORM set_config('request.jwt.claims','{}',true);
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  EXECUTE format('SET LOCAL ROLE %I',role_name);
  SELECT count(id) INTO actual_count FROM public.store_settings;
  actual:=public.am3d_store_enabled();
  RESET ROLE;
  IF actual_count<>expected_count OR actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'RLS real de store_settings incompatível com helper invoker para %',role_name; END IF;
 END LOOP;
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
END $$;

DO $$ DECLARE signature text; role_name text; BEGIN
 FOREACH signature IN ARRAY ARRAY['public.rls_auto_enable()','public.generate_category_slugs()',
  'public.studio_configuration_guard()','public.studio_queue_asset_cleanup()','public.studio_queue_model_asset_cleanup()'] LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',signature);
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF has_function_privilege(role_name,signature,'EXECUTE') THEN
    RAISE EXCEPTION 'EXECUTE herdado ainda ativo em % para %. Rever memberships/grants antes de aplicar.',signature,role_name;
   END IF;
  END LOOP;
 END LOOP;
END $$;

-- Login legítimo é registrado pela API com service_role. Clientes não fabricam registros.
DROP POLICY IF EXISTS "System can insert login logs" ON public.login_logs;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.login_logs FROM PUBLIC,anon,authenticated;
GRANT INSERT ON public.login_logs TO service_role;
DO $$ DECLARE col record; BEGIN
 FOR col IN SELECT attname FROM pg_catalog.pg_attribute WHERE attrelid='public.login_logs'::regclass AND attnum>0 AND NOT attisdropped LOOP
  EXECUTE format('REVOKE INSERT(%I),UPDATE(%I),REFERENCES(%I) ON public.login_logs FROM PUBLIC,anon,authenticated',col.attname,col.attname,col.attname);
 END LOOP;
END $$;

-- Público por URL, não por listagem REST. Políticas reais antigas também liberavam escrita!
DROP POLICY IF EXISTS "Imagens publicas" ON storage.objects;
DROP POLICY IF EXISTS "Permitir upload de imagens" ON storage.objects;
DROP POLICY IF EXISTS "Permitir update de imagens" ON storage.objects;
DROP POLICY IF EXISTS "Permitir delete de imagens" ON storage.objects;
DROP POLICY IF EXISTS am3d_images_guard ON storage.objects;
CREATE POLICY am3d_images_guard ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(bucket_id<>'images' OR public.is_am3d_admin()) WITH CHECK(bucket_id<>'images' OR public.is_am3d_admin());
DROP POLICY IF EXISTS am3d_images_admin ON storage.objects;
CREATE POLICY am3d_images_admin ON storage.objects FOR ALL TO authenticated
 USING(bucket_id='images' AND public.is_am3d_admin()) WITH CHECK(bucket_id='images' AND public.is_am3d_admin());

-- Backend-only: não acrescentar políticas permissivas apenas para apagar sugestões do Advisor.
DO $$ DECLARE name text; col record; BEGIN
 FOREACH name IN ARRAY ARRAY['customer_addresses','digital_template_versions','digital_templates','model3d_download_limits',
  'studio_project_assets','studio_storage_cleanup','studio_usage_events'] LOOP
  IF EXISTS(SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename=name) THEN
   RAISE EXCEPTION 'Tabela % ganhou políticas não presentes no diagnóstico: revisão necessária.',name;
  END IF;
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',name);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',name);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',name);
  FOR col IN SELECT attname FROM pg_catalog.pg_attribute WHERE attrelid=to_regclass('public.'||name) AND attnum>0 AND NOT attisdropped LOOP
   EXECUTE format('REVOKE SELECT(%I),INSERT(%I),UPDATE(%I),REFERENCES(%I) ON public.%I FROM PUBLIC,anon,authenticated',col.attname,col.attname,col.attname,col.attname,name);
  END LOOP;
 END LOOP;
END $$;

DO $$ DECLARE role_name text; name text; col record; BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF has_table_privilege(role_name,'public.login_logs','INSERT') THEN RAISE EXCEPTION 'INSERT herdado em login_logs para %',role_name; END IF;
  FOR col IN SELECT attname FROM pg_catalog.pg_attribute WHERE attrelid='public.login_logs'::regclass AND attnum>0 AND NOT attisdropped LOOP
   IF has_column_privilege(role_name,'public.login_logs',col.attname,'INSERT') THEN RAISE EXCEPTION 'INSERT de coluna herdado em login_logs'; END IF;
  END LOOP;
  FOREACH name IN ARRAY ARRAY['customer_addresses','digital_template_versions','digital_templates','model3d_download_limits',
   'studio_project_assets','studio_storage_cleanup','studio_usage_events'] LOOP
   IF has_table_privilege(role_name,'public.'||name,'SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Permissão herdada na tabela privada % para %',name,role_name; END IF;
   FOR col IN SELECT attname FROM pg_catalog.pg_attribute WHERE attrelid=to_regclass('public.'||name) AND attnum>0 AND NOT attisdropped LOOP
    IF has_column_privilege(role_name,'public.'||name,col.attname,'SELECT,INSERT,UPDATE,REFERENCES') THEN RAISE EXCEPTION 'Permissão de coluna herdada na tabela privada %',name; END IF;
   END LOOP;
  END LOOP;
 END LOOP;
END $$;

-- Também recusar um arquivo revisado sob a mesma versão já aplicada:
-- ele não pode produzir outro resultado e manter um after_state antigo inválido.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM am3d_security_private.advisor_rollback
  WHERE version='202612040005' AND after_state IS NOT NULL
  AND after_state IS DISTINCT FROM am3d_security_private.advisor_state()) THEN
  RAISE EXCEPTION 'Revisão incompatível com snapshot já aplicado: preparar nova migration, sem sobrescrever o snapshot.';
 END IF;
END $$;
UPDATE am3d_security_private.advisor_rollback SET after_state=am3d_security_private.advisor_state()
 WHERE version='202612040005' AND after_state IS NULL;
NOTIFY pgrst,'reload schema';
COMMIT;
