import Module, { type ManifoldToplevel } from 'manifold-3d';

let instancePromise: Promise<ManifoldToplevel> | null = null;

export async function getManifoldKernel(): Promise<ManifoldToplevel> {
  if (!instancePromise) {
    instancePromise = (async () => {
      const isNode =
        typeof process !== 'undefined' &&
        Boolean(process.versions && process.versions.node) &&
        typeof window === 'undefined' &&
        typeof self === 'undefined';

      const wasmModule = await Module(
        isNode
          ? undefined
          : {
              locateFile: () => '/wasm/manifold.wasm',
            }
      );
      wasmModule.setup();
      return wasmModule;
    })();
  }
  return instancePromise;
}

export function getRoundedRectPoints(
  width: number,
  height: number,
  radius: number,
  segments = 8
): Array<[number, number]> {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.max(0.2, Math.min(radius, hw - 0.2, hh - 0.2));
  const pts: Array<[number, number]> = [];
  const corners = [
    { cx: hw - r, cy: hh - r, start: 0 },
    { cx: -hw + r, cy: hh - r, start: Math.PI / 2 },
    { cx: -hw + r, cy: -hh + r, start: Math.PI },
    { cx: hw - r, cy: -hh + r, start: (3 * Math.PI) / 2 },
  ];

  for (const c of corners) {
    for (let i = 0; i <= segments; i++) {
      const a = c.start + (i / segments) * (Math.PI / 2);
      pts.push([c.cx + Math.cos(a) * r, c.cy + Math.sin(a) * r]);
    }
  }
  return pts;
}

export function getCirclePoints(cx: number, cy: number, radius: number, segments = 32): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  }
  return pts;
}

export function polygonArea(pts: Array<[number, number]>): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

export function ensureCCW(pts: Array<[number, number]>): Array<[number, number]> {
  return polygonArea(pts) < 0 ? [...pts].reverse() : pts;
}

export function manifoldToPartMesh(
  name: string,
  color: string,
  manifoldObj: ReturnType<ManifoldToplevel['Manifold']['cube']>
) {
  const mesh = manifoldObj.getMesh();
  const numVert = mesh.numVert;
  const numProp = mesh.numProp;
  const vertProperties = mesh.vertProperties;
  const triVerts = mesh.triVerts;

  const positions = new Float32Array(triVerts.length * 3);
  const normals = new Float32Array(triVerts.length * 3);
  const indices = new Uint32Array(triVerts.length);

  for (let t = 0; t < triVerts.length; t += 3) {
    const i0 = triVerts[t];
    const i1 = triVerts[t + 1];
    const i2 = triVerts[t + 2];

    if (i0 >= numVert || i1 >= numVert || i2 >= numVert) continue;

    const x0 = vertProperties[i0 * numProp];
    const y0 = vertProperties[i0 * numProp + 1];
    const z0 = vertProperties[i0 * numProp + 2];

    const x1 = vertProperties[i1 * numProp];
    const y1 = vertProperties[i1 * numProp + 1];
    const z1 = vertProperties[i1 * numProp + 2];

    const x2 = vertProperties[i2 * numProp];
    const y2 = vertProperties[i2 * numProp + 1];
    const z2 = vertProperties[i2 * numProp + 2];

    const ux = x1 - x0;
    const uy = y1 - y0;
    const uz = z1 - z0;
    const vx = x2 - x0;
    const vy = y2 - y0;
    const vz = z2 - z0;

    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const outBase = t * 3;
    positions[outBase] = x0;
    positions[outBase + 1] = y0;
    positions[outBase + 2] = z0;
    positions[outBase + 3] = x1;
    positions[outBase + 4] = y1;
    positions[outBase + 5] = z1;
    positions[outBase + 6] = x2;
    positions[outBase + 7] = y2;
    positions[outBase + 8] = z2;

    normals[outBase] = nx;
    normals[outBase + 1] = ny;
    normals[outBase + 2] = nz;
    normals[outBase + 3] = nx;
    normals[outBase + 4] = ny;
    normals[outBase + 5] = nz;
    normals[outBase + 6] = nx;
    normals[outBase + 7] = ny;
    normals[outBase + 8] = nz;

    indices[t] = t;
    indices[t + 1] = t + 1;
    indices[t + 2] = t + 2;
  }

  return {
    name,
    color,
    positions,
    normals,
    indices,
  };
}
