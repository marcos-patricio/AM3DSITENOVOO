export type GeneratorSlug = 'chaveiro-retangular' | 'chaveiro-logotipo' | 'chaveiro-nfc';

export interface CadPartMesh {
  name: string;
  color: string;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

export interface CadGenerationMetrics {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  volumeMm3: number;
  estimatedWeightG: number;
  estimatedPrintMinutes: number;
  triangleCount: number;
}

export interface CadGenerationResult {
  generatorSlug: GeneratorSlug;
  parts: CadPartMesh[];
  metrics: CadGenerationMetrics;
  warnings: string[];
}

export interface RectangularKeychainParams {
  text: string;
  font: string;
  widthMm: number;
  heightMm: number;
  baseThicknessMm: number;
  reliefHeightMm: number;
  reliefMode: 'raised' | 'debossed';
  cornerRadiusMm: number;
  borderEnabled: boolean;
  borderWidthMm: number;
  holeEnabled: boolean;
  holeDiameterMm: number;
  holeMarginMm: number;
  baseColor: string;
  accentColor: string;
}

export interface LogoKeychainParams {
  text: string;
  font: string;
  svgContent: string;
  svgScale: number;
  layout: 'side-by-side' | 'logo-only' | 'stacked';
  widthMm: number;
  heightMm: number;
  baseThicknessMm: number;
  reliefHeightMm: number;
  cornerRadiusMm: number;
  borderEnabled: boolean;
  holeEnabled: boolean;
  holeDiameterMm: number;
  baseColor: string;
  accentColor: string;
}

export interface NfcKeychainParams {
  label: string;
  font: string;
  shape: 'round' | 'rounded-square';
  outerDiameterMm: number;
  totalThicknessMm: number;
  cavityDiameterMm: number;
  cavityDepthMm: number;
  bottomWallMm: number;
  includeLid: boolean;
  lidToleranceMm: number;
  holeEnabled: boolean;
  holeDiameterMm: number;
  baseColor: string;
  accentColor: string;
}

export type AnyGeneratorParams =
  | RectangularKeychainParams
  | LogoKeychainParams
  | NfcKeychainParams;

export type Vec2Point = [number, number];
export type PolygonContour = Vec2Point[];
