import {
  ensureCCW,
  getCirclePoints,
  getManifoldKernel,
  getRoundedRectPoints,
  manifoldToPartMesh,
} from '../manifoldKernel';
import { textToPolygonContours } from '../fontVector';
import type { CadGenerationResult, CadPartMesh, RectangularKeychainParams } from '../types';

export async function generateRectangularKeychain(
  raw: Partial<RectangularKeychainParams>
): Promise<CadGenerationResult> {
  const params: RectangularKeychainParams = {
    text: String(raw.text || 'AM3D').slice(0, 24),
    font: String(raw.font || 'DejaVuSans-Bold'),
    widthMm: Math.min(130, Math.max(36, Number(raw.widthMm || 68))),
    heightMm: Math.min(60, Math.max(16, Number(raw.heightMm || 24))),
    baseThicknessMm: Math.min(8, Math.max(2, Number(raw.baseThicknessMm || 3.2))),
    reliefHeightMm: Math.min(3, Math.max(0.4, Number(raw.reliefHeightMm || 1.2))),
    reliefMode: raw.reliefMode === 'debossed' ? 'debossed' : 'raised',
    cornerRadiusMm: Math.min(18, Math.max(0.5, Number(raw.cornerRadiusMm || 5))),
    borderEnabled: raw.borderEnabled !== undefined ? Boolean(raw.borderEnabled) : true,
    borderWidthMm: Math.min(4, Math.max(0.8, Number(raw.borderWidthMm || 1.6))),
    holeEnabled: raw.holeEnabled !== undefined ? Boolean(raw.holeEnabled) : true,
    holeDiameterMm: Math.min(8, Math.max(2.4, Number(raw.holeDiameterMm || 4.2))),
    holeMarginMm: Math.min(10, Math.max(2.5, Number(raw.holeMarginMm || 4.5))),
    baseColor: String(raw.baseColor || '#18181b'),
    accentColor: String(raw.accentColor || '#f97316'),
  };

  const warnings: string[] = [];
  if (params.baseThicknessMm < 2.2) {
    warnings.push('Espessura base abaixo de 2.2mm pode flexionar em PLA.');
  }

  const { Manifold, CrossSection } = await getManifoldKernel();

  const outerPoly = ensureCCW(
    getRoundedRectPoints(params.widthMm, params.heightMm, params.cornerRadiusMm, 8)
  );
  const baseCs = CrossSection.ofPolygons([outerPoly], 'EvenOdd');
  let baseSolid = baseCs.extrude(params.baseThicknessMm);
  baseCs.delete();

  // Optional keyring hole on the left side
  const holeX = -params.widthMm / 2 + params.holeMarginMm + params.holeDiameterMm / 2;
  if (params.holeEnabled) {
    const holeCyl = Manifold.cylinder(
      params.baseThicknessMm + params.reliefHeightMm + 2,
      params.holeDiameterMm / 2,
      params.holeDiameterMm / 2,
      28
    ).translate([holeX, 0, -0.5]);
    const nextBase = baseSolid.subtract(holeCyl);
    holeCyl.delete();
    baseSolid.delete();
    baseSolid = nextBase;
  }

  // Border frame
  let accentSolid: ReturnType<typeof Manifold.cube> | null = null;
  if (params.borderEnabled) {
    const bw = params.borderWidthMm;
    const innerW = Math.max(8, params.widthMm - bw * 2);
    const innerH = Math.max(6, params.heightMm - bw * 2);
    const innerR = Math.max(0.3, params.cornerRadiusMm - bw);
    const outerB = ensureCCW(getRoundedRectPoints(params.widthMm, params.heightMm, params.cornerRadiusMm, 8));
    const innerB = ensureCCW(getRoundedRectPoints(innerW, innerH, innerR, 8));
    const borderCs = CrossSection.ofPolygons([outerB, innerB], 'EvenOdd');
    const borderExtruded = borderCs.extrude(params.reliefHeightMm).translate([0, 0, params.baseThicknessMm]);
    borderCs.delete();
    accentSolid = borderExtruded;
  }

  // Vectorized text relief
  const leftReserved = params.holeEnabled ? params.holeMarginMm + params.holeDiameterMm + 4 : 4;
  const textAreaWidth = Math.max(12, params.widthMm - leftReserved - (params.borderEnabled ? params.borderWidthMm * 2 + 3 : 4));
  const textAreaHeight = Math.max(6, params.heightMm - (params.borderEnabled ? params.borderWidthMm * 2 + 4 : 6));
  const textCenterOffsetX = params.holeEnabled ? (leftReserved - 4) / 2 : 0;

  const { contours } = await textToPolygonContours(
    params.text,
    params.font,
    textAreaWidth,
    textAreaHeight
  );

  if (contours.length > 0) {
    const textCs = CrossSection.ofPolygons(contours, 'EvenOdd');
    if (params.reliefMode === 'debossed') {
      const cutDepth = Math.min(params.reliefHeightMm, params.baseThicknessMm - 0.8);
      const textCut = textCs
        .extrude(cutDepth + 0.5)
        .translate([textCenterOffsetX, 0, params.baseThicknessMm - cutDepth]);
      const carved = baseSolid.subtract(textCut);
      textCut.delete();
      baseSolid.delete();
      baseSolid = carved;
    } else {
      const textRelief = textCs
        .extrude(params.reliefHeightMm)
        .translate([textCenterOffsetX, 0, params.baseThicknessMm]);
      if (accentSolid) {
        const merged = accentSolid.add(textRelief);
        textRelief.delete();
        accentSolid.delete();
        accentSolid = merged;
      } else {
        accentSolid = textRelief;
      }
    }
    textCs.delete();
  }

  const parts: CadPartMesh[] = [];
  let totalVolume = Math.max(0, baseSolid.volume());
  parts.push(manifoldToPartMesh('Base do Chaveiro', params.baseColor, baseSolid));

  if (accentSolid) {
    totalVolume += Math.max(0, accentSolid.volume());
    parts.push(manifoldToPartMesh('Texto e Borda', params.accentColor, accentSolid));
    accentSolid.delete();
  }
  baseSolid.delete();

  const totalHeight =
    params.reliefMode === 'raised' || params.borderEnabled
      ? params.baseThicknessMm + params.reliefHeightMm
      : params.baseThicknessMm;

  const estimatedWeightG = Number(((totalVolume / 1000) * 1.24).toFixed(1));
  const estimatedPrintMinutes = Math.max(6, Math.round(estimatedWeightG * 2.4));
  const triangleCount = parts.reduce((acc, p) => acc + Math.floor(p.indices.length / 3), 0);

  return {
    generatorSlug: 'chaveiro-retangular',
    parts,
    warnings,
    metrics: {
      widthMm: Number(params.widthMm.toFixed(1)),
      depthMm: Number(params.heightMm.toFixed(1)),
      heightMm: Number(totalHeight.toFixed(1)),
      volumeMm3: Math.round(totalVolume),
      estimatedWeightG,
      estimatedPrintMinutes,
      triangleCount,
    },
  };
}
