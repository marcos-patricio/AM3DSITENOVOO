-- Opcional: executar no SQL Editor para conferir o estado REAL sem modificá-lo.
BEGIN READ ONLY;
SET LOCAL statement_timeout='30s';

-- Todas as tabelas expostas: RLS desligado exige revisão.
SELECT n.nspname AS schema,c.relname AS table_name,c.relrowsecurity AS rls,
       has_table_privilege('anon',c.oid,'SELECT') AS anon_select,
       has_table_privilege('authenticated',c.oid,'INSERT') AS user_insert,
       has_table_privilege('authenticated',c.oid,'UPDATE') AS user_update
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN('public','storage') AND c.relkind IN('r','p') ORDER BY 1,2;

-- Inclui políticas permissivas/restritivas e expressões efetivas.
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_catalog.pg_policies WHERE schemaname IN('public','storage') ORDER BY 1,2,3;

-- Funções definer: conferir search_path e EXECUTE público. Funções públicas de
-- leitura como am3d_store_enabled/is_admin são intencionais; não revogar em massa.
SELECT p.oid::regprocedure AS function_name,p.prosecdef AS security_definer,p.proconfig,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS user_execute
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prokind='f' ORDER BY 1;

-- Buckets de arquivos, rascunhos, templates, fotos Studio e assets devem ser
-- privados; o bucket institucional images pode ser público por projeto.
SELECT id,name,public,file_size_limit,allowed_mime_types FROM storage.buckets ORDER BY id;

-- Estatísticas não podem ganhar acesso pela tabela inteira ou views definer.
SELECT table_schema,table_name,column_name,grantee,privilege_type
FROM information_schema.column_privileges
WHERE table_schema='public' AND grantee IN('anon','authenticated','PUBLIC')
AND (column_name IN('download_count','downloads_count') OR table_name IN('digital_downloads','digital_download_history','model3d_download_events'))
ORDER BY 2,3,4;
SELECT n.nspname,c.relname,c.relkind,c.reloptions FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN('v','m') ORDER BY 1,2;
ROLLBACK;
