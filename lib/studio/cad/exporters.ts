import JSZip from 'jszip';
import type { CadPartMesh } from './types';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeHexColor(hex: string): string {
  const clean = (hex || '#f97316').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}FF`;
  }
  return '#F97316FF';
}

export function exportPartsToBinaryStl(parts: CadPartMesh[], headerLabel = 'AM3D Studio'): Uint8Array {
  let totalTriangles = 0;
  for (const part of parts) {
    totalTriangles += Math.floor(part.indices.length / 3);
  }

  const buffer = new ArrayBuffer(84 + totalTriangles * 50);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const headerBytes = new TextEncoder().encode(`${headerLabel} Binary STL (mm)`).slice(0, 80);
  bytes.set(headerBytes, 0);
  view.setUint32(80, totalTriangles, true);

  let offset = 84;
  for (const part of parts) {
    const pos = part.positions;
    const norm = part.normals;
    const idx = part.indices;

    for (let i = 0; i + 2 < idx.length; i += 3) {
      const a = idx[i] * 3;
      const b = idx[i + 1] * 3;
      const c = idx[i + 2] * 3;

      view.setFloat32(offset, norm[a] || 0, true);
      view.setFloat32(offset + 4, norm[a + 1] || 0, true);
      view.setFloat32(offset + 8, norm[a + 2] || 1, true);

      view.setFloat32(offset + 12, pos[a], true);
      view.setFloat32(offset + 16, pos[a + 1], true);
      view.setFloat32(offset + 20, pos[a + 2], true);

      view.setFloat32(offset + 24, pos[b], true);
      view.setFloat32(offset + 28, pos[b + 1], true);
      view.setFloat32(offset + 32, pos[b + 2], true);

      view.setFloat32(offset + 36, pos[c], true);
      view.setFloat32(offset + 40, pos[c + 1], true);
      view.setFloat32(offset + 44, pos[c + 2], true);

      view.setUint16(offset + 48, 0, true);
      offset += 50;
    }
  }

  return bytes;
}

export async function exportPartsTo3mf(
  parts: CadPartMesh[],
  modelTitle = 'AM3D Studio Custom Model'
): Promise<Uint8Array> {
  const zip = new JSZip();

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;

  const colorEntries = parts
    .map(
      (p, idx) =>
        `      <base name="${escapeXml(p.name || `Part ${idx + 1}`)}" displaycolor="${normalizeHexColor(p.color)}" />`
    )
    .join('\n');

  const objectsXml = parts
    .map((part, pIdx) => {
      const objectId = pIdx + 2;
      const verts: string[] = [];
      const tris: string[] = [];

      // Deduplicate vertex positions per part cleanly for compact 3MF XML
      const vertMap = new Map<string, number>();
      const vertList: number[] = [];
      const getVertIndex = (x: number, y: number, z: number) => {
        const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
        const existing = vertMap.get(key);
        if (existing !== undefined) return existing;
        const nextIdx = vertList.length;
        vertMap.set(key, nextIdx);
        vertList.push(nextIdx);
        verts.push(`          <vertex x="${x.toFixed(4)}" y="${y.toFixed(4)}" z="${z.toFixed(4)}" />`);
        return nextIdx;
      };

      const pos = part.positions;
      const idx = part.indices;
      for (let i = 0; i + 2 < idx.length; i += 3) {
        const a = idx[i] * 3;
        const b = idx[i + 1] * 3;
        const c = idx[i + 2] * 3;
        const v1 = getVertIndex(pos[a], pos[a + 1], pos[a + 2]);
        const v2 = getVertIndex(pos[b], pos[b + 1], pos[b + 2]);
        const v3 = getVertIndex(pos[c], pos[c + 1], pos[c + 2]);
        tris.push(`          <triangle v1="${v1}" v2="${v2}" v3="${v3}" pid="1" p1="${pIdx}" />`);
      }

      return `    <object id="${objectId}" type="model" name="${escapeXml(part.name)}" pid="1" pindex="${pIdx}">
      <mesh>
        <vertices>
${verts.join('\n')}
        </vertices>
        <triangles>
${tris.join('\n')}
        </triangles>
      </mesh>
    </object>`;
    })
    .join('\n');

  const buildItemsXml = parts
    .map((_, pIdx) => `    <item objectid="${pIdx + 2}" />`)
    .join('\n');

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <metadata name="Title">${escapeXml(modelTitle)}</metadata>
  <metadata name="Designer">AM3D Studio</metadata>
  <resources>
    <basematerials id="1">
${colorEntries}
    </basematerials>
${objectsXml}
  </resources>
  <build>
${buildItemsXml}
  </build>
</model>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', relsXml);
  zip.folder('3D')?.file('3dmodel.model', modelXml);

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
