-- Complemento de 202612030002 + 202612040001. Não executar novamente os SQL antigos.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';
DO $$ BEGIN
 IF to_regprocedure('public.am3d_create_order(jsonb)') IS NULL OR to_regclass('public.studio_profiles') IS NULL THEN
  RAISE EXCEPTION 'As migrations de integração e Studio v2 são pré-requisitos.';
 END IF;
END $$;

ALTER TABLE public.store_settings ADD COLUMN IF NOT EXISTS store_enabled boolean NOT NULL DEFAULT true;
UPDATE public.store_settings SET store_enabled=true WHERE store_enabled IS NULL;
ALTER TABLE public.store_settings ALTER COLUMN store_enabled SET DEFAULT true, ALTER COLUMN store_enabled SET NOT NULL;
INSERT INTO public.store_settings(id,store_enabled)
 SELECT '00000000-0000-0000-0000-000000000000'::uuid,true WHERE NOT EXISTS(SELECT 1 FROM public.store_settings);

CREATE OR REPLACE FUNCTION public.am3d_store_enabled() RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT store_enabled FROM public.store_settings ORDER BY id LIMIT 1),false);
$$;
REVOKE ALL ON FUNCTION public.am3d_store_enabled() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.am3d_store_enabled() TO anon,authenticated,service_role;

CREATE TABLE IF NOT EXISTS public.store_mode_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 administrator_user_id uuid,
 changed_at timestamptz NOT NULL DEFAULT now(),
 previous_enabled boolean NOT NULL,
 new_enabled boolean NOT NULL
);
ALTER TABLE public.store_mode_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_mode_audit FROM anon,authenticated;
GRANT SELECT ON public.store_mode_audit TO authenticated;
DROP POLICY IF EXISTS am3d_mode_audit_admin ON public.store_mode_audit;
CREATE POLICY am3d_mode_audit_admin ON public.store_mode_audit FOR SELECT TO authenticated USING(public.is_am3d_admin());
CREATE OR REPLACE FUNCTION public.am3d_audit_store_mode() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF OLD.store_enabled IS DISTINCT FROM NEW.store_enabled THEN
  INSERT INTO public.store_mode_audit(administrator_user_id,previous_enabled,new_enabled)
   VALUES(auth.uid(),OLD.store_enabled,NEW.store_enabled);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.am3d_audit_store_mode() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS am3d_store_mode_audit ON public.store_settings;
CREATE TRIGGER am3d_store_mode_audit AFTER UPDATE OF store_enabled ON public.store_settings
 FOR EACH ROW EXECUTE FUNCTION public.am3d_audit_store_mode();

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS am3d_settings_public_mode_read ON public.store_settings;
CREATE POLICY am3d_settings_public_mode_read ON public.store_settings FOR SELECT TO anon,authenticated USING(true);
GRANT SELECT ON public.store_settings TO anon,authenticated;
DO $$ DECLARE op text; BEGIN
 FOREACH op IN ARRAY ARRAY['INSERT','UPDATE','DELETE'] LOOP
  EXECUTE format('DROP POLICY IF EXISTS %I ON public.store_settings','am3d_settings_guard_'||lower(op));
  EXECUTE format('CREATE POLICY %I ON public.store_settings AS RESTRICTIVE FOR %s TO anon,authenticated %s',
   'am3d_settings_guard_'||lower(op),op,CASE op WHEN 'INSERT' THEN 'WITH CHECK(public.is_am3d_admin())'
   WHEN 'UPDATE' THEN 'USING(public.is_am3d_admin()) WITH CHECK(public.is_am3d_admin())' ELSE 'USING(public.is_am3d_admin())' END);
 END LOOP;
END $$;

