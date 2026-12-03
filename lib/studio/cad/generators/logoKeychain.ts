import {
  ensureCCW,
  getManifoldKernel,
  getRoundedRectPoints,
  manifoldToPartMesh,
} from '../manifoldKernel';
import { textToPolygonContours } from '../fontVector';
import { svgToPolygonContours } from '../svgVector';
import type { CadGenerationResult, CadPartMesh, LogoKeychainParams } from '../types';

export async function generateLogoKeychain(
  raw: Partial<LogoKeychainParams>
): Promise<CadGenerationResult> {
  const params: LogoKeychainParams = {
    text: String(raw.text ?? 'AM3D STUDIO').slice(0, 24),
    font: String(raw.font || 'LiberationSans-Bold'),
    svgContent: String(raw.svgContent || ''),
    svgScale: Math.min(1.5, Math.max(0.4, Number(raw.svgScale || 1))),
    layout:
      raw.layout === 'logo-only' || raw.layout === 'stacked' ? raw.layout : 'side-by-side',
    widthMm: Math.min(130, Math.max(36, Number(raw.widthMm || 64))),
    heightMm: Math.min(80, Math.max(20, Number(raw.heightMm || 30))),
    baseThicknessMm: Math.min(8, Math.max(2, Number(raw.baseThicknessMm || 3.4))),
    reliefHeightMm: Math.min(3, Math.max(0.4, Number(raw.reliefHeightMm || 1.2))),
    cornerRadiusMm: Math.min(20, Math.max(0.5, Number(raw.cornerRadiusMm || 6))),
    borderEnabled: raw.borderEnabled !== undefined ? Boolean(raw.borderEnabled) : true,
    holeEnabled: raw.holeEnabled !== undefined ? Boolean(raw.holeEnabled) : true,
    holeDiameterMm: Math.min(8, Math.max(2.4, Number(raw.holeDiameterMm || 4.2))),
    baseColor: String(raw.baseColor || '#111827'),
    accentColor: String(raw.accentColor || '#ffad47'),
  };

  const warnings: string[] = [];
  if (!params.svgContent.trim()) {
    warnings.push('Exibindo emblema padrão AM3D. Envie um arquivo .svg para usar sua própria marca.');
  }

  const { Manifold, CrossSection } = await getManifoldKernel();

  const outerPoly = ensureCCW(
    getRoundedRectPoints(params.widthMm, params.heightMm, params.cornerRadiusMm, 8)
  );
  const baseCs = CrossSection.ofPolygons([outerPoly], 'EvenOdd');
  let baseSolid = baseCs.extrude(params.baseThicknessMm);
  baseCs.delete();

  const holeMargin = 4.2;
  const holeX = -params.widthMm / 2 + holeMargin + params.holeDiameterMm / 2;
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

  let accentSolid: ReturnType<typeof Manifold.cube> | null = null;
  const addAccent = (solid: ReturnType<typeof Manifold.cube>) => {
    if (!accentSolid) {
      accentSolid = solid;
    } else {
      const merged = accentSolid.add(solid);
      accentSolid.delete();
      solid.delete();
      accentSolid = merged;
    }
  };

  if (params.borderEnabled) {
    const bw = 1.5;
    const outerB = ensureCCW(getRoundedRectPoints(params.widthMm, params.heightMm, params.cornerRadiusMm, 8));
    const innerB = ensureCCW(
      getRoundedRectPoints(
        Math.max(8, params.widthMm - bw * 2),
        Math.max(8, params.heightMm - bw * 2),
        Math.max(0.3, params.cornerRadiusMm - bw),
        8
      )
    );
    const borderCs = CrossSection.ofPolygons([outerB, innerB], 'EvenOdd');
    addAccent(borderCs.extrude(params.reliefHeightMm).translate([0, 0, params.baseThicknessMm]));
    borderCs.delete();
  }

  const leftPad = params.holeEnabled ? holeMargin + params.holeDiameterMm + 4 : 4;
  const usableW = Math.max(14, params.widthMm - leftPad - 5);
  const usableH = Math.max(10, params.heightMm - 7);
  const centerX = params.holeEnabled ? (leftPad - 4) / 2 : 0;

  const hasText = params.layout !== 'logo-only' && params.text.trim().length > 0;
  let svgTargetW = usableW * 0.9 * params.svgScale;
  let svgTargetH = usableH * 0.86 * params.svgScale;
  let svgOffsetX = centerX;
  let svgOffsetY = 0;

  if (hasText && params.layout === 'side-by-side') {
    svgTargetW = usableW * 0.36 * params.svgScale;
    svgTargetH = usableH * 0.8 * params.svgScale;
    svgOffsetX = centerX - usableW * 0.27;
  } else if (hasText && params.layout === 'stacked') {
    svgTargetW = usableW * 0.65 * params.svgScale;
    svgTargetH = usableH * 0.52 * params.svgScale;
    svgOffsetY = usableH * 0.2;
  }

  const svgPoly = svgToPolygonContours(params.svgContent, svgTargetW, svgTargetH);
  if (svgPoly.contours.length > 0) {
    const logoCs = CrossSection.ofPolygons(svgPoly.contours, 'EvenOdd');
    addAccent(
      logoCs.extrude(params.reliefHeightMm).translate([svgOffsetX, svgOffsetY, params.baseThicknessMm])
    );
    logoCs.delete();
  }

  if (hasText) {
    const textW = params.layout === 'side-by-side' ? usableW * 0.54 : usableW * 0.88;
    const textH = params.layout === 'side-by-side' ? usableH * 0.52 : usableH * 0.28;
    const textX = params.layout === 'side-by-side' ? centerX + usableW * 0.2 : centerX;
    const textY = params.layout === 'stacked' ? -usableH * 0.28 : 0;

    const textPoly = await textToPolygonContours(params.text, params.font, textW, textH);
    if (textPoly.contours.length > 0) {
      const textCs = CrossSection.ofPolygons(textPoly.contours, 'EvenOdd');
      addAccent(textCs.extrude(params.reliefHeightMm).translate([textX, textY, params.baseThicknessMm]));
      textCs.delete();
    }
  }

  const parts: CadPartMesh[] = [];
  let totalVolume = Math.max(0, baseSolid.volume());
  parts.push(manifoldToPartMesh('Base do Chaveiro', params.baseColor, baseSolid));
  baseSolid.delete();

  if (accentSolid) {
    const solid = accentSolid as ReturnType<typeof Manifold.cube>;
    totalVolume += Math.max(0, solid.volume());
    parts.push(manifoldToPartMesh('Logotipo e Texto', params.accentColor, solid));
    solid.delete();
  }

  const estimatedWeightG = Number(((totalVolume / 1000) * 1.24).toFixed(1));
  const estimatedPrintMinutes = Math.max(8, Math.round(estimatedWeightG * 2.5));
  const triangleCount = parts.reduce((acc, p) => acc + Math.floor(p.indices.length / 3), 0);

  return {
    generatorSlug: 'chaveiro-logotipo',
    parts,
    warnings,
    metrics: {
      widthMm: Number(params.widthMm.toFixed(1)),
      depthMm: Number(params.heightMm.toFixed(1)),
      heightMm: Number((params.baseThicknessMm + params.reliefHeightMm).toFixed(1)),
      volumeMm3: Math.round(totalVolume),
      estimatedWeightG,
      estimatedPrintMinutes,
      triangleCount,
    },
  };
}
