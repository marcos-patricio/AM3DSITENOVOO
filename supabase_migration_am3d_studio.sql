-- ============================================================
-- AM3D STUDIO — MIGRAÇÃO COMPLETA DO BANCO DE DADOS E STORAGE
-- Execute este script no SQL Editor do Supabase Studio
-- ============================================================

-- 1. Função auxiliar de verificação de administrador (compatível com o ERP AM3D)
CREATE OR REPLACE FUNCTION public.is_am3d_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(lower(auth.jwt() ->> 'email'), '') = 'marcos.patricio1998@gmail.com';
$$;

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
  model_id uuid NOT NULL REFERENCES public.digital_models(id) ON DELETE CASCADE,
  file_id uuid REFERENCES public.digital_model_files(id) ON DELETE SET NULL,
  format text NOT NULL,
  source text NOT NULL DEFAULT 'catalog' CHECK (source IN ('catalog', 'customizer', 'bundle')),
  ip_address text,
  user_agent text,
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
-- ROW LEVEL SECURITY (RLS)
-- ============================================================
ALTER TABLE public.digital_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_generators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_model_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_model_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_downloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_settings ENABLE ROW LEVEL SECURITY;

-- Catálogo público (leitura pública apenas para registros ativos)
DROP POLICY IF EXISTS "public_read_digital_categories" ON public.digital_categories;
CREATE POLICY "public_read_digital_categories" ON public.digital_categories
  FOR SELECT USING (active = true OR public.is_am3d_admin());

DROP POLICY IF EXISTS "public_read_digital_collections" ON public.digital_collections;
CREATE POLICY "public_read_digital_collections" ON public.digital_collections
  FOR SELECT USING (active = true OR public.is_am3d_admin());

DROP POLICY IF EXISTS "public_read_digital_licenses" ON public.digital_licenses;
CREATE POLICY "public_read_digital_licenses" ON public.digital_licenses
  FOR SELECT USING (active = true OR public.is_am3d_admin());

DROP POLICY IF EXISTS "public_read_model_generators" ON public.model_generators;
CREATE POLICY "public_read_model_generators" ON public.model_generators
  FOR SELECT USING (active = true OR public.is_am3d_admin());

DROP POLICY IF EXISTS "public_read_digital_models" ON public.digital_models;
CREATE POLICY "public_read_digital_models" ON public.digital_models
  FOR SELECT USING (active = true OR public.is_am3d_admin());

DROP POLICY IF EXISTS "public_read_digital_versions" ON public.digital_model_versions;
CREATE POLICY "public_read_digital_versions" ON public.digital_model_versions
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_studio_settings" ON public.studio_settings;
CREATE POLICY "public_read_studio_settings" ON public.studio_settings
  FOR SELECT USING (true);

-- Arquivos digitais: NUNCA expor storage_path de modelos pagos para usuários sem entitlement
DROP POLICY IF EXISTS "entitled_read_digital_model_files" ON public.digital_model_files;
CREATE POLICY "entitled_read_digital_model_files" ON public.digital_model_files
  FOR SELECT USING (
    public.is_am3d_admin()
    OR EXISTS (
      SELECT 1 FROM public.digital_models m
      WHERE m.id = digital_model_files.model_id
        AND m.active = true
        AND (m.is_free = true AND m.price = 0)
    )
    OR EXISTS (
      SELECT 1 FROM public.digital_entitlements e
      WHERE e.model_id = digital_model_files.model_id
        AND e.user_id = auth.uid()
        AND e.status = 'active'
    )
  );

-- Favoritos, Entitlements, Downloads e Configurações (escopo do usuário)
DROP POLICY IF EXISTS "user_manage_favorites" ON public.digital_favorites;
CREATE POLICY "user_manage_favorites" ON public.digital_favorites
  FOR ALL USING (auth.uid() = user_id OR public.is_am3d_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_am3d_admin());

DROP POLICY IF EXISTS "user_read_entitlements" ON public.digital_entitlements;
CREATE POLICY "user_read_entitlements" ON public.digital_entitlements
  FOR SELECT USING (auth.uid() = user_id OR public.is_am3d_admin());

DROP POLICY IF EXISTS "user_request_entitlements" ON public.digital_entitlements;
CREATE POLICY "user_request_entitlements" ON public.digital_entitlements
  FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'pending');

