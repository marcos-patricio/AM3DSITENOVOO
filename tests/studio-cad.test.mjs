import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import ts from 'typescript';
import JSZip from 'jszip';

const ROOT = process.cwd();
const TEST_ROOT = path.resolve(ROOT, '.local-tests');
await fs.mkdir(TEST_ROOT, { recursive: true });
const TMP_DIR = await fs.mkdtemp(path.join(TEST_ROOT, 'cad-'));

async function collectTsFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const out = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...(await collectTsFiles(full)));
    } else if (e.name.endsWith('.ts') && !e.name.endsWith('.worker.ts') && !e.name.endsWith('workerClient.ts')) {
      out.push(full);
    }
  }
  return out;
}

async function compileCadModules() {

  const srcBase = path.join(ROOT, 'lib/studio/cad');
  const files = await collectTsFiles(srcBase);

  for (const file of files) {
    const raw = await fs.readFile(file, 'utf8');
    const result = ts.transpileModule(raw, {
      compilerOptions: {
        module: ts.ModuleKind.ES2022,
        target: ts.ScriptTarget.ES2022,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        esModuleInterop: true,
      },
    });

    const rel = path.relative(srcBase, file).replace(/\.ts$/, '.mjs');
    const dest = path.join(TMP_DIR, rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });

    // Rewrite relative imports to .mjs for direct Node ESM execution
    const fixed = result.outputText.replace(
      /(from\s+['"])(\.\.?\/[^'"]+?)(['"])/g,
      (_, p1, p2, p3) => `${p1}${p2.endsWith('.mjs') ? p2 : `${p2}.mjs`}${p3}`
    );
    await fs.writeFile(dest, fixed, 'utf8');
  }

  await fs.writeFile(
    path.join(TMP_DIR, 'package.json'),
    JSON.stringify({ type: 'module' }),
    'utf8'
  );

}

console.log('--- [AM3D Studio Parametric CAD & Exporters Test Suite] ---');

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  ✔ [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✘ [FAIL] ${name}:`, err);
    failed++;
  }
}

await compileCadModules();

const { GENERATOR_REGISTRY, runGenerator } = await import(pathToFileURL(path.join(TMP_DIR, 'generators/registry.mjs')).href);
const { textToPolygonContours } = await import(pathToFileURL(path.join(TMP_DIR, 'fontVector.mjs')).href);
const { svgToPolygonContours } = await import(pathToFileURL(path.join(TMP_DIR, 'svgVector.mjs')).href);
const { exportPartsToBinaryStl, exportPartsTo3mf } = await import(pathToFileURL(path.join(TMP_DIR, 'exporters.mjs')).href);

await runTest('Registry exposes all 3 built-in parametric generators', async () => {
  assert.ok(GENERATOR_REGISTRY['chaveiro-retangular']);
  assert.ok(GENERATOR_REGISTRY['chaveiro-logotipo']);
  assert.ok(GENERATOR_REGISTRY['chaveiro-nfc']);
});

await runTest('All 4 bundled TTF fonts vectorize Portuguese text cleanly', async () => {
  const fonts = ['DejaVuSans-Bold', 'LiberationSans-Bold', 'DejaVuSerif-Bold', 'JetBrainsMono-Bold'];
  for (const font of fonts) {
    const res = await textToPolygonContours('AM3D Impressão', font, 45, 14);
    assert.ok(res.contours.length > 0, `No contours produced for ${font}`);
  }
});

await runTest('SVG vector parser extracts contours from path, circle, and rect elements', async () => {
  const svg = `<svg viewBox="0 0 100 100"><path d="M10 10 H90 V90 H10 Z"/><circle cx="50" cy="50" r="15"/><rect x="20" y="20" width="10" height="10"/></svg>`;
  const parsed = svgToPolygonContours(svg, 24, 24);
  assert.ok(parsed.contours.length >= 3);
});

await runTest('chaveiro-retangular generates Manifold geometry, valid binary STL, and multi-part 3MF', async () => {
  const res = await runGenerator('chaveiro-retangular', { text: 'AM3D TESTE', widthMm: 68, heightMm: 24 });
  assert.equal(res.parts.length, 2);
  assert.ok(res.metrics.volumeMm3 > 1000);

  const stl = exportPartsToBinaryStl(res.parts, 'Teste Retangular');
  const triCount = new DataView(stl.buffer, stl.byteOffset, stl.byteLength).getUint32(80, true);
  assert.equal(stl.byteLength, 84 + triCount * 50);
  assert.equal(triCount, res.metrics.triangleCount);

  const mfBytes = await exportPartsTo3mf(res.parts, 'Teste Retangular');
  const zip = await JSZip.loadAsync(mfBytes);
  const modelXml = await zip.file('3D/3dmodel.model')?.async('string');
  assert.ok(modelXml && modelXml.includes('unit="millimeter"') && modelXml.includes('<basematerials'));
});

await runTest('chaveiro-logotipo supports custom SVG upload + text relief', async () => {
  const svg = `<svg viewBox="0 0 60 60"><polygon points="30,5 55,55 5,55"/></svg>`;
  const res = await runGenerator('chaveiro-logotipo', { text: 'MARCA', svgContent: svg });
  assert.equal(res.parts.length, 2);
  assert.ok(res.metrics.triangleCount > 200);
});

await runTest('chaveiro-nfc generates calibrated NTAG215 cavity + lid and flags wall breaches', async () => {
  const okRes = await runGenerator('chaveiro-nfc', {
    outerDiameterMm: 38,
    cavityDiameterMm: 25.6,
    includeLid: true,
    label: 'NFC',
  });
  assert.equal(okRes.parts.length, 3);
  assert.equal(okRes.warnings.length, 0);

  const warnRes = await runGenerator('chaveiro-nfc', {
    outerDiameterMm: 30,
    cavityDiameterMm: 28,
    totalThicknessMm: 3.4,
    bottomWallMm: 1.8,
    cavityDepthMm: 1.4,
  });
  assert.ok(warnRes.warnings.length >= 1, 'Expected wall-breach warnings');
});

console.log(`\nTotal: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
if (!TMP_DIR.startsWith(TEST_ROOT + path.sep)) throw new Error('Invalid test directory');
await fs.rm(TMP_DIR, { recursive: true, force: true });
if (failed > 0) {
  console.error('RESULT: CAD TEST SUITE FAILED');
  process.exit(1);
}
console.log('RESULT: ALL CAD & EXPORTER TESTS PASSED ✔');
