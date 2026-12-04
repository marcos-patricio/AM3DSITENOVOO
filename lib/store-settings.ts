import { DEFAULT_SITE_SETTINGS } from './constants';
import type { StoreSettings } from './types';

export const STORE_SETTINGS_FIELDS = {
  store_enabled: 'boolean',
  store_name: 'text', whatsapp: 'text', address: 'text', shipping_cost: 'number', free_shipping_threshold: 'number',
  instagram_url: 'url', instagram_handle: 'text', facebook_url: 'url', contact_email: 'email', support_message: 'text',
  pix_discount_enabled: 'boolean', pix_discount_percent: 'percent', welcome_coupon_enabled: 'boolean', welcome_coupon_code: 'text', welcome_coupon_discount: 'percent',
  primary_color: 'color', banner_text: 'text', banner_image_url: 'url', filters: 'strings',
  default_kwh_cost: 'number', default_profit_margin: 'number', default_production_deadline_days: 'integer',
  pix_key: 'text', pix_receiver_name: 'text', pix_receiver_city: 'text',
  mobile_hero_subtitle: 'text', mobile_hero_image_url: 'url', mobile_banner_title: 'text', mobile_banner_highlight: 'text', mobile_banner_description: 'text', mobile_banner_image_url: 'url',
  mobile_primary_color: 'color', mobile_bg_color: 'color', mobile_card_color: 'color',
  desktop_badge_text: 'text', desktop_hero_headline: 'text', desktop_hero_highlight: 'text', desktop_hero_subheadline: 'text', desktop_hero_image_url: 'url',
  pickup_enabled: 'boolean', pickup_address: 'text', fixed_shipping_enabled: 'boolean', shipping_on_request_enabled: 'boolean', origin_zip: 'text', extra_shipping_days: 'integer',
} as const;

export function editableSettings(input: Partial<StoreSettings>): Partial<StoreSettings> {
  return Object.fromEntries(Object.keys(STORE_SETTINGS_FIELDS).filter(key => Object.hasOwn(input, key)).map(key => [key, input[key as keyof StoreSettings]]));
}

export function validateStoreSettings(input: unknown): Partial<StoreSettings> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configurações inválidas.');
  const source = input as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    if (!Object.hasOwn(STORE_SETTINGS_FIELDS, key)) throw new Error(`Campo não editável: ${key}.`);
    const kind = STORE_SETTINGS_FIELDS[key as keyof typeof STORE_SETTINGS_FIELDS];
    const value = source[key];
    if (value === undefined) continue;
    if (kind === 'boolean') { if (typeof value !== 'boolean') throw new Error(`Valor inválido: ${key}.`); result[key] = value; continue; }
    if (kind === 'strings') { if (!Array.isArray(value) || value.length > 100 || value.some(v => typeof v !== 'string' || v.length > 100)) throw new Error(`Lista inválida: ${key}.`); result[key] = value; continue; }
    if (['number', 'integer', 'percent'].includes(kind)) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > (kind === 'percent' ? 100 : 1_000_000) || (kind === 'integer' && !Number.isInteger(value))) throw new Error(`Número inválido: ${key}.`);
      result[key] = value; continue;
    }
    if (typeof value !== 'string' || value.length > 4000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error(`Texto inválido: ${key}.`);
    const text = value.trim();
    if (kind === 'color' && !/^#[0-9a-f]{6}$/i.test(text)) throw new Error(`Cor inválida: ${key}. Use #RRGGBB.`);
    if (kind === 'email' && text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) throw new Error('E-mail inválido.');
    if (kind === 'url' && text) {
      const url = new URL(text, 'https://am3dimpressoes.com.br');
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || text.startsWith('//')) throw new Error(`Endereço inválido: ${key}.`);
    }
    if (key === 'store_name' && !text) throw new Error('Informe o nome da loja.');
    result[key] = text;
  }
  return result as Partial<StoreSettings>;
}

export function resolvedSettings(data: Partial<StoreSettings>): StoreSettings {
  const values=Object.fromEntries(Object.entries(editableSettings(data)).filter(([,value])=>value!==null&&value!==undefined));
  return { ...DEFAULT_SITE_SETTINGS, ...values, id: data.id || DEFAULT_SITE_SETTINGS.id };
}
