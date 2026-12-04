-- Executar somente este complemento no projeto AM3DBR existente.
-- Não modifica contadores, eventos, arquivos, registros ou funções de contabilização.
-- Consultas administrativas continuam pelas APIs autenticadas, com service_role.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';

DO $$
DECLARE
 t text; safe_anon text; safe_user text; private_columns text;
 r record; seq text; visited oid[] := '{}'::oid[]; private_names text[] := ARRAY['digital_models','model3d_models','digital_downloads','digital_download_history','model3d_download_events'];
BEGIN
 IF to_regclass('public.digital_models') IS NULL OR to_regprocedure('public.is_am3d_admin()') IS NULL THEN
  RAISE EXCEPTION 'Pré-requisito ausente: migrations anteriores da AM3DBR.';
 END IF;

 -- RLS protege linhas, não colunas. Revogar somente SELECT(downloads_count)
 -- não basta se o papel continuar com SELECT na tabela inteira.
 FOREACH t IN ARRAY ARRAY['digital_models','model3d_models'] LOOP
  IF to_regclass('public.'||t) IS NULL THEN CONTINUE; END IF;
  SELECT string_agg(quote_ident(a.attname),',' ORDER BY a.attnum) FILTER(WHERE a.attname NOT IN('downloads_count','download_count') AND has_column_privilege('anon',a.attrelid,a.attnum,'SELECT')),
         string_agg(quote_ident(a.attname),',' ORDER BY a.attnum) FILTER(WHERE a.attname NOT IN('downloads_count','download_count') AND has_column_privilege('authenticated',a.attrelid,a.attnum,'SELECT')),
         string_agg(quote_ident(a.attname),',' ORDER BY a.attnum) FILTER(WHERE a.attname IN('downloads_count','download_count'))
   INTO safe_anon,safe_user,private_columns FROM pg_catalog.pg_attribute a
   WHERE a.attrelid=to_regclass('public.'||t) AND a.attnum>0 AND NOT a.attisdropped;
  IF private_columns IS NULL THEN CONTINUE; END IF;
  EXECUTE format('REVOKE SELECT ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('REVOKE SELECT(%s) ON public.%I FROM PUBLIC,anon,authenticated',private_columns,t);
  IF safe_anon IS NOT NULL THEN EXECUTE format('GRANT SELECT(%s) ON public.%I TO anon',safe_anon,t); END IF;
  IF safe_user IS NOT NULL THEN EXECUTE format('GRANT SELECT(%s) ON public.%I TO authenticated',safe_user,t); END IF;
  EXECUTE format('GRANT SELECT ON public.%I TO service_role',t);
 END LOOP;

 -- Nenhum evento ou histórico analítico é público, nem o histórico do próprio
 -- usuário. Biblioteca, favoritos, projetos e direitos de acesso não são alterados.
 FOREACH t IN ARRAY ARRAY['digital_downloads','digital_download_history','model3d_download_events'] LOOP
  IF to_regclass('public.'||t) IS NULL THEN CONTINUE; END IF;
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS am3d_user_guard ON public.%I',t);
  EXECUTE format('DROP POLICY IF EXISTS am3d_download_statistics_guard ON public.%I',t);
  EXECUTE format('CREATE POLICY am3d_download_statistics_guard ON public.%I AS RESTRICTIVE FOR SELECT TO anon,authenticated USING(public.is_am3d_admin())',t);
  EXECUTE format('DROP POLICY IF EXISTS am3d_download_statistics_admin ON public.%I',t);
  EXECUTE format('CREATE POLICY am3d_download_statistics_admin ON public.%I FOR SELECT TO authenticated USING(public.is_am3d_admin())',t);
  EXECUTE format('REVOKE SELECT ON public.%I FROM PUBLIC,anon',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated,service_role',t);
  seq:=pg_get_serial_sequence('public.'||t,'id');
  IF seq IS NOT NULL THEN
   EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM PUBLIC,anon,authenticated',seq);
   EXECUTE format('GRANT ALL ON SEQUENCE %s TO service_role',seq);
  END IF;
 END LOOP;

 -- Views com permissões do proprietário podem contornar privilégios de coluna.
 -- Views normais passam a respeitar os privilégios/RLS do chamador. Consultas
 -- de metadados seguros continuam disponíveis; contadores não podem contorná-los.
 FOR r IN
  WITH RECURSIVE sensitive AS (
   SELECT a.attrelid AS relid,a.attnum::integer AS col FROM pg_catalog.pg_attribute a
   WHERE a.attrelid IN(to_regclass('public.digital_models'),to_regclass('public.model3d_models'))
     AND a.attname IN('downloads_count','download_count') AND NOT a.attisdropped
   UNION ALL SELECT c.oid,0 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN('digital_downloads','digital_download_history','model3d_download_events')
  ), locked AS (
   SELECT DISTINCT w.ev_class AS relid FROM pg_catalog.pg_rewrite w
    JOIN pg_catalog.pg_depend d ON d.classid='pg_rewrite'::regclass AND d.objid=w.oid
    JOIN sensitive s ON d.refobjid=s.relid AND (s.col=0 OR d.refobjsubid IN(0,s.col))
    JOIN pg_catalog.pg_class v ON v.oid=w.ev_class AND v.relkind IN('v','m')
   UNION
   SELECT w.ev_class FROM pg_catalog.pg_rewrite w
    JOIN pg_catalog.pg_depend d ON d.classid='pg_rewrite'::regclass AND d.objid=w.oid
    JOIN locked l ON d.refobjid=l.relid
    JOIN pg_catalog.pg_class v ON v.oid=w.ev_class AND v.relkind IN('v','m')
  ) SELECT n.nspname,c.relname,c.relkind FROM locked l JOIN pg_catalog.pg_class c ON c.oid=l.relid
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
 LOOP
  IF r.relkind='v' THEN
   EXECUTE format('ALTER VIEW %I.%I SET (security_invoker=true)',r.nspname,r.relname);
  ELSE
   EXECUTE format('REVOKE SELECT ON %I.%I FROM PUBLIC,anon,authenticated',r.nspname,r.relname);
   SELECT string_agg(quote_ident(a.attname),',') INTO private_columns FROM pg_catalog.pg_attribute a
    WHERE a.attrelid=to_regclass(format('%I.%I',r.nspname,r.relname)) AND a.attnum>0 AND NOT a.attisdropped;
   EXECUTE format('REVOKE SELECT(%s) ON %I.%I FROM PUBLIC,anon,authenticated',private_columns,r.nspname,r.relname);
  END IF;
  EXECUTE format('GRANT SELECT ON %I.%I TO service_role',r.nspname,r.relname);
  private_names:=array_append(private_names,r.relname);
 END LOOP;

 -- RPCs SECURITY DEFINER que leem essas relações/tipos não podem expor os dados
 -- com os privilégios do proprietário. Corpos e contabilização ficam intactos.
 -- Inclui wrappers por nome; funções invoker continuam sujeitas aos privilégios/RLS.
 LOOP
  t:=NULL;
  FOR r IN SELECT p.oid,p.proname,p.oid::regprocedure AS signature FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f' AND p.prosecdef AND p.prorettype<>'trigger'::regtype
      AND p.proname NOT IN('is_admin','is_am3d_admin')
      AND NOT (p.oid=ANY(visited))
      AND (p.prosrc ~* '\m(downloads_count|download_count)\M' OR EXISTS(
       SELECT 1 FROM unnest(private_names) name WHERE strpos(lower(p.prosrc),lower(name))>0
        OR strpos(lower(pg_get_function_result(p.oid)),lower(name))>0))
  LOOP
   EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC,anon,authenticated',r.signature);
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',r.signature);
   private_names:=array_append(private_names,r.proname);visited:=array_append(visited,r.oid);t:=r.proname;
  END LOOP;
  EXIT WHEN t IS NULL;
 END LOOP;
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;