-- RPC autenticada: o ator vem do JWT verificado, nunca de parâmetros do navegador.
CREATE OR REPLACE FUNCTION public.am3d_update_store_settings(p_patch jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE sid uuid; cols text; result jsonb; allowed text[]:=ARRAY[
 'store_enabled','store_name','whatsapp','address','shipping_cost','free_shipping_threshold',
 'instagram_url','instagram_handle','facebook_url','contact_email','support_message',
 'pix_discount_enabled','pix_discount_percent','welcome_coupon_enabled','welcome_coupon_code','welcome_coupon_discount',
 'primary_color','banner_text','banner_image_url','filters','default_kwh_cost','default_profit_margin','default_production_deadline_days',
 'pix_key','pix_receiver_name','pix_receiver_city','mobile_hero_subtitle','mobile_hero_image_url','mobile_banner_title',
 'mobile_banner_highlight','mobile_banner_description','mobile_banner_image_url','mobile_primary_color','mobile_bg_color','mobile_card_color',
 'desktop_badge_text','desktop_hero_headline','desktop_hero_highlight','desktop_hero_subheadline','desktop_hero_image_url',
 'pickup_enabled','pickup_address','fixed_shipping_enabled','shipping_on_request_enabled','origin_zip','extra_shipping_days'];
BEGIN
 IF NOT public.is_am3d_admin() THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_patch) IS DISTINCT FROM 'object' OR octet_length(p_patch::text)>32768 THEN RAISE EXCEPTION 'Invalid settings'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_patch)k WHERE NOT k=ANY(allowed)) THEN RAISE EXCEPTION 'Unknown settings field'; END IF;
 IF p_patch?'store_enabled' AND jsonb_typeof(p_patch->'store_enabled') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'store_enabled must be boolean'; END IF;
 SELECT id INTO sid FROM public.store_settings ORDER BY id LIMIT 1 FOR UPDATE;
 IF sid IS NULL THEN RAISE EXCEPTION 'Settings unavailable'; END IF;
 SELECT string_agg(format('%I',k),',' ORDER BY k) INTO cols FROM jsonb_object_keys(p_patch)k;
 IF cols IS NULL THEN SELECT to_jsonb(s) INTO result FROM public.store_settings s WHERE id=sid; RETURN result; END IF;
 EXECUTE format('UPDATE public.store_settings SET (%s)=(SELECT %s FROM jsonb_populate_record(NULL::public.store_settings,$1)) WHERE id=$2 RETURNING to_jsonb(store_settings.*)',cols,cols)
  INTO result USING p_patch,sid;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.am3d_update_store_settings(jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.am3d_update_store_settings(jsonb) TO authenticated;

-- Políticas restritivas não são contornadas por políticas permissivas antigas.
DO $$ DECLARE t text; op text; rule text; BEGIN
 FOREACH t IN ARRAY ARRAY['products','categories','product_filters','orders','carts','coupons','quotes'] LOOP
  IF to_regclass('public.'||t) IS NULL THEN CONTINUE; END IF;
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS am3d_store_admin ON public.%I',t);
  EXECUTE format('CREATE POLICY am3d_store_admin ON public.%I FOR ALL TO authenticated USING(public.is_am3d_admin()) WITH CHECK(public.is_am3d_admin())',t);
  IF t IN('products','categories','product_filters') THEN
   rule:='public.is_am3d_admin() OR (public.am3d_store_enabled()';
   IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=t AND column_name='active') THEN rule:=rule||' AND coalesce(active,false)'; END IF;
   rule:=rule||')';
   EXECUTE format('DROP POLICY IF EXISTS am3d_store_public_read ON public.%I',t);
   EXECUTE format('CREATE POLICY am3d_store_public_read ON public.%I FOR SELECT TO anon,authenticated USING(%s)',t,rule);
   EXECUTE format('GRANT SELECT ON public.%I TO anon,authenticated',t);
  ELSE rule:='public.is_am3d_admin()'; END IF;
  EXECUTE format('DROP POLICY IF EXISTS am3d_store_read_guard ON public.%I',t);
  EXECUTE format('CREATE POLICY am3d_store_read_guard ON public.%I AS RESTRICTIVE FOR SELECT TO anon,authenticated USING(%s)',t,rule);
  FOREACH op IN ARRAY ARRAY['INSERT','UPDATE','DELETE'] LOOP
   EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I','am3d_store_write_guard_'||lower(op),t);
   EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR %s TO anon,authenticated %s',
    'am3d_store_write_guard_'||lower(op),t,op,CASE op WHEN 'INSERT' THEN 'WITH CHECK(public.is_am3d_admin())'
    WHEN 'UPDATE' THEN 'USING(public.is_am3d_admin()) WITH CHECK(public.is_am3d_admin())' ELSE 'USING(public.is_am3d_admin())' END);
  END LOOP;
 END LOOP;
END $$;

-- O lock SHARE fica até o COMMIT do pedido e conflita com o UPDATE que fecha a loja.
-- A desativação espera pedidos já em gravação; após seu COMMIT, novos pedidos falham.
CREATE OR REPLACE FUNCTION public.am3d_require_store_open() RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE enabled boolean; BEGIN
 SELECT store_enabled INTO enabled FROM public.store_settings ORDER BY id LIMIT 1 FOR SHARE;
 IF enabled IS DISTINCT FROM true THEN RAISE EXCEPTION 'STORE_CLOSED' USING ERRCODE='P0001'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.am3d_require_store_open() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.am3d_require_store_open() TO service_role;

-- Mantém integralmente a implementação comercial instalada e acrescenta só o gate.
DO $$ DECLARE original text; updated text; BEGIN
 original:=pg_get_functiondef('public.am3d_create_order(jsonb)'::regprocedure);
 IF position('PERFORM public.am3d_require_store_open();' IN original)=0 THEN
  updated:=regexp_replace(original,'\mBEGIN\M',E'BEGIN\n PERFORM public.am3d_require_store_open();','i');
  IF updated=original THEN RAISE EXCEPTION 'Implementação do checkout não reconhecida; nenhuma alteração aplicada.'; END IF;
  EXECUTE updated;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.am3d_create_order(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.am3d_create_order(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.am3d_guard_new_order() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF NOT public.is_am3d_admin() THEN PERFORM public.am3d_require_store_open(); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.am3d_guard_new_order() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS am3d_store_order_guard ON public.orders;
CREATE TRIGGER am3d_store_order_guard BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.am3d_guard_new_order();

NOTIFY pgrst,'reload schema';
COMMIT;
