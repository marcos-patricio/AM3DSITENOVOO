import type { PolygonContour, Vec2Point } from './types';

function tokenizePathData(d: string): string[] {
  const re = /([a-zA-Z])|([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/g;
  const tokens: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(d)) !== null) {
    tokens.push(m[0]);
  }
  return tokens;
}

function sampleQuadratic(p0: Vec2Point, p1: Vec2Point, p2: Vec2Point, steps = 6): Vec2Point[] {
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

function sampleCubicBezier(p0: Vec2Point, p1: Vec2Point, p2: Vec2Point, p3: Vec2Point, steps = 8): Vec2Point[] {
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

function parseSvgPathData(d: string): PolygonContour[] {
  const tokens = tokenizePathData(d);
  const contours: PolygonContour[] = [];
  let current: PolygonContour = [];
  let cursor: Vec2Point = [0, 0];
  let start: Vec2Point = [0, 0];
  let lastCubicCtrl: Vec2Point | null = null;
  let lastQuadCtrl: Vec2Point | null = null;
  let idx = 0;
  let cmd = '';

  const isCmd = (tok: string) => /^[a-zA-Z]$/.test(tok);
  const nextNum = () => {
    const val = parseFloat(tokens[idx++]);
    return Number.isFinite(val) ? val : 0;
  };

  const flush = () => {
    if (current.length >= 3) {
      const f = current[0];
      const l = current[current.length - 1];
      if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 1e-4) current.pop();
      if (current.length >= 3) contours.push(current);
    }
    current = [];
  };

  while (idx < tokens.length) {
    if (isCmd(tokens[idx])) {
      cmd = tokens[idx++];
    } else if (!cmd) {
      idx++;
      continue;
    }

    const rel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === 'Z') {
      flush();
      cursor = start;
      lastCubicCtrl = null;
      lastQuadCtrl = null;
      cmd = '';
      continue;
    }

    if (upper === 'M') {
      const nx = nextNum() + (rel ? cursor[0] : 0);
      const ny = nextNum() + (rel ? cursor[1] : 0);
      flush();
      cursor = [nx, ny];
      start = cursor;
      current = [cursor];
      cmd = rel ? 'l' : 'L';
      lastCubicCtrl = null;
      lastQuadCtrl = null;
      continue;
    }

    if (upper === 'L') {
      const nx = nextNum() + (rel ? cursor[0] : 0);
      const ny = nextNum() + (rel ? cursor[1] : 0);
      cursor = [nx, ny];
      current.push(cursor);
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'H') {
      const nx = nextNum() + (rel ? cursor[0] : 0);
      cursor = [nx, cursor[1]];
      current.push(cursor);
    } else if (upper === 'V') {
      const ny = nextNum() + (rel ? cursor[1] : 0);
      cursor = [cursor[0], ny];
      current.push(cursor);
    } else if (upper === 'C') {
      const x1 = nextNum() + (rel ? cursor[0] : 0);
      const y1 = nextNum() + (rel ? cursor[1] : 0);
      const x2 = nextNum() + (rel ? cursor[0] : 0);
      const y2 = nextNum() + (rel ? cursor[1] : 0);
      const x = nextNum() + (rel ? cursor[0] : 0);
      const y = nextNum() + (rel ? cursor[1] : 0);
      current.push(...sampleCubicBezier(cursor, [x1, y1], [x2, y2], [x, y]));
      lastCubicCtrl = [x2, y2];
      lastQuadCtrl = null;
      cursor = [x, y];
    } else if (upper === 'S') {
      const x1 = lastCubicCtrl ? 2 * cursor[0] - lastCubicCtrl[0] : cursor[0];
      const y1 = lastCubicCtrl ? 2 * cursor[1] - lastCubicCtrl[1] : cursor[1];
      const x2 = nextNum() + (rel ? cursor[0] : 0);
      const y2 = nextNum() + (rel ? cursor[1] : 0);
      const x = nextNum() + (rel ? cursor[0] : 0);
      const y = nextNum() + (rel ? cursor[1] : 0);
      current.push(...sampleCubicBezier(cursor, [x1, y1], [x2, y2], [x, y]));
      lastCubicCtrl = [x2, y2];
      lastQuadCtrl = null;
      cursor = [x, y];
    } else if (upper === 'Q') {
      const x1 = nextNum() + (rel ? cursor[0] : 0);
      const y1 = nextNum() + (rel ? cursor[1] : 0);
      const x = nextNum() + (rel ? cursor[0] : 0);
      const y = nextNum() + (rel ? cursor[1] : 0);
      current.push(...sampleQuadratic(cursor, [x1, y1], [x, y]));
      lastQuadCtrl = [x1, y1];
      lastCubicCtrl = null;
      cursor = [x, y];
    } else if (upper === 'T') {
      const x1: number = lastQuadCtrl ? 2 * cursor[0] - lastQuadCtrl[0] : cursor[0];
      const y1: number = lastQuadCtrl ? 2 * cursor[1] - lastQuadCtrl[1] : cursor[1];
      const x = nextNum() + (rel ? cursor[0] : 0);
      const y = nextNum() + (rel ? cursor[1] : 0);
      current.push(...sampleQuadratic(cursor, [x1, y1], [x, y]));
      lastQuadCtrl = [x1, y1];
      lastCubicCtrl = null;
      cursor = [x, y];
    } else if (upper === 'A') {
      // Approximate elliptical arc endpoints cleanly
      nextNum();
      nextNum();
      nextNum();
      nextNum();
      nextNum();
      const x = nextNum() + (rel ? cursor[0] : 0);
      const y = nextNum() + (rel ? cursor[1] : 0);
      cursor = [x, y];
      current.push(cursor);
    } else {
      idx++;
    }
  }
  flush();
  return contours;
}

