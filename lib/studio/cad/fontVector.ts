import * as opentypeModule from 'opentype.js';
import type { Font, PathCommand } from 'opentype.js';
import type { PolygonContour, Vec2Point } from './types';

// Node resolves the CommonJS default; webpack resolves the named ESM exports.
const opentype = (Reflect.get(opentypeModule, 'default') || opentypeModule) as typeof opentypeModule;

const fontCache = new Map<string, Promise<Font>>();

const FONT_FILE_MAP: Record<string, string> = {
  'DejaVuSans-Bold': '/fonts/DejaVuSans-Bold.ttf',
  'LiberationSans-Bold': '/fonts/LiberationSans-Bold.ttf',
  'DejaVuSerif-Bold': '/fonts/DejaVuSerif-Bold.ttf',
  'JetBrainsMono-Bold': '/fonts/JetBrainsMono-Bold.ttf',
};

export async function loadStudioFont(fontId: string): Promise<Font> {
  const normalized = FONT_FILE_MAP[fontId] ? fontId : 'DejaVuSans-Bold';
  const existing = fontCache.get(normalized);
  if (existing) return existing;

  const loader = (async () => {
    const isNode =
      typeof process !== 'undefined' &&
      Boolean(process.versions && process.versions.node) &&
      typeof window === 'undefined' &&
      typeof self === 'undefined';

    let arrayBuffer: ArrayBuffer;
    if (isNode) {
      const fs = await import('node:fs/promises');
      const path = await import('node:path');
      const rel = FONT_FILE_MAP[normalized].replace(/^\//, '');
      const buf = await fs.readFile(path.join(process.cwd(), 'public', rel));
      arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    } else {
      const res = await fetch(FONT_FILE_MAP[normalized]);
      if (!res.ok) {
        throw new Error(`Falha ao carregar fonte ${normalized}`);
      }
      arrayBuffer = await res.arrayBuffer();
    }
    return opentype.parse(arrayBuffer);
  })();

  fontCache.set(normalized, loader);
  return loader;
}

function sampleQuad(p0: Vec2Point, p1: Vec2Point, p2: Vec2Point, steps = 6): Vec2Point[] {
  const out: Vec2Point[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    out.push([
      mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
      mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

function sampleCubic(
  p0: Vec2Point,
  p1: Vec2Point,
  p2: Vec2Point,
  p3: Vec2Point,
  steps = 8
): Vec2Point[] {
  const out: Vec2Point[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    out.push([
      mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
      mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

export function commandsToContours(commands: PathCommand[]): PolygonContour[] {
  const contours: PolygonContour[] = [];
  let current: PolygonContour = [];
  let cursor: Vec2Point = [0, 0];
  let start: Vec2Point = [0, 0];

  const closeCurrent = () => {
    if (current.length >= 3) {
      const first = current[0];
      const last = current[current.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) {
        current.pop();
      }
      if (current.length >= 3) {
        contours.push(current);
      }
    }
    current = [];
  };

  for (const cmd of commands) {
    if (cmd.type === 'M') {
      closeCurrent();
      cursor = [cmd.x, -cmd.y];
      start = cursor;
      current = [cursor];
    } else if (cmd.type === 'L') {
      cursor = [cmd.x, -cmd.y];
      current.push(cursor);
    } else if (cmd.type === 'Q') {
      const ctrl: Vec2Point = [cmd.x1, -cmd.y1];
      const end: Vec2Point = [cmd.x, -cmd.y];
      current.push(...sampleQuad(cursor, ctrl, end, 6));
      cursor = end;
    } else if (cmd.type === 'C') {
      const c1: Vec2Point = [cmd.x1, -cmd.y1];
      const c2: Vec2Point = [cmd.x2, -cmd.y2];
      const end: Vec2Point = [cmd.x, -cmd.y];
      current.push(...sampleCubic(cursor, c1, c2, end, 8));
      cursor = end;
    } else if (cmd.type === 'Z') {
      closeCurrent();
      cursor = start;
    }
  }
  closeCurrent();
  return contours;
}

export async function textToPolygonContours(
  text: string,
  fontId: string,
  targetWidthMm: number,
  targetHeightMm: number
): Promise<{ contours: PolygonContour[]; width: number; height: number }> {
  const safeText = (text || 'AM3D').trim().slice(0, 28) || 'AM3D';
  const font = await loadStudioFont(fontId);

  // Manual glyph-by-glyph path build avoids GSUB lookupType 6 substFormat 2 crashes
  // present in DejaVuSans-Bold, DejaVuSerif-Bold, and JetBrainsMono-Bold
  const fontSize = 20;
  const scale = fontSize / (font.unitsPerEm || 1000);
  const allCommands: PathCommand[] = [];
  let penX = 0;

  for (let i = 0; i < safeText.length; i++) {
    const ch = safeText[i];
    const glyph = font.charToGlyph(ch);
    if (i > 0) {
      const prevGlyph = font.charToGlyph(safeText[i - 1]);
      penX += font.getKerningValue(prevGlyph, glyph) * scale;
    }
    const gPath = glyph.getPath(penX, 0, fontSize);
    allCommands.push(...gPath.commands);
    penX += (glyph.advanceWidth || font.unitsPerEm * 0.5) * scale;
  }

  const rawContours = commandsToContours(allCommands);

  if (rawContours.length === 0) {
    return { contours: [], width: 0, height: 0 };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const c of rawContours) {
    for (const [x, y] of c) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const rawW = Math.max(1e-3, maxX - minX);
  const rawH = Math.max(1e-3, maxY - minY);
  const fitScale = Math.min(targetWidthMm / rawW, targetHeightMm / rawH);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const contours = rawContours.map((contour) =>
    contour.map(([x, y]): Vec2Point => [(x - cx) * fitScale, (y - cy) * fitScale])
  );

  return {
    contours,
    width: rawW * fitScale,
    height: rawH * fitScale,
  };
}