DROP POLICY IF EXISTS "user_read_downloads" ON public.digital_downloads;
CREATE POLICY "user_read_downloads" ON public.digital_downloads
  FOR SELECT USING (auth.uid() = user_id OR public.is_am3d_admin());

DROP POLICY IF EXISTS "user_manage_configurations" ON public.model_configurations;
CREATE POLICY "user_manage_configurations" ON public.model_configurations
  FOR ALL USING (auth.uid() = user_id OR public.is_am3d_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_am3d_admin());

-- Administração completa para a conta AM3D autorizada
DROP POLICY IF EXISTS "admin_all_digital_categories" ON public.digital_categories;
CREATE POLICY "admin_all_digital_categories" ON public.digital_categories FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_digital_collections" ON public.digital_collections;
CREATE POLICY "admin_all_digital_collections" ON public.digital_collections FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_digital_licenses" ON public.digital_licenses;
CREATE POLICY "admin_all_digital_licenses" ON public.digital_licenses FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_model_generators" ON public.model_generators;
CREATE POLICY "admin_all_model_generators" ON public.model_generators FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_digital_models" ON public.digital_models;
CREATE POLICY "admin_all_digital_models" ON public.digital_models FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_digital_versions" ON public.digital_model_versions;
CREATE POLICY "admin_all_digital_versions" ON public.digital_model_versions FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_digital_files" ON public.digital_model_files;
CREATE POLICY "admin_all_digital_files" ON public.digital_model_files FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_digital_entitlements" ON public.digital_entitlements;
CREATE POLICY "admin_all_digital_entitlements" ON public.digital_entitlements FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_digital_downloads" ON public.digital_downloads;
CREATE POLICY "admin_all_digital_downloads" ON public.digital_downloads FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

DROP POLICY IF EXISTS "admin_all_studio_settings" ON public.studio_settings;
CREATE POLICY "admin_all_studio_settings" ON public.studio_settings FOR ALL USING (public.is_am3d_admin()) WITH CHECK (public.is_am3d_admin());