function getAttr(tag: string, name: string): string | null {
  const m = new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag);
  return m ? m[1] : null;
}

export const DEFAULT_AM3D_BADGE_SVG = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <polygon points="50,6 92,84 68,84 50,47 32,84 8,84"/>
  <circle cx="50" cy="74" r="11"/>
</svg>`;

export function svgToPolygonContours(
  svgMarkup: string,
  targetWidthMm: number,
  targetHeightMm: number
): { contours: PolygonContour[]; width: number; height: number } {
  const source = svgMarkup?.trim() || DEFAULT_AM3D_BADGE_SVG;
  const rawContours: PolygonContour[] = [];

  const pathMatches = source.match(/<path\b[^>]*>/gi) || [];
  for (const tag of pathMatches) {
    const d = getAttr(tag, 'd');
    if (d) {
      rawContours.push(...parseSvgPathData(d));
    }
  }

  const rectMatches = source.match(/<rect\b[^>]*>/gi) || [];
  for (const tag of rectMatches) {
    const x = parseFloat(getAttr(tag, 'x') || '0');
    const y = parseFloat(getAttr(tag, 'y') || '0');
    const w = parseFloat(getAttr(tag, 'width') || '0');
    const h = parseFloat(getAttr(tag, 'height') || '0');
    if (w > 0 && h > 0) {
      rawContours.push([
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ]);
    }
  }

  const circleMatches = source.match(/<circle\b[^>]*>/gi) || [];
  for (const tag of circleMatches) {
    const cx = parseFloat(getAttr(tag, 'cx') || '0');
    const cy = parseFloat(getAttr(tag, 'cy') || '0');
    const r = parseFloat(getAttr(tag, 'r') || '0');
    if (r > 0) {
      const pts: PolygonContour = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      rawContours.push(pts);
    }
  }

  const polyMatches = source.match(/<(?:polygon|polyline)\b[^>]*>/gi) || [];
  for (const tag of polyMatches) {
    const ptsAttr = getAttr(tag, 'points');
    if (ptsAttr) {
      const nums = ptsAttr.match(/[-+]?(?:\d*\.\d+|\d+\.?)/g)?.map(Number) || [];
      const contour: PolygonContour = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        contour.push([nums[i], nums[i + 1]]);
      }
      if (contour.length >= 3) rawContours.push(contour);
    }
  }

  if (rawContours.length === 0) {
    return svgToPolygonContours(DEFAULT_AM3D_BADGE_SVG, targetWidthMm, targetHeightMm);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  // Flip SVG Y axis to CAD Z-up XY plane
  const flipped = rawContours.map((c) =>
    c.map(([x, y]): Vec2Point => {
      const fy = -y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (fy < minY) minY = fy;
      if (fy > maxY) maxY = fy;
      return [x, fy];
    })
  );

  const rawW = Math.max(1e-3, maxX - minX);
  const rawH = Math.max(1e-3, maxY - minY);
  const scale = Math.min(targetWidthMm / rawW, targetHeightMm / rawH);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return {
    contours: flipped.map((c) => c.map(([x, y]): Vec2Point => [(x - cx) * scale, (y - cy) * scale])),
    width: rawW * scale,
    height: rawH * scale,
  };
}
