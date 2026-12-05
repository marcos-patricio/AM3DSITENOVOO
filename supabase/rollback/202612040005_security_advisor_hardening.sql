-- EMERGÊNCIA somente. Restaura permissões/políticas anteriores, inclusive as vulneráveis.
-- Não executa DML nas tabelas da aplicação nem restaura/apaga registros de usuários.
-- Exige snapshot da aplicação desta migration; recusa drift posterior nos objetos alvo.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';
SELECT pg_advisory_xact_lock(hashtextextended('am3d-security-advisor',9005));
DO $$
DECLARE backup record; item jsonb; permission jsonb; col jsonb; policy record;
 original jsonb; current_state jsonb; identity text; role_sql text; roles_sql text;
BEGIN
 SELECT * INTO backup FROM am3d_security_private.advisor_rollback WHERE version='202612040005' FOR UPDATE;
 IF NOT FOUND OR backup.after_state IS NULL THEN RAISE EXCEPTION 'Snapshot de rollback ausente ou incompleto.'; END IF;
 IF backup.rolled_back_at IS NOT NULL THEN RAISE NOTICE 'Rollback já aplicado.'; RETURN; END IF;
 current_state:=am3d_security_private.advisor_state();
 IF current_state IS DISTINCT FROM backup.after_state THEN
  RAISE EXCEPTION 'Os objetos alvo mudaram depois da migration. Não sobrescrever mudanças posteriores: revisar o rollback.';
 END IF;
 original:=backup.before_state;

 FOR item IN SELECT value FROM jsonb_array_elements(original->'functions') LOOP
  EXECUTE item->>'definition';
  identity:=item->>'signature';
  -- Remover grants atuais inclusive de PUBLIC, depois restaurar exatamente os
  -- privilégios efetivos/grant options capturados (sem inventar acesso novo).
  FOR permission IN SELECT value FROM jsonb_array_elements(
   (SELECT f->'acl' FROM jsonb_array_elements(am3d_security_private.advisor_state()->'functions')f WHERE f->>'signature'=identity)) LOOP
   role_sql:=CASE WHEN permission->>'role'='PUBLIC' THEN 'PUBLIC' ELSE quote_ident(permission->>'role') END;
   EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %s',identity,role_sql);
  END LOOP;
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',identity);
  FOR permission IN SELECT value FROM jsonb_array_elements(item->'acl') LOOP
   role_sql:=CASE WHEN permission->>'role'='PUBLIC' THEN 'PUBLIC' ELSE quote_ident(permission->>'role') END;
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %s%s',identity,role_sql,CASE WHEN(permission->>'grantable')::boolean THEN ' WITH GRANT OPTION' ELSE '' END);
  END LOOP;
 END LOOP;

 FOR item IN SELECT value FROM jsonb_array_elements(original->'tables') LOOP
  IF item->>'schema'='storage' THEN CONTINUE; END IF; -- A migration não muda ACL do Storage.
  identity:=format('%I.%I',item->>'schema',item->>'name');
  SELECT t INTO current_state FROM jsonb_array_elements(am3d_security_private.advisor_state()->'tables')t
   WHERE t->>'schema'=item->>'schema' AND t->>'name'=item->>'name';
  FOR permission IN SELECT value FROM jsonb_array_elements(current_state->'acl') LOOP
   role_sql:=CASE WHEN permission->>'role'='PUBLIC' THEN 'PUBLIC' ELSE quote_ident(permission->>'role') END;
   EXECUTE format('REVOKE ALL ON TABLE %s FROM %s',identity,role_sql);
  END LOOP;
  EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC',identity);
  FOR col IN SELECT value FROM jsonb_array_elements(current_state->'columns') LOOP
   FOR permission IN SELECT value FROM jsonb_array_elements(col->'acl') LOOP
    role_sql:=CASE WHEN permission->>'role'='PUBLIC' THEN 'PUBLIC' ELSE quote_ident(permission->>'role') END;
    EXECUTE format('REVOKE SELECT(%I),INSERT(%I),UPDATE(%I),REFERENCES(%I) ON TABLE %s FROM %s',col->>'name',col->>'name',col->>'name',col->>'name',identity,role_sql);
   END LOOP;
  END LOOP;
  FOR permission IN SELECT value FROM jsonb_array_elements(item->'acl') LOOP
   role_sql:=CASE WHEN permission->>'role'='PUBLIC' THEN 'PUBLIC' ELSE quote_ident(permission->>'role') END;
   EXECUTE format('GRANT %s ON TABLE %s TO %s%s',permission->>'privilege',identity,role_sql,CASE WHEN(permission->>'grantable')::boolean THEN ' WITH GRANT OPTION' ELSE '' END);
  END LOOP;
  FOR col IN SELECT value FROM jsonb_array_elements(item->'columns') LOOP
   FOR permission IN SELECT value FROM jsonb_array_elements(col->'acl') LOOP
    role_sql:=CASE WHEN permission->>'role'='PUBLIC' THEN 'PUBLIC' ELSE quote_ident(permission->>'role') END;
    EXECUTE format('GRANT %s(%I) ON TABLE %s TO %s%s',permission->>'privilege',col->>'name',identity,role_sql,CASE WHEN(permission->>'grantable')::boolean THEN ' WITH GRANT OPTION' ELSE '' END);
   END LOOP;
  END LOOP;
  EXECUTE format('ALTER TABLE %s %s ROW LEVEL SECURITY',identity,CASE WHEN(item->>'rls')::boolean THEN 'ENABLE' ELSE 'DISABLE' END);
 END LOOP;

 FOR policy IN SELECT schemaname,tablename,policyname FROM pg_catalog.pg_policies
  WHERE(schemaname='public' AND tablename='login_logs') OR(schemaname='storage' AND tablename='objects') LOOP
  EXECUTE format('DROP POLICY %I ON %I.%I',policy.policyname,policy.schemaname,policy.tablename);
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(original->'policies') LOOP
  SELECT string_agg(CASE WHEN r='public' THEN 'PUBLIC' ELSE quote_ident(r) END,',') INTO roles_sql FROM jsonb_array_elements_text(item->'roles')r;
  EXECUTE format('CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s%s%s',item->>'policyname',item->>'schemaname',item->>'tablename',item->>'permissive',item->>'cmd',roles_sql,
   CASE WHEN item->>'qual' IS NOT NULL THEN ' USING ('||(item->>'qual')||')' ELSE '' END,
   CASE WHEN item->>'with_check' IS NOT NULL THEN ' WITH CHECK ('||(item->>'with_check')||')' ELSE '' END);
 END LOOP;
 IF am3d_security_private.advisor_state() IS DISTINCT FROM original THEN RAISE EXCEPTION 'Rollback não reproduziu o estado estrutural original: transação cancelada.'; END IF;
 UPDATE am3d_security_private.advisor_rollback SET rolled_back_at=now() WHERE version='202612040005';
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
