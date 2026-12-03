import {
  ensureCCW,
  getCirclePoints,
  getManifoldKernel,
  getRoundedRectPoints,
  manifoldToPartMesh,
} from '../manifoldKernel';
import { textToPolygonContours } from '../fontVector';
import type { CadGenerationResult, CadPartMesh, NfcKeychainParams } from '../types';

export async function generateNfcKeychain(
  raw: Partial<NfcKeychainParams>
): Promise<CadGenerationResult> {
  const params: NfcKeychainParams = {
    label: String(raw.label ?? 'NFC').slice(0, 12),
    font: String(raw.font || 'JetBrainsMono-Bold'),
    shape: raw.shape === 'round' ? 'round' : 'rounded-square',
    outerDiameterMm: Math.min(70, Math.max(30, Number(raw.outerDiameterMm || 38))),
    totalThicknessMm: Math.min(10, Math.max(3.2, Number(raw.totalThicknessMm || 4.6))),
    cavityDiameterMm: Math.min(36, Math.max(18, Number(raw.cavityDiameterMm || 25.6))),
    cavityDepthMm: Math.min(3.5, Math.max(0.5, Number(raw.cavityDepthMm || 0.9))),
    bottomWallMm: Math.min(4, Math.max(0.6, Number(raw.bottomWallMm || 1.4))),
    includeLid: raw.includeLid !== undefined ? Boolean(raw.includeLid) : true,
    lidToleranceMm: Math.min(0.45, Math.max(0.05, Number(raw.lidToleranceMm || 0.18))),
    holeEnabled: raw.holeEnabled !== undefined ? Boolean(raw.holeEnabled) : true,
    holeDiameterMm: Math.min(7, Math.max(2.4, Number(raw.holeDiameterMm || 4.0))),
    baseColor: String(raw.baseColor || '#1e293b'),
    accentColor: String(raw.accentColor || '#f97316'),
  };

  const warnings: string[] = [];
  const radialWall = (params.outerDiameterMm - params.cavityDiameterMm) / 2;
  if (radialWall < 2.0) {
    warnings.push(
      `Atenção: parede lateral da cavidade (${radialWall.toFixed(2)} mm) abaixo do mínimo recomendado de 2.0 mm. Risco de rompimento da cavidade NFC.`
    );
  }
  const topWallLeft = params.totalThicknessMm - params.bottomWallMm - params.cavityDepthMm;
  if (topWallLeft < 0.8) {
    warnings.push(
      `Atenção: folga superior de fechamento (${topWallLeft.toFixed(2)} mm) insuficiente (< 0.8 mm). Aumente a espessura total.`
    );
  }

  const { Manifold, CrossSection } = await getManifoldKernel();

  const outerPoly =
    params.shape === 'round'
      ? ensureCCW(getCirclePoints(0, 0, params.outerDiameterMm / 2, 48))
      : ensureCCW(getRoundedRectPoints(params.outerDiameterMm, params.outerDiameterMm, 7, 8));

  const bodyCs = CrossSection.ofPolygons([outerPoly], 'EvenOdd');
  let bodySolid = bodyCs.extrude(params.totalThicknessMm);
  bodyCs.delete();

  // Calibrated NFC pocket from the bottom or top depending on lid mode
  const pocketCyl = Manifold.cylinder(
    params.cavityDepthMm + (params.includeLid ? 1.2 : 0.4),
    params.cavityDiameterMm / 2,
    params.cavityDiameterMm / 2,
    48
  ).translate([0, 0, params.bottomWallMm]);

  const bodyWithPocket = bodySolid.subtract(pocketCyl);
  pocketCyl.delete();
  bodySolid.delete();
  bodySolid = bodyWithPocket;

  if (params.holeEnabled) {
    const holePos = -params.outerDiameterMm / 2 + 4.4;
    const holeCyl = Manifold.cylinder(
      params.totalThicknessMm + 2,
      params.holeDiameterMm / 2,
      params.holeDiameterMm / 2,
      24
    ).translate([holePos, holePos * -0.55, -0.5]);
    const drilled = bodySolid.subtract(holeCyl);
    holeCyl.delete();
    bodySolid.delete();
    bodySolid = drilled;
  }

  const parts: CadPartMesh[] = [];
  let totalVolume = Math.max(0, bodySolid.volume());
  parts.push(manifoldToPartMesh('Corpo com Cavidade NFC', params.baseColor, bodySolid));
  bodySolid.delete();

  // Optional press-fit lid placed cleanly next to the main body
  let lidSolid: ReturnType<typeof Manifold.cube> | null = null;
  if (params.includeLid) {
    const lidHeight = Math.max(0.8, params.totalThicknessMm - params.bottomWallMm - params.cavityDepthMm);
    const lidRadius = Math.max(4, params.cavityDiameterMm / 2 - params.lidToleranceMm);
    const lidOffsetX = params.outerDiameterMm + 8;

    lidSolid = Manifold.cylinder(lidHeight, lidRadius, lidRadius, 48).translate([lidOffsetX, 0, 0]);
    totalVolume += Math.max(0, lidSolid.volume());
    parts.push(manifoldToPartMesh('Tampa Press-Fit NFC', params.baseColor, lidSolid));
    lidSolid.delete();
  }

  // Optional label embossed on top face of the NFC body (or lid)
  let reliefHeight = 0;
  if (params.label.trim().length > 0) {
    reliefHeight = 0.8;
    const labelPoly = await textToPolygonContours(
      params.label,
      params.font,
      params.cavityDiameterMm * 0.65,
      params.cavityDiameterMm * 0.35
    );
    if (labelPoly.contours.length > 0) {
      const labelCs = CrossSection.ofPolygons(labelPoly.contours, 'EvenOdd');
      const targetZ = params.includeLid ? Math.max(0.8, params.totalThicknessMm - params.bottomWallMm - params.cavityDepthMm) : params.totalThicknessMm;
      const targetX = params.includeLid ? params.outerDiameterMm + 8 : 0;
      const labelSolid = labelCs.extrude(reliefHeight).translate([targetX, 0, targetZ]);
      totalVolume += Math.max(0, labelSolid.volume());
      parts.push(manifoldToPartMesh('Identificação NFC', params.accentColor, labelSolid));
      labelSolid.delete();
      labelCs.delete();
    }
  }

  const totalWidth = params.includeLid
    ? params.outerDiameterMm + 8 + params.cavityDiameterMm
    : params.outerDiameterMm;
  const estimatedWeightG = Number(((totalVolume / 1000) * 1.24).toFixed(1));
  const estimatedPrintMinutes = Math.max(7, Math.round(estimatedWeightG * 2.5));
  const triangleCount = parts.reduce((acc, p) => acc + Math.floor(p.indices.length / 3), 0);

  return {
    generatorSlug: 'chaveiro-nfc',
    parts,
    warnings,
    metrics: {
      widthMm: Number(totalWidth.toFixed(1)),
      depthMm: Number(params.outerDiameterMm.toFixed(1)),
      heightMm: Number((params.totalThicknessMm + reliefHeight).toFixed(1)),
      volumeMm3: Math.round(totalVolume),
      estimatedWeightG,
      estimatedPrintMinutes,
      triangleCount,
    },
  };
}
