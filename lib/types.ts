export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  image_url?: string;
  order: number;
  active: boolean;
  created_at?: string;
}

export interface Coupon {
  id?: string;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  active?: boolean;
  min_purchase: number;
  created_at?: string;
}

export interface ProductVariation {
  id: string;
  name: string;
  image_url?: string;
  price_override?: number;
  active: boolean;
}

export interface ProductSizeOption {
  nome: string;
  adicional: number;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku?: string;
  description?: string;
  full_description?: string;
  features?: string[];
  material?: string;
  dimensions?: string;
  weight?: string;
  production_deadline?: string;
  price: number;
  discount_price?: number;
  promo_price?: number | null;
  previous_price?: number | null;
  on_request?: boolean;
  image_url?: string;
  category_id?: string;
  categories?: Category;
  filters: string[];
  featured: boolean;
  active: boolean;
  main_variation_name?: string;
  variations?: ProductVariation[];
  extra_images?: string[];
  colors?: string[];
  sizes?: ProductSizeOption[];
  materials?: string[];
  accepts_customization?: boolean;
  customization_instructions?: string;
  in_stock?: boolean;
  stock_quantity?: number | null;
  made_to_order?: boolean;
  out_of_stock?: boolean;
  is_new?: boolean;
  is_promo?: boolean;
  order?: number;
  created_at?: string;
}

export interface ProductCost {
  id?: string;
  product_id: string;
  cost: number;
  updated_at?: string;
}

export interface ProductFilter {
  id: string;
  name: string;
  active: boolean;
  created_at?: string;
}

export interface Quote {
  id: string;
  reference_code: string;
  name: string;
  whatsapp: string;
  email?: string;
  category_slug?: string;
  quantity: string;
  deadline?: string;
  description: string;
  file_path?: string;
  file_name?: string;
  status: 'novo' | 'em análise' | 'concluído';
  admin_notes?: string;
  created_at: string;
}

export interface Project {
  id: string;
  title: string;
  description?: string;
  category?: string;
  material?: string;
  image_url?: string;
  images?: string[];
  order: number;
  active: boolean;
  created_at?: string;
}

export type OrderStatus =
  | 'iniciado pelo site'
  | 'aguardando confirmação'
  | 'confirmado'
  | 'em produção'
  | 'pronto'
  | 'enviado'
  | 'entregue'
  | 'cancelado';

export interface OrderItemSnapshot {
  product_id: string;
  name: string;
  image_url?: string;
  variation_id?: string;
  variation_name?: string;
  color?: string;
  size?: string;
  material?: string;
  customization?: string;
  quantity: number;
  unit_price: number | null;
  subtotal: number | null;
  on_request: boolean;
}

export interface Order {
  id: string;
  reference_code: string;
  sale_id?: string;
  customer_name: string;
  customer_whatsapp: string;
  customer_email?: string;
  cep?: string;
  city?: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  discount_amount: number;
  pix_discount_amount: number;
  coupon_code?: string;
  delivery_mode: 'retirada' | 'frete_fixo' | 'sob_consulta';
  shipping_cost: number | null;
  total: number | null;
  notes?: string;
  status: OrderStatus;
  created_at: string;
}

export interface StoreSettings {
  store_enabled: boolean;
  id: string;
  store_name: string;
  whatsapp?: string;
  address?: string;
  shipping_cost: number;
  free_shipping_threshold: number;
  instagram_url?: string;
  instagram_handle?: string;
  facebook_url?: string;
  contact_email?: string;
  support_message?: string;
  pix_discount_enabled: boolean;
  pix_discount_percent: number;
  welcome_coupon_enabled: boolean;
  welcome_coupon_code: string;
  welcome_coupon_discount: number;
  primary_color: string;
  banner_text: string;
  banner_image_url?: string;
  filters: string[];
  created_at?: string;
  default_kwh_cost?: number;
  default_profit_margin?: number;
  default_production_deadline_days?: number;
  pix_key?: string;
  pix_receiver_name?: string;
  pix_receiver_city?: string;
  // Mobile visual customization
  mobile_hero_subtitle?: string;
  mobile_hero_image_url?: string;
  mobile_banner_title?: string;
  mobile_banner_highlight?: string;
  mobile_banner_description?: string;
  mobile_banner_image_url?: string;
  mobile_primary_color?: string;
  mobile_bg_color?: string;
  mobile_card_color?: string;
  // Desktop visual customization
  desktop_badge_text?: string;
  desktop_hero_headline?: string;
  desktop_hero_highlight?: string;
  desktop_hero_subheadline?: string;
  desktop_hero_image_url?: string;
  // Shipping & pickup
  pickup_enabled?: boolean;
  pickup_address?: string;
  fixed_shipping_enabled?: boolean;
  shipping_on_request_enabled?: boolean;
  origin_zip?: string;
  extra_shipping_days?: number;
}

