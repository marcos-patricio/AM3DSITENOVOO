import type { StudioSettings } from '@/lib/types';

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  studio_name: 'AM3D Studio',
  hero_title: 'Arquivos digitais e modelos 3D paramétricos prontos para imprimir',
  hero_subtitle:
    'Baixe STL e 3MF verificados pela AM3D ou personalize chaveiros, logotipos SVG e tags NFC em milímetros direto no navegador.',
  digital_commerce_enabled: false,
  credits_enabled: false,
  enable_paid_requests: false,
  enable_customizer: true,
  whatsapp_commercial_text:
    'Olá! Gostaria de solicitar liberação comercial ou orçamento de impressão deste modelo do AM3D Studio.',
};

export const STUDIO_FONT_OPTIONS = [
  { id: 'DejaVuSans-Bold', label: 'DejaVu Sans Bold', file: '/fonts/DejaVuSans-Bold.ttf' },
  { id: 'LiberationSans-Bold', label: 'Liberation Sans Bold', file: '/fonts/LiberationSans-Bold.ttf' },
  { id: 'DejaVuSerif-Bold', label: 'DejaVu Serif Bold', file: '/fonts/DejaVuSerif-Bold.ttf' },
  { id: 'JetBrainsMono-Bold', label: 'JetBrains Mono Bold', file: '/fonts/JetBrainsMono-Bold.ttf' },
] as const;

export const FILAMENT_PRESETS = [
  { name: 'Preto Carbono', hex: '#18181b' },
  { name: 'Laranja AM3D', hex: '#f97316' },
  { name: 'Âmbar Studio', hex: '#ffad47' },
  { name: 'Branco Neve', hex: '#f4f4f5' },
  { name: 'Azul Cobalto', hex: '#2563eb' },
  { name: 'Verde Menta', hex: '#10b981' },
  { name: 'Vermelho Rubi', hex: '#dc2626' },
  { name: 'Cinza Titânio', hex: '#64748b' },
];
