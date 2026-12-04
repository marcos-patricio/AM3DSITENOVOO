-- AM3DBR: complemento para o novo site. Executar INTEIRO no SQL Editor.
-- Pre-requisito: banco atual da loja/ERP e 202612030001_modelos_3d.sql.
-- Nao executar scripts historicos unified/studio: contem dados demonstrativos.
-- Sem exclusao/conversao de dados; objetos Storage sao referenciados, nunca copiados.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
DO $$ BEGIN
 IF to_regprocedure('public.is_admin()') IS NULL OR to_regclass('public.model3d_models') IS NULL
 OR to_regclass('public.products') IS NULL OR to_regclass('public.sales') IS NULL
 OR to_regclass('public.customers') IS NULL OR to_regclass('public.store_settings') IS NULL THEN
 RAISE EXCEPTION 'Pre-requisito ausente: banco legado e migration 202612030001_modelos_3d.sql devem existir.';
 END IF;
END $$;

-- =========================================================================
-- AM3D IMPRESSÕES — MIGRAÇÃO UNIFICADA (DESKTOP + MOBILE + ERP + STORAGE)
-- =========================================================================

-- 1. CATEGORIAS: garantir slug único e suporte a imagem de destaque
ALTER TABLE IF EXISTS public.categories
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS image_url text;

UPDATE public.categories SET slug = trim(both '-' from regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')) || '-' || left(id::text,8) WHERE slug IS NULL OR slug = '';

-- 2. PRODUTOS: unificação completa (catálogo desktop, mobile, estoque, variações, personalização)
ALTER TABLE IF EXISTS public.products
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS full_description text,
  ADD COLUMN IF NOT EXISTS features jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS material text,
  ADD COLUMN IF NOT EXISTS dimensions text,
  ADD COLUMN IF NOT EXISTS weight text,
  ADD COLUMN IF NOT EXISTS production_deadline text,
  ADD COLUMN IF NOT EXISTS promo_price numeric(10, 2),
  ADD COLUMN IF NOT EXISTS previous_price numeric(10, 2),
  ADD COLUMN IF NOT EXISTS on_request boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS colors jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sizes jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS materials jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS accepts_customization boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS customization_instructions text,
  ADD COLUMN IF NOT EXISTS in_stock boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS stock_quantity integer,
  ADD COLUMN IF NOT EXISTS made_to_order boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS out_of_stock boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_new boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_promo boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS "order" integer DEFAULT 0;

-- 3. CUSTO INTERNO DE PRODUTOS (Restrito ao Admin — CustoProduto)
CREATE TABLE IF NOT EXISTS public.product_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid UNIQUE NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  cost numeric(10, 2) NOT NULL DEFAULT 0,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.product_costs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin only product_costs" ON public.product_costs;
CREATE POLICY "Admin only product_costs"
  ON public.product_costs
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. ORÇAMENTOS PERSONALIZADOS (Orcamento)
CREATE TABLE IF NOT EXISTS public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text UNIQUE NOT NULL,
  name text NOT NULL,
  whatsapp text NOT NULL,
  email text,
  category_slug text,
  quantity text DEFAULT '1',
  deadline text,
  description text NOT NULL,
  file_path text,
  file_name text,
  status text NOT NULL DEFAULT 'novo' CHECK (status IN ('novo', 'em análise', 'concluído')),
  admin_notes text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin only read update delete quotes" ON public.quotes;
CREATE POLICY "Admin only read update delete quotes"
  ON public.quotes
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public insert quotes" ON public.quotes;

-- 5. PORTFÓLIO DE PROJETOS (Projeto)
CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  category text,
  material text,
  image_url text,
  images jsonb DEFAULT '[]'::jsonb,
  "order" integer DEFAULT 0,
  active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read active projects" ON public.projects;
CREATE POLICY "Public read active projects"
  ON public.projects
  FOR SELECT
  TO anon, authenticated
  USING (active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admin write projects" ON public.projects;
CREATE POLICY "Admin write projects"
  ON public.projects
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. PEDIDOS ONLINE (Pedido) — calculados e validados no servidor
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text UNIQUE NOT NULL,
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_whatsapp text NOT NULL,
  customer_email text,
  cep text,
  city text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric(10, 2) NOT NULL DEFAULT 0,
  discount_amount numeric(10, 2) NOT NULL DEFAULT 0,
  pix_discount_amount numeric(10, 2) NOT NULL DEFAULT 0,
  coupon_code text,
  delivery_mode text NOT NULL DEFAULT 'sob_consulta' CHECK (delivery_mode IN ('retirada', 'frete_fixo', 'sob_consulta')),
  shipping_cost numeric(10, 2),
  total numeric(10, 2),
  notes text,
  status text NOT NULL DEFAULT 'iniciado pelo site' CHECK (status IN ('iniciado pelo site', 'aguardando confirmação', 'confirmado', 'em produção', 'pronto', 'enviado', 'entregue', 'cancelado')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin only access orders" ON public.orders;
CREATE POLICY "Admin only access orders"
  ON public.orders
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. CARRINHOS PERSISTENTES POR SESSÃO
CREATE TABLE IF NOT EXISTS public.carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text UNIQUE NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin only access carts" ON public.carts;
CREATE POLICY "Admin only access carts"
  ON public.carts
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 8. CONFIGURAÇÕES DO SITE (Desktop + Mobile + Frete + Contatos)
ALTER TABLE IF EXISTS public.store_settings
  ADD COLUMN IF NOT EXISTS instagram_handle text DEFAULT '@am3dbr',
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS support_message text DEFAULT 'Olá! Vim pelo site da AM3D Impressões e gostaria de atendimento.',
  ADD COLUMN IF NOT EXISTS mobile_hero_subtitle text DEFAULT 'Peças em impressão 3D sob medida, articulados, decoração e presentes exclusivos.',
  ADD COLUMN IF NOT EXISTS mobile_hero_image_url text,
  ADD COLUMN IF NOT EXISTS mobile_banner_title text DEFAULT 'Tem uma ideia',
  ADD COLUMN IF NOT EXISTS mobile_banner_highlight text DEFAULT 'ou arquivo 3D?',
  ADD COLUMN IF NOT EXISTS mobile_banner_description text DEFAULT 'Envie sua referência, STL ou medida e receba seu orçamento rápido pelo WhatsApp.',
  ADD COLUMN IF NOT EXISTS mobile_banner_image_url text,
  ADD COLUMN IF NOT EXISTS mobile_primary_color text DEFAULT '#ffad47',
  ADD COLUMN IF NOT EXISTS mobile_bg_color text DEFAULT '#121212',
  ADD COLUMN IF NOT EXISTS mobile_card_color text DEFAULT '#1f1f1f',
  ADD COLUMN IF NOT EXISTS desktop_badge_text text DEFAULT 'Impressão 3D Premium',
  ADD COLUMN IF NOT EXISTS desktop_hero_headline text DEFAULT 'Transforme suas',
  ADD COLUMN IF NOT EXISTS desktop_hero_highlight text DEFAULT 'ideias em 3D',
  ADD COLUMN IF NOT EXISTS desktop_hero_subheadline text DEFAULT 'Peças personalizadas, chaveiros, decorações e articulados feitos com impressão 3D de alta precisão.',
  ADD COLUMN IF NOT EXISTS desktop_hero_image_url text,
  ADD COLUMN IF NOT EXISTS pickup_enabled boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS pickup_address text,
  ADD COLUMN IF NOT EXISTS fixed_shipping_enabled boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS shipping_on_request_enabled boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS origin_zip text,
  ADD COLUMN IF NOT EXISTS extra_shipping_days integer DEFAULT 3;


-- ============================================================
-- AM3D STUDIO — MIGRAÇÃO COMPLETA DO BANCO DE DADOS E STORAGE
-- Execute este script no SQL Editor do Supabase Studio
-- ============================================================

-- 1. Função auxiliar de verificação de administrador (compatível com o ERP AM3D)
CREATE OR REPLACE FUNCTION public.is_am3d_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT auth.uid() IS NOT NULL AND coalesce(public.is_admin(),false); $$;

-- 2. Categorias Digitais
CREATE TABLE IF NOT EXISTS public.digital_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  icon text DEFAULT 'Box',
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Coleções Digitais
CREATE TABLE IF NOT EXISTS public.digital_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  cover_image_url text,
  featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Licenças Digitais
CREATE TABLE IF NOT EXISTS public.digital_licenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  license_type text NOT NULL CHECK (license_type IN ('personal', 'commercial')),
  summary text NOT NULL,
  commercial_allowed boolean NOT NULL DEFAULT false,
  attribution_required boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Geradores Paramétricos CAD
CREATE TABLE IF NOT EXISTS public.model_generators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  generator_type text NOT NULL,
  schema_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  default_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  preview_image_url text,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Modelos Digitais (Catálogo AM3D Studio)
CREATE TABLE IF NOT EXISTS public.digital_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  subtitle text,
  description text NOT NULL,
  print_instructions text,
  category_id uuid REFERENCES public.digital_categories(id) ON DELETE SET NULL,
  collection_id uuid REFERENCES public.digital_collections(id) ON DELETE SET NULL,
  license_id uuid REFERENCES public.digital_licenses(id) ON DELETE SET NULL,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  cover_image_url text NOT NULL,
  gallery_images text[] NOT NULL DEFAULT '{}'::text[],
  is_free boolean NOT NULL DEFAULT true,
  price numeric(10,2) NOT NULL DEFAULT 0,
  is_customizable boolean NOT NULL DEFAULT false,
  generator_slug text,
  dimensions_mm text,
  estimated_weight_g numeric(8,2),
  estimated_print_minutes integer,
  recommended_material text DEFAULT 'PLA / PETG',
  nozzle_diameter_mm numeric(4,2) DEFAULT 0.40,
  layer_height_mm numeric(4,2) DEFAULT 0.20,
  supports_required boolean NOT NULL DEFAULT false,
  infill_percent integer DEFAULT 20,
  filament_colors jsonb NOT NULL DEFAULT '[]'::jsonb,
  featured boolean NOT NULL DEFAULT false,
  is_new boolean NOT NULL DEFAULT false,
  downloads_count integer NOT NULL DEFAULT 0,
  favorites_count integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Versões de Modelos
CREATE TABLE IF NOT EXISTS public.digital_model_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id uuid NOT NULL REFERENCES public.digital_models(id) ON DELETE CASCADE,
  version_label text NOT NULL,
  changelog text,
  is_latest boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Arquivos Digitais Privados (STL / 3MF / ZIP)
CREATE TABLE IF NOT EXISTS public.digital_model_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id uuid NOT NULL REFERENCES public.digital_models(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  format text NOT NULL CHECK (format IN ('stl', '3mf', 'zip')),
  storage_path text NOT NULL,
  file_size_bytes bigint NOT NULL DEFAULT 0,
  version_label text NOT NULL DEFAULT 'v1.0',
  is_primary boolean NOT NULL DEFAULT false,
  is_previewable boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Direitos / Liberações de Acesso (Entitlements)
CREATE TABLE IF NOT EXISTS public.digital_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  user_email text,
  model_id uuid NOT NULL REFERENCES public.digital_models(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'revoked')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('free', 'manual', 'admin', 'pix', 'purchase')),
  notes text,
  granted_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, model_id)
);

-- 10. Favoritos do Usuário
CREATE TABLE IF NOT EXISTS public.digital_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  model_id uuid NOT NULL REFERENCES public.digital_models(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, model_id)
);