export interface Sale {
  id: string;
  sale_number: string;
  customer_id: string;
  product_id?: string;
  customers?: {
    full_name?: string;
    name?: string;
    whatsapp: string;
    cpf?: string;
  };
  product_name_snapshot: string;
  product_description_snapshot?: string;
  sale_status: string;
  final_sale_price: number;
  estimated_profit_amount?: number;
  estimated_profit_margin?: number;
  coupon_code?: string;
  discount_amount?: number;
  created_at: string;
}

export interface CartItem extends Product {
  cartItemKey?: string;
  quantity: number;
  selectedVariation?: ProductVariation;
  selectedColor?: string;
  selectedSize?: string;
  selectedMaterial?: string;
  customizationText?: string;
}

// ============================================================
// AM3D STUDIO — Modelos Digitais & Customizador Paramétrico
// ============================================================

export interface DigitalCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  sort_order: number;
  active: boolean;
  created_at?: string;
}

export interface DigitalCollection {
  id: string;
  name: string;
  slug: string;
  description?: string;
  cover_image_url?: string;
  featured: boolean;
  sort_order: number;
  active: boolean;
  created_at?: string;
}

export interface DigitalLicense {
  id: string;
  code: string;
  name: string;
  license_type: 'personal' | 'commercial';
  summary: string;
  commercial_allowed: boolean;
  attribution_required?: boolean;
  active: boolean;
}

export interface ModelGeneratorRecord {
  id: string;
  slug: string;
  name: string;
  description?: string;
  generator_type: string;
  schema_json?: Record<string, unknown>;
  default_params: Record<string, unknown>;
  preview_image_url?: string;
  active: boolean;
  sort_order: number;
}

export interface DigitalModel {
  original_download_allowed?: boolean;
  prepared_template_id?: string | null;
  author?: string | null;
  credits?: string | null;
  license_text?: string | null;
  license_url?: string | null;
  nozzle_text?: string;
  layer_height_text?: string;
  supports_text?: string;
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  description: string;
  print_instructions?: string;
  category_id?: string | null;
  collection_id?: string | null;
  license_id?: string | null;
  digital_categories?: DigitalCategory | null;
  digital_collections?: DigitalCollection | null;
  digital_licenses?: DigitalLicense | null;
  digital_model_files?: Array<{ format: string }>;
  tags: string[];
  cover_image_url: string;
  gallery_images: string[];
  is_free: boolean;
  price: number;
  is_customizable: boolean;
  generator_slug?: string | null;
  dimensions_mm?: string;
  estimated_weight_g?: number;
  estimated_print_minutes?: number;
  recommended_material?: string;
  nozzle_diameter_mm?: number;
  layer_height_mm?: number;
  supports_required: boolean;
  infill_percent?: number;
  filament_colors?: Array<{ name: string; hex: string }>;
  featured: boolean;
  is_new: boolean;
  downloads_count: number;
  favorites_count: number;
  active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
  // Computed server flags
  user_has_entitlement?: boolean;
  user_is_favorite?: boolean;
}

/** Public pages never receive download analytics, even for signed-in visitors. */
export type PublicDigitalModel = Omit<DigitalModel, 'downloads_count'> & { popularity_order?: number };

export interface DigitalModelFile {
  print_metadata?: import('./studio/project/metadata').PrintMetadata | null;
  storage_bucket?: string;
  id: string;
  model_id: string;
  file_name: string;
  format: 'stl' | '3mf' | 'zip';
  storage_path?: string;
  file_size_bytes: number;
  version_label: string;
  is_primary: boolean;
  is_previewable: boolean;
  created_at?: string;
}

export interface DigitalModelImage {
  id: string;
  model_id: string;
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  file_size_bytes: number | null;
  position: number;
}

export interface DigitalModelVersion {
  id: string;
  model_id: string;
  version_label: string;
  changelog?: string;
  is_latest: boolean;
  created_at?: string;
}

export interface DigitalEntitlement {
  id: string;
  user_id: string;
  user_email?: string;
  model_id: string;
  status: 'pending' | 'active' | 'revoked';
  source: 'free' | 'manual' | 'admin' | 'pix' | 'purchase';
  notes?: string;
  granted_by?: string;
  created_at?: string;
  digital_models?: DigitalModel;
}

export interface DigitalDownload {
  id: string;
  user_id?: string;
  model_id: string;
  file_id?: string;
  format: string;
  source: 'catalog' | 'customizer' | 'bundle';
  created_at: string;
  digital_models?: DigitalModel;
}

export interface ModelConfiguration {
  template_version_id?: string | null;
  format_version?: number;
  id: string;
  user_id: string;
  model_id?: string | null;
  generator_slug: string;
  title: string;
  params: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
}

export interface StudioSettings {
  credits_enabled?: boolean;
  digital_commerce_enabled?: boolean;
  user_asset_quota_bytes?: number;
  id?: string;
  studio_name: string;
  hero_title: string;
  hero_subtitle: string;
  enable_paid_requests: boolean;
  enable_customizer: boolean;
  whatsapp_commercial_text?: string;
}

