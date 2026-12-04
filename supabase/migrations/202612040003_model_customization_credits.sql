-- Complemento único; não reaplicar migrations anteriores.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';
DO $$ BEGIN
 IF to_regclass('public.digital_template_versions') IS NULL THEN RAISE EXCEPTION 'Studio v2 é pré-requisito.'; END IF;
END $$;
ALTER TABLE public.digital_models ADD COLUMN IF NOT EXISTS original_download_allowed boolean NOT NULL DEFAULT true;
ALTER TABLE public.studio_settings ADD COLUMN IF NOT EXISTS credits_enabled boolean NOT NULL DEFAULT false;
-- Exportação local não é uma cobrança segura. A ativação é indisponível nesta etapa.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.studio_settings'::regclass AND conname='studio_credits_not_available') THEN
  ALTER TABLE public.studio_settings ADD CONSTRAINT studio_credits_not_available CHECK (credits_enabled=false);
 END IF;
END $$;
COMMENT ON COLUMN public.digital_models.original_download_allowed IS 'Permite a entrega oficial do original. A origem do template continua acessível à personalização autorizada; não é proteção anticópia.';
COMMENT ON COLUMN public.studio_settings.credits_enabled IS 'Reservado e obrigatoriamente desativado até existir entrega/cobrança server-side atômica. Independente da loja física.';
NOTIFY pgrst,'reload schema';
COMMIT;