-- ============================================================
-- STORAGE BUCKETS (studio-images público + digital-files privado)
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('studio-images', 'studio-images', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('digital-files', 'digital-files', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "studio_images_public_read" ON storage.objects;
CREATE POLICY "studio_images_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'studio-images');

DROP POLICY IF EXISTS "studio_images_admin_write" ON storage.objects;
CREATE POLICY "studio_images_admin_write" ON storage.objects
  FOR ALL USING (bucket_id = 'studio-images' AND public.is_am3d_admin())
  WITH CHECK (bucket_id = 'studio-images' AND public.is_am3d_admin());

DROP POLICY IF EXISTS "digital_files_admin_only" ON storage.objects;
CREATE POLICY "digital_files_admin_only" ON storage.objects
  FOR ALL USING (bucket_id = 'digital-files' AND public.is_am3d_admin())
  WITH CHECK (bucket_id = 'digital-files' AND public.is_am3d_admin());

-- ============================================================
-- DADOS INICIAIS (SEED)
-- ============================================================
INSERT INTO public.studio_settings (studio_name)
SELECT 'AM3D Studio'
WHERE NOT EXISTS (SELECT 1 FROM public.studio_settings);

INSERT INTO public.digital_licenses (code, name, license_type, summary, commercial_allowed, attribution_required)
VALUES
  ('personal-standard', 'Uso Pessoal', 'personal', 'Impressão livre para uso próprio e presentes. Proibida a revenda dos arquivos ou das peças físicas.', false, false),
  ('commercial-maker', 'Licença Comercial Maker', 'commercial', 'Autoriza a venda ilimitada das peças físicas impressas pela sua oficina. Proibida a redistribuição dos arquivos STL/3MF.', true, false)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.digital_categories (name, slug, description, icon, sort_order)
VALUES
  ('Chaveiros & Tags', 'chaveiros-tags', 'Chaveiros paramétricos, tags NFC e identificação personalizada.', 'KeyRound', 1),
  ('Organização & Mesa', 'organizacao-mesa', 'Organizadores modulares, bandejas e utilidades de escritório.', 'Boxes', 2),
  ('Suportes & Tech', 'suportes-tech', 'Suportes de celular, controles, cabos e acessórios eletrônicos.', 'Smartphone', 3),
  ('Decoração & Casa', 'decoracao-casa', 'Vasos geométricos, luminárias e peças decorativas modernas.', 'Sparkles', 4)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.digital_collections (name, slug, description, featured, sort_order)
VALUES
  ('Customizáveis AM3D', 'customizaveis-am3d', 'Edite texto, logotipo SVG e medidas diretamente no navegador antes de baixar.', true, 1),
  ('Coleção NFC & Brindes', 'colecao-nfc-brindes', 'Peças calibradas para tags NFC 25mm e brindes corporativos bicolores.', true, 2),
  ('Bancada & Home Office', 'bancada-home-office', 'Soluções funcionais testadas em PLA e PETG sem necessidade de suportes.', false, 3)
ON CONFLICT (slug) DO NOTHING;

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

-- 6 modelos digitais iniciais para catálogo completo
INSERT INTO public.digital_models (
  id, slug, title, subtitle, description, print_instructions,
  category_id, collection_id, license_id, tags,
  cover_image_url, gallery_images, is_free, price, is_customizable, generator_slug,
  dimensions_mm, estimated_weight_g, estimated_print_minutes,
  recommended_material, nozzle_diameter_mm, layer_height_mm, supports_required, infill_percent,
  featured, is_new, downloads_count, favorites_count, sort_order
)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'chaveiro-retangular-am3d',
    'Chaveiro Retangular Paramétrico AM3D',
    'Texto em alto ou baixo-relevo pronto para troca de filamento',
    'Modelo paramétrico editável no navegador em escala real (mm). Ajuste nome, fonte, altura do relevo e furo antes de exportar STL ou 3MF multicolorido.',
    'PLA ou PETG, 2 paredes, 20% infill, sem suportes. Pausa na camada 3.2mm para troca de cor.',
    (SELECT id FROM public.digital_categories WHERE slug = 'chaveiros-tags' LIMIT 1),
    (SELECT id FROM public.digital_collections WHERE slug = 'customizaveis-am3d' LIMIT 1),
    (SELECT id FROM public.digital_licenses WHERE code = 'personal-standard' LIMIT 1),
    ARRAY['chaveiro', 'parametrizavel', 'bicolor', 'pla'],
    '/images/studio/model-keychain-rect.svg',
    ARRAY['/images/studio/model-keychain-rect.svg'],
    true, 0, true, 'chaveiro-retangular',
    '68 x 24 x 4.4 mm', 8.5, 22, 'PLA', 0.4, 0.2, false, 20,
    true, true, 148, 34, 1
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'chaveiro-logotipo-svg-studio',
    'Chaveiro Logotipo SVG Corporativo',
    'Suba o vetor SVG da sua marca e gere STL + 3MF na hora',
    'Transforme o logotipo SVG da sua empresa em um chaveiro robusto em duas cores com contorno chanfrado e furo reforçado para argola.',
    'Bico 0.4mm, altura 0.16mm ou 0.20mm para detalhes finos do logotipo.',
    (SELECT id FROM public.digital_categories WHERE slug = 'chaveiros-tags' LIMIT 1),
    (SELECT id FROM public.digital_collections WHERE slug = 'customizaveis-am3d' LIMIT 1),
    (SELECT id FROM public.digital_licenses WHERE code = 'commercial-maker' LIMIT 1),
    ARRAY['svg', 'logo', 'brinde', 'empresa'],
    '/images/studio/model-keychain-logo.svg',
    ARRAY['/images/studio/model-keychain-logo.svg'],
    true, 0, true, 'chaveiro-logotipo',
    '64 x 30 x 4.6 mm', 10.2, 28, 'PLA / PETG', 0.4, 0.16, false, 25,
    true, true, 112, 29, 2
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'chaveiro-nfc-ntag215-pro',
    'Chaveiro NFC Calibrado NTAG215',
    'Cavidade com tolerância ajustável + tampa press-fit opcional',
    'Projetado para embutir tags NFC de 25mm durante a impressão ou fechar com tampa sob pressão após inserir a tag.',
    'Programar pausa de camada antes do fechamento ou imprimir com tampa press-fit.',
    (SELECT id FROM public.digital_categories WHERE slug = 'chaveiros-tags' LIMIT 1),
    (SELECT id FROM public.digital_collections WHERE slug = 'colecao-nfc-brindes' LIMIT 1),
    (SELECT id FROM public.digital_licenses WHERE code = 'commercial-maker' LIMIT 1),
    ARRAY['nfc', 'ntag215', 'tag', 'parametrizavel'],
    '/images/studio/model-nfc-keychain.svg',
    ARRAY['/images/studio/model-nfc-keychain.svg'],
    true, 0, true, 'chaveiro-nfc',
    '38 x 38 x 4.6 mm', 7.4, 19, 'PETG', 0.4, 0.2, false, 100,
    true, true, 96, 41, 3
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'organizador-mesa-modular-am3d',
    'Organizador Modular de Mesa AM3D',
    'Compartimentos para cartões SD, canetas e acessórios de impressão',
    'Bandeja modular otimizada para impressão rápida sem suportes, com encaixes firmes e acabamento chanfrado.',
    'PLA ou PETG, 3 paredes, 15% gyroid infill.',
    (SELECT id FROM public.digital_categories WHERE slug = 'organizacao-mesa' LIMIT 1),
    (SELECT id FROM public.digital_collections WHERE slug = 'bancada-home-office' LIMIT 1),
    (SELECT id FROM public.digital_licenses WHERE code = 'personal-standard' LIMIT 1),
    ARRAY['organizador', 'mesa', 'modular', 'bancada'],
    '/images/studio/model-desk-organizer.svg',
    ARRAY['/images/studio/model-desk-organizer.svg'],
    true, 0, false, NULL,
    '160 x 110 x 48 mm', 94.0, 145, 'PLA', 0.4, 0.2, false, 15,
    false, true, 73, 18, 4
  ),
  (
    '11111111-1111-4111-8111-111111111105',
    'suporte-articulado-smartphone-pro',
    'Suporte Articulado de Smartphone Pro',
    'Dobradiça print-in-place com passagem para cabo USB-C',
    'Suporte dobrável impresso montado em uma única peça, com travas de ângulo e recorte ergonômico para carregamento.',
    'Folga de dobradiça calibrada em 0.30mm. Recomendado PETG ou PLA+ com 3 paredes.',
    (SELECT id FROM public.digital_categories WHERE slug = 'suportes-tech' LIMIT 1),
    (SELECT id FROM public.digital_collections WHERE slug = 'bancada-home-office' LIMIT 1),
    (SELECT id FROM public.digital_licenses WHERE code = 'commercial-maker' LIMIT 1),
    ARRAY['suporte', 'celular', 'articulado', 'print-in-place'],
    '/images/studio/model-phone-stand.svg',
    ARRAY['/images/studio/model-phone-stand.svg'],
    false, 19.90, false, NULL,
    '118 x 78 x 24 mm', 62.0, 105, 'PETG / PLA+', 0.4, 0.2, false, 25,
    true, false, 58, 27, 5
  ),
  (
    '11111111-1111-4111-8111-111111111106',
    'vaso-geometrico-facetado-studio',
    'Vaso Geométrico Facetado Spiral',
    'Geometria otimizada para Vase Mode e paredes duplas',
    'Vaso decorativo com facetas assimétricas desenhadas para refletir iluminação indireta em filamentos Silk PLA ou Matte.',
    'Ative Spiralize Outer Contour (Modo Vaso) ou imprima com 3 perímetros e 0% infill.',
    (SELECT id FROM public.digital_categories WHERE slug = 'decoracao-casa' LIMIT 1),
    (SELECT id FROM public.digital_collections WHERE slug = 'bancada-home-office' LIMIT 1),
    (SELECT id FROM public.digital_licenses WHERE code = 'commercial-maker' LIMIT 1),
    ARRAY['vaso', 'decoracao', 'geometrico', 'vase-mode'],
    '/images/studio/model-faceted-vase.svg',
    ARRAY['/images/studio/model-faceted-vase.svg'],
    false, 14.90, false, NULL,
    '110 x 110 x 165 mm', 85.0, 120, 'PLA Silk / Matte', 0.4, 0.2, false, 0,
    false, true, 41, 19, 6
  )
ON CONFLICT (slug) DO NOTHING;
