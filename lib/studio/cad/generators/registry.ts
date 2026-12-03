import { generateRectangularKeychain } from './rectangularKeychain';
import { generateLogoKeychain } from './logoKeychain';
import { generateNfcKeychain } from './nfcKeychain';
import type { CadGenerationResult, GeneratorSlug } from '../types';

export interface GeneratorSchemaInfo {
  slug: GeneratorSlug;
  title: string;
  subtitle: string;
  defaultParams: Record<string, unknown>;
}

export const GENERATOR_REGISTRY: Record<GeneratorSlug, GeneratorSchemaInfo> = {
  'chaveiro-retangular': {
    slug: 'chaveiro-retangular',
    title: 'Chaveiro Retangular Paramétrico',
    subtitle: 'Personalize texto, fonte TTF, alto/baixo-relevo e medidas em mm.',
    defaultParams: {
      text: 'AM3D',
      font: 'DejaVuSans-Bold',
      widthMm: 68,
      heightMm: 24,
      baseThicknessMm: 3.2,
      reliefHeightMm: 1.2,
      reliefMode: 'raised',
      cornerRadiusMm: 5,
      borderEnabled: true,
      borderWidthMm: 1.6,
      holeEnabled: true,
      holeDiameterMm: 4.2,
      holeMarginMm: 4.5,
      baseColor: '#18181b',
      accentColor: '#f97316',
    },
  },
  'chaveiro-logotipo': {
    slug: 'chaveiro-logotipo',
    title: 'Chaveiro Logotipo SVG + Texto',
    subtitle: 'Faça upload do seu SVG vetorial e gere peças bicolores prontas.',
    defaultParams: {
      text: 'AM3D STUDIO',
      font: 'LiberationSans-Bold',
      svgContent: '',
      svgScale: 1,
      layout: 'side-by-side',
      widthMm: 64,
      heightMm: 30,
      baseThicknessMm: 3.4,
      reliefHeightMm: 1.2,
      cornerRadiusMm: 6,
      borderEnabled: true,
      holeEnabled: true,
      holeDiameterMm: 4.2,
      baseColor: '#111827',
      accentColor: '#ffad47',
    },
  },
  'chaveiro-nfc': {
    slug: 'chaveiro-nfc',
    title: 'Tag / Chaveiro NFC Calibrado',
    subtitle: 'Cavidade para tag 25mm NTAG215 com tampa press-fit opcional.',
    defaultParams: {
      label: 'NFC',
      font: 'JetBrainsMono-Bold',
      shape: 'rounded-square',
      outerDiameterMm: 38,
      totalThicknessMm: 4.6,
      cavityDiameterMm: 25.6,
      cavityDepthMm: 0.9,
      bottomWallMm: 1.4,
      includeLid: true,
      lidToleranceMm: 0.18,
      holeEnabled: true,
      holeDiameterMm: 4.0,
      baseColor: '#1e293b',
      accentColor: '#f97316',
    },
  },
};

export function isSupportedGenerator(slug: string): slug is GeneratorSlug {
  return slug === 'chaveiro-retangular' || slug === 'chaveiro-logotipo' || slug === 'chaveiro-nfc';
}

export async function runGenerator(
  slug: string,
  params: Record<string, unknown>
): Promise<CadGenerationResult> {
  if (slug === 'chaveiro-logotipo') {
    return generateLogoKeychain(params);
  }
  if (slug === 'chaveiro-nfc') {
    return generateNfcKeychain(params);
  }
  return generateRectangularKeychain(params);
}