-- 11. Histórico de Downloads
CREATE TABLE IF NOT EXISTS public.digital_downloads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  model_id uuid REFERENCES public.digital_models(id) ON DELETE SET NULL,
  file_id uuid REFERENCES public.digital_model_files(id) ON DELETE SET NULL,
  format text NOT NULL,
  source text NOT NULL DEFAULT 'catalog' CHECK (source IN ('catalog', 'customizer', 'bundle')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Configurações Customizadas Salvas pelo Usuário
CREATE TABLE IF NOT EXISTS public.model_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  model_id uuid REFERENCES public.digital_models(id) ON DELETE SET NULL,
  generator_slug text NOT NULL,
  title text NOT NULL,
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Configurações Globais do AM3D Studio
CREATE TABLE IF NOT EXISTS public.studio_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_name text NOT NULL DEFAULT 'AM3D Studio',
  hero_title text NOT NULL DEFAULT 'Arquivos digitais e modelos 3D paramétricos prontos para imprimir',
  hero_subtitle text NOT NULL DEFAULT 'Baixe arquivos STL e 3MF verificados pela AM3D ou personalize chaveiros, logotipos e tags NFC diretamente no navegador.',
  enable_paid_requests boolean NOT NULL DEFAULT true,
  enable_customizer boolean NOT NULL DEFAULT true,
  whatsapp_commercial_text text DEFAULT 'Olá! Gostaria de liberar o acesso ou solicitar impressão deste modelo do AM3D Studio.',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Índices úteis
CREATE INDEX IF NOT EXISTS idx_digital_models_slug ON public.digital_models(slug);
CREATE INDEX IF NOT EXISTS idx_digital_models_active ON public.digital_models(active, sort_order);
CREATE INDEX IF NOT EXISTS idx_digital_model_files_model ON public.digital_model_files(model_id);
CREATE INDEX IF NOT EXISTS idx_digital_favorites_user ON public.digital_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_digital_downloads_user ON public.digital_downloads(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_digital_entitlements_user ON public.digital_entitlements(user_id, model_id);
CREATE INDEX IF NOT EXISTS idx_model_configurations_user ON public.model_configurations(user_id, created_at DESC);

-- ============================================================

INSERT INTO public.studio_settings (studio_name)
SELECT 'AM3D Studio'
WHERE NOT EXISTS (SELECT 1 FROM public.studio_settings);

INSERT INTO public.digital_licenses (code, name, license_type, summary, commercial_allowed, attribution_required)
VALUES
  ('personal-standard', 'Uso Pessoal', 'personal', 'Impressão livre para uso próprio e presentes. Proibida a revenda dos arquivos ou das peças físicas.', false, false),
  ('commercial-maker', 'Licença Comercial Maker', 'commercial', 'Autoriza a venda ilimitada das peças físicas impressas pela sua oficina. Proibida a redistribuição dos arquivos STL/3MF.', true, false)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.model_generators (slug, name, description, generator_type, preview_image_url, default_params, sort_order)
VALUES
  (
    'chaveiro-retangular',
    'Chaveiro Retangular Paramétrico',
    'Personalize nome, fonte TTF real, alto ou baixo-relevo, borda e furo para argola em milímetros reais.',
    'rectangular_keychain',
    '/images/studio/model-keychain-rect.svg',
    '{"text":"AM3D","font":"DejaVuSans-Bold","widthMm":68,"heightMm":24,"baseThicknessMm":3.2,"reliefHeightMm":1.2,"reliefMode":"raised","cornerRadiusMm":5,"borderEnabled":true,"borderWidthMm":1.6,"holeEnabled":true,"holeDiameterMm":4.2,"holeMarginMm":4.5,"baseColor":"#18181b","accentColor":"#f97316"}'::jsonb,
    1
  ),
  (
    'chaveiro-logotipo',
    'Chaveiro Logotipo SVG + Texto',
    'Envie qualquer logotipo SVG vetorizado, ajuste escala, borda e texto secundário em duas cores.',
    'logo_keychain',
    '/images/studio/model-keychain-logo.svg',
    '{"text":"AM3D STUDIO","font":"LiberationSans-Bold","svgContent":"","svgScale":1,"layout":"side-by-side","widthMm":64,"heightMm":30,"baseThicknessMm":3.4,"reliefHeightMm":1.2,"cornerRadiusMm":6,"borderEnabled":true,"holeEnabled":true,"holeDiameterMm":4.2,"baseColor":"#111827","accentColor":"#ffad47"}'::jsonb,
    2
  ),
  (
    'chaveiro-nfc',
    'Tag / Chaveiro NFC Calibrado',
    'Cavidade interna calibrada para tag adesiva NTAG215 (25mm), folga de encaixe e tampa press-fit opcional.',
    'nfc_keychain',
    '/images/studio/model-nfc-keychain.svg',
    '{"label":"NFC","font":"JetBrainsMono-Bold","shape":"rounded-square","outerDiameterMm":38,"totalThicknessMm":4.6,"cavityDiameterMm":25.6,"cavityDepthMm":0.9,"bottomWallMm":1.4,"includeLid":true,"lidToleranceMm":0.18,"holeEnabled":true,"holeDiameterMm":4.0,"baseColor":"#1e293b","accentColor":"#f97316"}'::jsonb,
    3
  )
ON CONFLICT (slug) DO NOTHING;

-- Campos de compatibilidade e referências persistentes. Não alterar o legado.
ALTER TABLE public.digital_models
 ADD COLUMN IF NOT EXISTS legacy_model3d_id uuid,
 ADD COLUMN IF NOT EXISTS archived_demo boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS author text NOT NULL DEFAULT '',
 ADD COLUMN IF NOT EXISTS credits text NOT NULL DEFAULT '',
 ADD COLUMN IF NOT EXISTS license_text text NOT NULL DEFAULT '',
 ADD COLUMN IF NOT EXISTS license_url text NOT NULL DEFAULT '',
 ADD COLUMN IF NOT EXISTS nozzle_text text NOT NULL DEFAULT '',
 ADD COLUMN IF NOT EXISTS layer_height_text text NOT NULL DEFAULT '',
 ADD COLUMN IF NOT EXISTS supports_text text NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS digital_models_legacy_id ON public.digital_models(legacy_model3d_id);
ALTER TABLE public.digital_model_files
 ADD COLUMN IF NOT EXISTS storage_bucket text NOT NULL DEFAULT 'digital-files',
 ADD COLUMN IF NOT EXISTS legacy_file_id uuid,
 ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS digital_files_legacy_id ON public.digital_model_files(legacy_file_id);
CREATE TABLE IF NOT EXISTS public.digital_model_images (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 model_id uuid NOT NULL REFERENCES public.digital_models(id) ON DELETE CASCADE,
 storage_bucket text NOT NULL DEFAULT 'studio-images',
 storage_path text NOT NULL,
 file_name text NOT NULL,
 file_size_bytes bigint CHECK(file_size_bytes >= 0),
 position integer NOT NULL DEFAULT 0 CHECK(position >= 0),
 legacy_image_id uuid UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(model_id,storage_bucket,storage_path)
);
-- Historical photos may exceed today's upload limit. Metadata must describe
-- them accurately without imposing the new 8 MiB limit retroactively.
ALTER TABLE public.digital_model_images ALTER COLUMN file_size_bytes DROP NOT NULL;
ALTER TABLE public.digital_model_images DROP CONSTRAINT IF EXISTS digital_model_images_file_size_bytes_check;
ALTER TABLE public.digital_model_images ADD CONSTRAINT digital_model_images_file_size_bytes_check CHECK(file_size_bytes >= 0);
ALTER TABLE public.digital_model_images DROP CONSTRAINT IF EXISTS digital_model_images_storage_bucket_storage_path_key;
CREATE UNIQUE INDEX IF NOT EXISTS digital_images_model_object ON public.digital_model_images(model_id,storage_bucket,storage_path);
CREATE INDEX IF NOT EXISTS digital_images_model_position ON public.digital_model_images(model_id,position);
ALTER TABLE public.digital_categories ADD COLUMN IF NOT EXISTS legacy_category_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS digital_categories_legacy_id ON public.digital_categories(legacy_category_id);
ALTER TABLE public.digital_downloads
 ADD COLUMN IF NOT EXISTS visitor_hash text,
 ADD COLUMN IF NOT EXISTS download_day date,
 ADD COLUMN IF NOT EXISTS file_key uuid,
 ADD COLUMN IF NOT EXISTS legacy_event_id bigint;
CREATE UNIQUE INDEX IF NOT EXISTS digital_downloads_legacy_event ON public.digital_downloads(legacy_event_id);
CREATE UNIQUE INDEX IF NOT EXISTS digital_downloads_dedup ON public.digital_downloads(file_key,visitor_hash,download_day);
CREATE INDEX IF NOT EXISTS digital_downloads_period ON public.digital_downloads(created_at,model_id);
-- The original Studio schema used NOT NULL / ON DELETE CASCADE here. Preserve
-- existing events when a model is removed; only the model reference becomes NULL.
ALTER TABLE public.digital_downloads ALTER COLUMN model_id DROP NOT NULL;
DO $$ DECLARE c record; model_att smallint; BEGIN
 SELECT attnum INTO model_att FROM pg_catalog.pg_attribute WHERE attrelid='public.digital_downloads'::regclass AND attname='model_id';
 FOR c IN SELECT conname FROM pg_catalog.pg_constraint WHERE conrelid='public.digital_downloads'::regclass
 AND contype='f' AND conkey=ARRAY[model_att] LOOP
 EXECUTE format('ALTER TABLE public.digital_downloads DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE public.digital_downloads ADD CONSTRAINT digital_downloads_model_id_fkey
 FOREIGN KEY(model_id) REFERENCES public.digital_models(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS public.digital_download_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 model_id uuid REFERENCES public.digital_models(id) ON DELETE SET NULL,
 file_id uuid REFERENCES public.digital_model_files(id) ON DELETE SET NULL,
 file_key uuid NOT NULL,
 day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
 format text NOT NULL,
 source text NOT NULL DEFAULT 'catalog' CHECK(source IN('catalog','customizer','bundle')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,file_key,day)
);
CREATE INDEX IF NOT EXISTS digital_download_history_user ON public.digital_download_history(user_id,created_at DESC);
-- IP/day counter dedup and personal library history have different identities:
-- two authenticated people behind one NAT must both retain their downloads.
INSERT INTO public.digital_download_history(id,user_id,model_id,file_id,file_key,day,format,source,created_at)
 SELECT id,user_id,model_id,file_id,coalesce(file_key,file_id,id),
 coalesce(download_day,(created_at AT TIME ZONE 'UTC')::date),format,source,created_at
 FROM public.digital_downloads WHERE user_id IS NOT NULL ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.studio_download_limits (
 visitor_hash text PRIMARY KEY CHECK(visitor_hash ~ '^[a-f0-9]{64}$'),
 window_start timestamptz NOT NULL,
 attempts integer NOT NULL CHECK(attempts > 0)
);

-- The historical Studio script was already applied on production. Preserve its
-- rows as an archive, but hide only exact, untouched demo fingerprints. Any real
-- upload, user relationship, changed title/counters/date keeps the row intact.
WITH known(id,slug,title,cover,downloads,favorites) AS (VALUES
 ('11111111-1111-4111-8111-111111111101'::uuid,'chaveiro-retangular-am3d','Chaveiro Retangular Paramétrico AM3D','/images/studio/model-keychain-rect.svg',148,34),
 ('11111111-1111-4111-8111-111111111102'::uuid,'chaveiro-logotipo-svg-studio','Chaveiro Logotipo SVG Corporativo','/images/studio/model-keychain-logo.svg',112,29),
 ('11111111-1111-4111-8111-111111111103'::uuid,'chaveiro-nfc-ntag215-pro','Chaveiro NFC Calibrado NTAG215','/images/studio/model-nfc-keychain.svg',96,41),
 ('11111111-1111-4111-8111-111111111104'::uuid,'organizador-mesa-modular-am3d','Organizador Modular de Mesa AM3D','/images/studio/model-desk-organizer.svg',73,18),
 ('11111111-1111-4111-8111-111111111105'::uuid,'suporte-articulado-smartphone-pro','Suporte Articulado de Smartphone Pro','/images/studio/model-phone-stand.svg',58,27),
 ('11111111-1111-4111-8111-111111111106'::uuid,'vaso-geometrico-facetado-studio','Vaso Geométrico Facetado Spiral','/images/studio/model-faceted-vase.svg',41,19)
)
UPDATE public.digital_models m SET active=false,archived_demo=true
FROM known k WHERE m.id=k.id AND m.slug=k.slug AND m.title=k.title AND m.cover_image_url=k.cover
 AND m.gallery_images=ARRAY[k.cover] AND m.downloads_count=k.downloads AND m.favorites_count=k.favorites
 AND m.updated_at=m.created_at AND m.legacy_model3d_id IS NULL
 AND m.author='' AND m.credits='' AND m.license_text='' AND m.license_url=''
 AND NOT EXISTS(SELECT 1 FROM public.digital_model_files f WHERE f.model_id=m.id)
 AND NOT EXISTS(SELECT 1 FROM public.digital_model_images i WHERE i.model_id=m.id)
 AND NOT EXISTS(SELECT 1 FROM public.digital_model_versions v WHERE v.model_id=m.id)
 AND NOT EXISTS(SELECT 1 FROM public.digital_entitlements e WHERE e.model_id=m.id)
 AND NOT EXISTS(SELECT 1 FROM public.digital_favorites f WHERE f.model_id=m.id)
 AND NOT EXISTS(SELECT 1 FROM public.digital_downloads d WHERE d.model_id=m.id)
 AND NOT EXISTS(SELECT 1 FROM public.digital_download_history h WHERE h.model_id=m.id)
 AND NOT EXISTS(SELECT 1 FROM public.model_configurations c WHERE c.model_id=m.id);

-- INSERT-only import: repeated execution preserves edits made in the new admin.
-- A slug collision aborts rather than silently overwrite either model or URL.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.model3d_categories l JOIN public.digital_categories d ON d.id=l.id WHERE d.legacy_category_id IS DISTINCT FROM l.id)
 OR EXISTS(SELECT 1 FROM public.model3d_models l JOIN public.digital_models d ON d.id=l.id WHERE d.legacy_model3d_id IS DISTINCT FROM l.id)
 OR EXISTS(SELECT 1 FROM public.model3d_files l JOIN public.digital_model_files d ON d.id=l.id WHERE d.legacy_file_id IS DISTINCT FROM l.id)
 OR EXISTS(SELECT 1 FROM public.model3d_images l JOIN public.digital_model_images d ON d.id=l.id WHERE d.legacy_image_id IS DISTINCT FROM l.id)
 THEN RAISE EXCEPTION 'Colisao de ID entre legado e Studio. Nenhum registro foi ignorado ou sobrescrito; resolva a colisao antes de importar.'; END IF;
END $$;
INSERT INTO public.digital_categories(id,name,slug,legacy_category_id)
 SELECT c.id,c.name,c.slug,c.id FROM public.model3d_categories c
 WHERE NOT EXISTS(SELECT 1 FROM public.digital_categories n WHERE n.legacy_category_id=c.id)
 ON CONFLICT(id) DO NOTHING;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.model3d_models m JOIN public.digital_models d ON d.slug=m.slug
 WHERE d.legacy_model3d_id IS DISTINCT FROM m.id) THEN
 RAISE EXCEPTION 'Slug de modelo legado conflita com o Studio. Resolva a colisao antes de importar; nenhum dado foi alterado.';
 END IF;
END $$;
INSERT INTO public.digital_models(id,legacy_model3d_id,slug,title,description,print_instructions,
 category_id,cover_image_url,is_free,price,active,downloads_count,author,credits,license_text,license_url,
 recommended_material,nozzle_text,layer_height_text,supports_text,created_at,updated_at)
 SELECT m.id,m.id,m.slug,m.name,m.description,m.print_notes,c.id,'',true,0,m.status='published',
 m.download_count,m.author,m.credits,m.license,m.license_url,m.material,m.nozzle,m.layer_height,m.supports,m.created_at,m.updated_at
 FROM public.model3d_models m LEFT JOIN public.digital_categories c ON c.legacy_category_id=m.category_id
 WHERE NOT EXISTS(SELECT 1 FROM public.digital_models d WHERE d.legacy_model3d_id=m.id)
 ON CONFLICT(id) DO NOTHING;
INSERT INTO public.digital_model_files(id,model_id,file_name,format,storage_path,storage_bucket,file_size_bytes,
 is_primary,is_previewable,legacy_file_id,position)
 SELECT f.id,m.id,f.name,f.format,f.path,'model3d-files',f.size_bytes,
 NOT EXISTS(SELECT 1 FROM public.model3d_files f2 WHERE f2.model_id=f.model_id AND (f2.position,f2.id)<(f.position,f.id)),
 f.format IN('stl','3mf'),f.id,f.position
 FROM public.model3d_files f JOIN public.digital_models m ON m.legacy_model3d_id=f.model_id
 WHERE NOT EXISTS(SELECT 1 FROM public.digital_model_files d WHERE d.legacy_file_id=f.id)
 ON CONFLICT(id) DO NOTHING;
INSERT INTO public.digital_model_images(id,model_id,storage_bucket,storage_path,file_name,file_size_bytes,position,legacy_image_id)
 SELECT i.id,m.id,'model3d-images',i.path,i.name,i.size_bytes,i.position,i.id
 FROM public.model3d_images i JOIN public.digital_models m ON m.legacy_model3d_id=i.model_id
 WHERE NOT EXISTS(SELECT 1 FROM public.digital_model_images d WHERE d.legacy_image_id=i.id)
 ON CONFLICT(id) DO NOTHING;
-- Fill only the imported placeholder; never replace an admin-selected cover on rerun.
UPDATE public.digital_models m SET
 cover_image_url='/api/studio/images/'||(SELECT i.id::text FROM public.digital_model_images i WHERE i.model_id=m.id ORDER BY position,id LIMIT 1),
 gallery_images=ARRAY(SELECT '/api/studio/images/'||i.id::text FROM public.digital_model_images i WHERE i.model_id=m.id ORDER BY position,id)
 WHERE m.legacy_model3d_id IS NOT NULL AND m.cover_image_url='' AND EXISTS(SELECT 1 FROM public.digital_model_images i WHERE i.model_id=m.id);
INSERT INTO public.digital_downloads(model_id,file_id,format,source,visitor_hash,download_day,file_key,legacy_event_id,created_at)
 SELECT m.id,f.id,coalesce(f.format,'stl'),'catalog',e.visitor_hash,e.day,e.file_key,e.id,e.created_at
 FROM public.model3d_download_events e JOIN public.digital_models m ON m.legacy_model3d_id=e.model_id
 LEFT JOIN public.digital_model_files f ON f.legacy_file_id=e.file_id
 ON CONFLICT DO NOTHING;
-- Catch up downloads made on the old production site between SQL preparation and
-- cutover, without resetting new downloads or counting a file/hash/day twice.
UPDATE public.digital_models m SET downloads_count=greatest(m.downloads_count,
 (SELECT count(*) FROM public.digital_downloads d WHERE d.model_id=m.id))
WHERE m.legacy_model3d_id IS NOT NULL;

-- Convert only this project's existing public Studio photos to private image
-- references before privatizing the bucket. External URLs and shop images stay
-- untouched. Existing objects are referenced, never downloaded or copied.
CREATE OR REPLACE FUNCTION public.am3d_decode_storage_path(p_path text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE output bytea:=''::bytea; n integer:=1; c text;
BEGIN
 WHILE n<=length(p_path) LOOP
 c:=substr(p_path,n,1);
 IF c='%' AND substr(p_path,n+1,2) ~ '^[a-fA-F0-9]{2}$' THEN
 output:=output||decode(substr(p_path,n+1,2),'hex'); n:=n+3;
 ELSE output:=output||convert_to(c,'UTF8'); n:=n+1; END IF;
 END LOOP;
 RETURN convert_from(output,'UTF8');
END $$;
REVOKE ALL ON FUNCTION public.am3d_decode_storage_path(text) FROM PUBLIC,anon,authenticated;
DO $$ DECLARE m record; ref record; obj record; path text; image_id uuid; bytes bigint; size_text text;
 prefix CONSTANT text:='^(https://kyzpcxawbnmztichlwrl[.]supabase[.]co)?/storage/v1/object/public/studio-images/';
BEGIN
 FOR m IN SELECT id,cover_image_url,gallery_images FROM public.digital_models LOOP
 FOR ref IN SELECT url,min(n)::integer-1 position FROM (
 SELECT u.url,u.n FROM unnest(m.gallery_images) WITH ORDINALITY u(url,n)
 UNION ALL SELECT m.cover_image_url,cardinality(m.gallery_images)+1) refs
 WHERE url ~ prefix GROUP BY url ORDER BY min(n) LOOP
 path:=public.am3d_decode_storage_path(regexp_replace(regexp_replace(ref.url,prefix,''),'[?#].*$',''));
 SELECT to_jsonb(o) data INTO obj FROM storage.objects o WHERE o.bucket_id='studio-images' AND o.name=path LIMIT 1;
 IF NOT FOUND THEN CONTINUE; END IF;
 size_text:=obj.data->'metadata'->>'size'; bytes:=NULL;
 IF size_text ~ '^[0-9]+$' AND length(size_text)<=19 THEN
 IF size_text::numeric<=9223372036854775807 THEN bytes:=size_text::bigint; END IF;
 END IF;
 INSERT INTO public.digital_model_images(model_id,storage_bucket,storage_path,file_name,file_size_bytes,position)
 VALUES(m.id,'studio-images',path,regexp_replace(path,'^.*/',''),bytes,ref.position)
 ON CONFLICT(model_id,storage_bucket,storage_path) DO NOTHING;
 SELECT id INTO image_id FROM public.digital_model_images WHERE model_id=m.id AND storage_bucket='studio-images' AND storage_path=path;
 UPDATE public.digital_models SET
 cover_image_url=CASE WHEN cover_image_url=ref.url THEN '/api/studio/images/'||image_id::text ELSE cover_image_url END,
 gallery_images=ARRAY(SELECT CASE WHEN u=ref.url THEN '/api/studio/images/'||image_id::text ELSE u END FROM unnest(gallery_images)u)
 WHERE id=m.id;
 END LOOP;
 END LOOP;
END $$;

-- RLS/grants are confined to new tables; no legacy table/policy is replaced.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['digital_categories','digital_collections','digital_licenses','model_generators',
 'digital_models','digital_model_versions','digital_model_files','digital_model_images','digital_entitlements',
 'digital_favorites','digital_downloads','digital_download_history','model_configurations','studio_settings','studio_download_limits',
 'product_costs','quotes','orders','carts','projects'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM anon,authenticated',t);
 EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 EXECUTE format('DROP POLICY IF EXISTS am3d_admin ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_admin ON public.%I FOR ALL TO authenticated USING(public.is_am3d_admin()) WITH CHECK(public.is_am3d_admin())',t);
 END LOOP;
END $$;
GRANT SELECT ON public.digital_categories,public.digital_collections,public.digital_licenses,
 public.model_generators,public.digital_models,public.digital_model_versions,public.digital_model_files,
 public.digital_model_images,public.studio_settings,public.projects TO anon,authenticated;
GRANT SELECT ON public.product_costs,public.quotes,public.orders,public.carts,
 public.digital_entitlements,public.digital_favorites,public.digital_downloads,public.digital_download_history,public.model_configurations TO authenticated;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['digital_categories','digital_collections','digital_licenses','model_generators','digital_models','projects'] LOOP
 EXECUTE format('DROP POLICY IF EXISTS am3d_public ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_public ON public.%I FOR SELECT TO anon,authenticated USING(active OR public.is_am3d_admin())',t);
 EXECUTE format('DROP POLICY IF EXISTS am3d_read_guard ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_read_guard ON public.%I AS RESTRICTIVE FOR SELECT TO anon,authenticated USING(active OR public.is_am3d_admin())',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['digital_model_versions','digital_model_files','digital_model_images'] LOOP
 EXECUTE format('DROP POLICY IF EXISTS am3d_public ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_public ON public.%I FOR SELECT TO anon,authenticated USING(public.is_am3d_admin() OR EXISTS(SELECT 1 FROM public.digital_models m WHERE m.id=model_id AND m.active))',t);
 EXECUTE format('DROP POLICY IF EXISTS am3d_read_guard ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_read_guard ON public.%I AS RESTRICTIVE FOR SELECT TO anon,authenticated USING(public.is_am3d_admin() OR EXISTS(SELECT 1 FROM public.digital_models m WHERE m.id=model_id AND m.active))',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['product_costs','quotes','orders','carts','studio_download_limits'] LOOP
 EXECUTE format('DROP POLICY IF EXISTS am3d_private_guard ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_private_guard ON public.%I AS RESTRICTIVE FOR ALL TO anon,authenticated USING(public.is_am3d_admin()) WITH CHECK(public.is_am3d_admin())',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['digital_entitlements','digital_favorites','digital_downloads','digital_download_history','model_configurations'] LOOP
 EXECUTE format('DROP POLICY IF EXISTS am3d_user_read ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_user_read ON public.%I FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.is_am3d_admin())',t);
 EXECUTE format('DROP POLICY IF EXISTS am3d_user_guard ON public.%I',t);
 EXECUTE format('CREATE POLICY am3d_user_guard ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.is_am3d_admin())',t);
 END LOOP;
END $$;
-- Even an old permissive Studio policy cannot re-publish archived demo rows.
DROP POLICY IF EXISTS am3d_archived_guard ON public.digital_models;
CREATE POLICY am3d_archived_guard ON public.digital_models AS RESTRICTIVE FOR SELECT TO anon,authenticated
 USING(public.is_am3d_admin() OR (active AND NOT archived_demo));
DROP POLICY IF EXISTS am3d_settings_read ON public.studio_settings;
CREATE POLICY am3d_settings_read ON public.studio_settings FOR SELECT TO anon,authenticated USING(true);
-- No public file paths, visitor hashes or entitlement internals in PostgREST.
REVOKE SELECT ON public.digital_model_files,public.digital_model_images,public.digital_downloads FROM anon,authenticated;
GRANT SELECT(id,model_id,file_name,format,file_size_bytes,version_label,is_primary,is_previewable,created_at,position)
 ON public.digital_model_files TO anon,authenticated;
GRANT SELECT(id,model_id,file_name,file_size_bytes,position,created_at) ON public.digital_model_images TO anon,authenticated;
-- All mutations go through authenticated server APIs, so counters are never writable directly.

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES
 ('studio-images','studio-images',false,8388608,ARRAY['image/jpeg','image/png','image/webp']),
 ('digital-files','digital-files',false,52428800,ARRAY['application/octet-stream','application/zip','model/stl','application/vnd.ms-package.3dmanufacturing-3dmodel+xml']),
 ('quote-files','quote-files',false,15728640,NULL)
 ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- Existing shop images bucket is unchanged when it exists.
INSERT INTO storage.buckets(id,name,public) VALUES('images','images',true) ON CONFLICT(id) DO NOTHING;
DROP POLICY IF EXISTS am3d_new_storage_guard ON storage.objects;
CREATE POLICY am3d_new_storage_guard ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(bucket_id NOT IN('studio-images','digital-files','quote-files') OR public.is_am3d_admin())
 WITH CHECK(bucket_id NOT IN('studio-images','digital-files','quote-files') OR public.is_am3d_admin());
DROP POLICY IF EXISTS am3d_new_storage_admin ON storage.objects;
CREATE POLICY am3d_new_storage_admin ON storage.objects FOR ALL TO authenticated
 USING(bucket_id IN('studio-images','digital-files','quote-files') AND public.is_am3d_admin())
 WITH CHECK(bucket_id IN('studio-images','digital-files','quote-files') AND public.is_am3d_admin());

-- One count per file/visitor/day UTC; every signing attempt (including preview)
-- consumes the persistent 60/hour budget. HMAC is calculated on the server.
CREATE OR REPLACE FUNCTION public.studio_record_download(p_file_id uuid,p_visitor_hash text,p_preview boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE mid uuid; fmt text; n integer; inserted integer;
BEGIN
 IF p_visitor_hash IS NULL OR p_visitor_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid visitor'; END IF;
 SELECT f.model_id,f.format INTO mid,fmt FROM public.digital_model_files f JOIN public.digital_models m ON m.id=f.model_id
 WHERE f.id=p_file_id AND m.active AND NOT m.archived_demo FOR UPDATE OF m;
 IF mid IS NULL THEN RETURN false; END IF;
 INSERT INTO public.studio_download_limits(visitor_hash,window_start,attempts) VALUES(p_visitor_hash,now(),1)
 ON CONFLICT(visitor_hash) DO UPDATE SET
 attempts=CASE WHEN studio_download_limits.window_start < now()-interval '1 hour' THEN 1 ELSE studio_download_limits.attempts+1 END,
 window_start=CASE WHEN studio_download_limits.window_start < now()-interval '1 hour' THEN now() ELSE studio_download_limits.window_start END
 RETURNING attempts INTO n;
 IF n>60 THEN RETURN false; END IF;
 IF coalesce(p_preview,false) THEN RETURN true; END IF;
 INSERT INTO public.digital_downloads(model_id,file_id,format,source,file_key,visitor_hash,download_day)
 VALUES(mid,p_file_id,fmt,'catalog',p_file_id,p_visitor_hash,(now() AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 IF inserted=1 THEN UPDATE public.digital_models SET downloads_count=downloads_count+1 WHERE id=mid; END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.studio_record_download(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_record_download(uuid,text,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_record_user_download(p_file_id uuid,p_visitor_hash text,p_preview boolean,p_user_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.studio_record_download(p_file_id,p_visitor_hash,p_preview) THEN RETURN false; END IF;
 IF NOT coalesce(p_preview,false) AND p_user_id IS NOT NULL THEN
 INSERT INTO public.digital_download_history(user_id,model_id,file_id,file_key,format,source)
 SELECT p_user_id,f.model_id,f.id,f.id,f.format,'catalog' FROM public.digital_model_files f WHERE f.id=p_file_id
 ON CONFLICT(user_id,file_key,day) DO NOTHING;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.studio_record_user_download(uuid,text,boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_record_user_download(uuid,text,boolean,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_stats(p_from date,p_to date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH events AS (
 SELECT d.model_id,d.created_at FROM public.digital_downloads d
 WHERE NOT EXISTS(SELECT 1 FROM public.digital_models m WHERE m.id=d.model_id AND m.archived_demo)
 UNION ALL
 SELECT NULL::uuid,e.created_at FROM public.model3d_download_events e
 WHERE NOT EXISTS(SELECT 1 FROM public.digital_downloads d WHERE d.legacy_event_id=e.id)
 ), period AS (SELECT * FROM events WHERE (p_from IS NULL OR created_at >= p_from::timestamp AT TIME ZONE 'America/Sao_Paulo')
 AND (p_to IS NULL OR created_at < (p_to+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')),
 daily AS(SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS day,count(*) AS downloads FROM period GROUP BY 1),
 assets AS(SELECT storage_bucket,storage_path,file_size_bytes FROM public.digital_model_files UNION
 SELECT storage_bucket,storage_path,file_size_bytes FROM public.digital_model_images)
 SELECT jsonb_build_object(
 'total_models',(SELECT count(*) FROM public.digital_models WHERE NOT archived_demo),
 'published_models',(SELECT count(*) FROM public.digital_models WHERE active AND NOT archived_demo),
 'draft_models',(SELECT count(*) FROM public.digital_models WHERE NOT active AND NOT archived_demo),
 'total_downloads',(SELECT coalesce(sum(downloads_count),0) FROM public.digital_models WHERE NOT archived_demo)+(SELECT count(*) FROM events WHERE model_id IS NULL),
 'period_downloads',(SELECT count(*) FROM period),
 'storage_bytes',(SELECT CASE WHEN count(*) FILTER(WHERE file_size_bytes IS NULL)>0 THEN NULL ELSE coalesce(sum(file_size_bytes),0) END FROM assets),
 'ranking',(SELECT coalesce(jsonb_agg(x ORDER BY x.downloads DESC),'[]'::jsonb) FROM
 (SELECT m.id,m.title,count(p.model_id) AS downloads FROM public.digital_models m JOIN period p ON p.model_id=m.id WHERE NOT m.archived_demo
 GROUP BY m.id,m.title ORDER BY downloads DESC LIMIT 20)x),
 'daily',(SELECT coalesce(jsonb_agg(daily ORDER BY day),'[]'::jsonb) FROM daily));
$$;
REVOKE ALL ON FUNCTION public.studio_stats(date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_stats(date,date) TO service_role;

-- Checkout: compatibility fields are additive even on the oldest ERP schema.
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS name text,
 ADD COLUMN IF NOT EXISTS full_name text, ADD COLUMN IF NOT EXISTS whatsapp text,
 ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS sale_number text,
 ADD COLUMN IF NOT EXISTS product_name text, ADD COLUMN IF NOT EXISTS total_price numeric,
 ADD COLUMN IF NOT EXISTS product_name_snapshot text, ADD COLUMN IF NOT EXISTS product_description_snapshot text,
 ADD COLUMN IF NOT EXISTS sale_status text DEFAULT 'draft', ADD COLUMN IF NOT EXISTS source_channel text,
 ADD COLUMN IF NOT EXISTS final_sale_price numeric DEFAULT 0, ADD COLUMN IF NOT EXISTS coupon_code text,
 ADD COLUMN IF NOT EXISTS discount_amount numeric DEFAULT 0, ADD COLUMN IF NOT EXISTS items jsonb DEFAULT '[]';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS idempotency_key uuid,
 ADD COLUMN IF NOT EXISTS stock_committed_at timestamptz,
 ADD COLUMN IF NOT EXISTS request_payload jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS am3d_orders_idempotency ON public.orders(idempotency_key);

CREATE OR REPLACE FUNCTION public.am3d_create_order(p_order jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE saved public.orders%ROWTYPE; cust uuid; sale uuid; oid uuid;
 idem uuid; line record; prod public.products%ROWTYPE; payload_items jsonb;
 subtotal_value numeric; discount_value numeric; pix_value numeric; total_value numeric;
BEGIN
 IF jsonb_typeof(p_order) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid order'; END IF;
 idem:=nullif(p_order->>'idempotency_key','')::uuid;
 IF idem IS NULL THEN RAISE EXCEPTION 'Idempotency key required'; END IF;
 -- A transaction-scoped lock serializes retries before either has inserted its row.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('am3d-order:'||idem::text,0));
 SELECT * INTO saved FROM public.orders WHERE idempotency_key=idem;
 IF FOUND THEN
 IF saved.request_payload IS DISTINCT FROM (p_order-'reference_code'-'idempotency_key'-'status') THEN RAISE EXCEPTION 'Idempotency key already used for a different order'; END IF;
 RETURN jsonb_build_object('order_id',saved.id,'sale_id',saved.sale_id,'reference_code',saved.reference_code);
 END IF;
 payload_items:=p_order->'items';
 IF jsonb_typeof(payload_items) IS DISTINCT FROM 'array' OR jsonb_array_length(payload_items) NOT BETWEEN 1 AND 40
 OR length(trim(coalesce(p_order->>'customer_name',''))) NOT BETWEEN 2 AND 120
 OR length(regexp_replace(coalesce(p_order->>'customer_whatsapp',''),'[^0-9]','','g')) NOT BETWEEN 8 AND 20
 OR length(coalesce(p_order->>'reference_code','')) NOT BETWEEN 5 AND 100 THEN RAISE EXCEPTION 'Invalid order data'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(payload_items) e WHERE
 jsonb_typeof(e) IS DISTINCT FROM 'object' OR coalesce(e->>'product_id',e->>'id','') !~ '^[a-fA-F0-9-]{36}$'
 OR coalesce(e->>'quantity','') !~ '^[0-9]{1,2}$' OR (e->>'quantity')::integer NOT BETWEEN 1 AND 99) THEN
 RAISE EXCEPTION 'Invalid order items'; END IF;
 subtotal_value:=coalesce((p_order->>'subtotal')::numeric,0);
 discount_value:=coalesce((p_order->>'discount_amount')::numeric,0);
 pix_value:=coalesce((p_order->>'pix_discount_amount')::numeric,0);
 total_value:=(p_order->>'total')::numeric;
 IF subtotal_value<0 OR discount_value<0 OR pix_value<0 OR discount_value+pix_value>subtotal_value
 OR total_value<0 OR coalesce((p_order->>'shipping_cost')::numeric,0)<0 THEN RAISE EXCEPTION 'Invalid order totals'; END IF;
 -- Sorted row locks prevent lost updates and opposing cart deadlocks.
 FOR line IN SELECT coalesce(e->>'product_id',e->>'id')::uuid pid,sum((e->>'quantity')::integer)::integer qty
 FROM jsonb_array_elements(payload_items)e GROUP BY 1 ORDER BY 1 LOOP
 SELECT * INTO prod FROM public.products WHERE id=line.pid FOR UPDATE;
 IF NOT FOUND OR NOT coalesce(prod.active,false) OR coalesce(prod.out_of_stock,false) THEN RAISE EXCEPTION 'Product unavailable'; END IF;
 IF coalesce(prod.in_stock,false) AND NOT coalesce(prod.made_to_order,true) THEN
 IF prod.stock_quantity IS NULL OR prod.stock_quantity<line.qty THEN RAISE EXCEPTION 'Insufficient stock'; END IF;
 -- Public checkout initiates a WhatsApp conversation; it is not a reservation.
 -- Only an authorized admin confirmation commits stock in the status RPC.
 END IF;
 END LOOP;
 -- Serialize customer lookup without introducing a uniqueness constraint on historical phones.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('am3d-customer:'||(p_order->>'customer_whatsapp'),0));
 SELECT id INTO cust FROM public.customers WHERE whatsapp=p_order->>'customer_whatsapp' ORDER BY id LIMIT 1;
 IF cust IS NULL THEN INSERT INTO public.customers(name,full_name,whatsapp,email)
 VALUES(p_order->>'customer_name',p_order->>'customer_name',p_order->>'customer_whatsapp',nullif(p_order->>'customer_email','')) RETURNING id INTO cust; END IF;
 INSERT INTO public.sales(sale_number,customer_id,product_id,product_name,product_name_snapshot,product_description_snapshot,
 sale_status,source_channel,total_price,final_sale_price,coupon_code,discount_amount,items)
 VALUES(p_order->>'reference_code',cust,(payload_items->0->>'product_id')::uuid,
 coalesce(payload_items->0->>'name','Pedido do site'),coalesce(payload_items->0->>'name','Pedido do site'),
 'Pedido registrado no site; valores e configuracoes preservados nos itens.','draft','site',
 coalesce(total_value,subtotal_value),coalesce(total_value,subtotal_value),nullif(p_order->>'coupon_code',''),discount_value+pix_value,payload_items)
 RETURNING id INTO sale;
 INSERT INTO public.orders(reference_code,sale_id,customer_name,customer_whatsapp,customer_email,cep,city,items,
 subtotal,discount_amount,pix_discount_amount,coupon_code,delivery_mode,shipping_cost,total,notes,status,idempotency_key,request_payload)
 VALUES(p_order->>'reference_code',sale,p_order->>'customer_name',p_order->>'customer_whatsapp',nullif(p_order->>'customer_email',''),
 nullif(p_order->>'cep',''),nullif(p_order->>'city',''),payload_items,subtotal_value,discount_value,pix_value,nullif(p_order->>'coupon_code',''),
 coalesce(p_order->>'delivery_mode','sob_consulta'),(p_order->>'shipping_cost')::numeric,total_value,p_order->>'notes','iniciado pelo site',idem,p_order-'reference_code'-'idempotency_key'-'status')
 RETURNING id INTO oid;
 RETURN jsonb_build_object('order_id',oid,'sale_id',sale,'reference_code',p_order->>'reference_code');
END $$;
REVOKE ALL ON FUNCTION public.am3d_create_order(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.am3d_create_order(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.am3d_update_order_status(p_order_id uuid,p_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.orders%ROWTYPE; target_status text; line record; prod public.products%ROWTYPE;
BEGIN
 target_status:=CASE p_status WHEN 'iniciado pelo site' THEN 'draft' WHEN 'aguardando confirmação' THEN 'draft'
 WHEN 'confirmado' THEN 'quoted' WHEN 'em produção' THEN 'in_production' WHEN 'pronto' THEN 'in_production'
 WHEN 'enviado' THEN 'shipped' WHEN 'entregue' THEN 'completed' WHEN 'cancelado' THEN 'cancelled' END;
 IF target_status IS NULL THEN RAISE EXCEPTION 'Invalid order status'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
 IF p_status IN('confirmado','em produção','pronto','enviado','entregue') AND o.stock_committed_at IS NULL THEN
 FOR line IN SELECT (e->>'product_id')::uuid pid,sum((e->>'quantity')::integer)::integer qty
 FROM jsonb_array_elements(o.items)e GROUP BY 1 ORDER BY 1 LOOP
 SELECT * INTO prod FROM public.products WHERE id=line.pid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product no longer exists; reconcile stock manually before confirming'; END IF;
 IF coalesce(prod.in_stock,false) AND NOT coalesce(prod.made_to_order,true) THEN
 IF prod.stock_quantity IS NULL OR prod.stock_quantity<line.qty THEN RAISE EXCEPTION 'Insufficient stock'; END IF;
 UPDATE public.products SET stock_quantity=stock_quantity-line.qty,out_of_stock=(stock_quantity-line.qty=0) WHERE id=line.pid;
 END IF;
 END LOOP;
 UPDATE public.orders SET stock_committed_at=now() WHERE id=p_order_id;
 END IF;
 -- Cancellation does not silently return physically produced items to stock.
 -- Restocking, when appropriate, is an explicit admin inventory adjustment.
 UPDATE public.orders SET status=p_status WHERE id=p_order_id RETURNING * INTO o;
 -- Commercial confirmation alone does not assert payment; never downgrade an already paid sale.
 UPDATE public.sales SET sale_status=CASE WHEN target_status IN('draft','quoted') AND sale_status IN('paid','in_production','shipped','completed')
 THEN sale_status ELSE target_status END WHERE id=o.sale_id;
 RETURN to_jsonb(o);
END $$;
REVOKE ALL ON FUNCTION public.am3d_update_order_status(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.am3d_update_order_status(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_reorder_images(p_model_id uuid,p_ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE total integer;
BEGIN
 PERFORM 1 FROM public.digital_models WHERE id=p_model_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Model not found'; END IF;
 SELECT count(*) INTO total FROM public.digital_model_images WHERE model_id=p_model_id;
 IF p_ids IS NULL OR cardinality(p_ids)<>total OR (SELECT count(DISTINCT x) FROM unnest(p_ids)x)<>total
 OR EXISTS(SELECT 1 FROM unnest(p_ids)x WHERE NOT EXISTS(SELECT 1 FROM public.digital_model_images i WHERE i.id=x AND i.model_id=p_model_id))
 THEN RAISE EXCEPTION 'Provide all images of this model exactly once'; END IF;
 UPDATE public.digital_model_images i SET position=a.n-1 FROM unnest(p_ids) WITH ORDINALITY a(id,n) WHERE i.id=a.id;
 UPDATE public.digital_models SET gallery_images=ARRAY(SELECT '/api/studio/images/'||x::text FROM unnest(p_ids)x),
 cover_image_url=CASE WHEN cover_image_url=ANY(ARRAY(SELECT '/api/studio/images/'||x::text FROM unnest(p_ids)x))
 THEN cover_image_url ELSE coalesce('/api/studio/images/'||p_ids[1]::text,'') END,updated_at=now() WHERE id=p_model_id;
END $$;
REVOKE ALL ON FUNCTION public.studio_reorder_images(uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_reorder_images(uuid,uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_sync_favorites()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN UPDATE public.digital_models SET favorites_count=favorites_count+1 WHERE id=NEW.model_id; RETURN NEW; END IF;
 IF TG_OP='DELETE' THEN UPDATE public.digital_models SET favorites_count=greatest(favorites_count-1,0) WHERE id=OLD.model_id; RETURN OLD; END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.studio_sync_favorites() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS studio_favorites_counter ON public.digital_favorites;
CREATE TRIGGER studio_favorites_counter AFTER INSERT OR DELETE ON public.digital_favorites FOR EACH ROW EXECUTE FUNCTION public.studio_sync_favorites();
UPDATE public.digital_models m SET favorites_count=(SELECT count(*) FROM public.digital_favorites f WHERE f.model_id=m.id)
WHERE NOT m.archived_demo AND favorites_count IS DISTINCT FROM (SELECT count(*) FROM public.digital_favorites f WHERE f.model_id=m.id);
COMMIT;

