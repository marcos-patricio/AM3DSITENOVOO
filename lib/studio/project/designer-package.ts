import type { ImportedProject } from './importer';
import type { EditableRegion, PrintProject } from './types';
import {readPackageEntry,openProjectPackage,sha256} from './package';
import {validateRegion} from './customize';
import {projectToRegion} from './design';

export const DESIGNER_DESCRIPTOR='Metadata/am3d_designer.json';
export interface PreparedDesigner { format:'am3d-designer';version:1;title:string;geometrySha256:string;regions:EditableRegion[];exportFormats:Array<'3mf'|'stl'|'zip'> }

export async function geometryFingerprint(project:PrintProject):Promise<string>{
  const records=[];
  for(const p of project.parts)records.push({id:p.id,name:p.name,plateId:p.plateId,transform:p.transform,subtype:p.subtype,extruder:p.extruder,color:p.color,
    positions:await sha256(new Uint8Array(p.positions.buffer,p.positions.byteOffset,p.positions.byteLength)),indices:await sha256(new Uint8Array(p.indices.buffer,p.indices.byteOffset,p.indices.byteLength))});
  return sha256(new TextEncoder().encode(JSON.stringify(records)));
}

function validateDescriptor(value:PreparedDesigner,project:PrintProject){
  if(!value||value.format!=='am3d-designer'||value.version!==1||typeof value.title!=='string'||!value.title.trim()||value.title.length>160||!/^[a-f0-9]{64}$/.test(value.geometrySha256)||!Array.isArray(value.regions)||!value.regions.length||value.regions.length>8||new Set(value.regions.map(r=>r.id)).size!==value.regions.length||!Array.isArray(value.exportFormats)||!value.exportFormats.length||value.exportFormats.length>3||value.exportFormats.some(f=>!['3mf','stl','zip'].includes(f)))throw Error('Pacote AM3D Designer inválido.');
  for(const region of value.regions){
    validateRegion(region,project);
    if(!region.designer||region.replacePartIds.some(id=>project.parts.find(p=>p.id===id)?.subtype!=='normal_part'))throw Error('O pacote deve autorizar apenas decoração física substituível.');
    for(const id of region.replacePartIds){const part=project.parts.find(p=>p.id===id)!;for(let i=0;i<part.positions.length;i+=3){const z=projectToRegion(region,part.positions[i],part.positions[i+1],part.positions[i+2])[2];if(z<-.003||z>region.maxReliefMm+.003)throw Error('Um componente substituível ultrapassa a camada decorativa. Preserve a estrutura funcional.');}}
    const editable=new Set(region.replacePartIds);
    if(project.parts.some(p=>!editable.has(p.id)&&!region.protectedPartIds.includes(p.id)))throw Error('O pacote deixou componentes funcionais sem proteção.');
    if(!region.colors.every(c=>project.settings.colors?.some(p=>p.toLowerCase()===c.toLowerCase())))throw Error('A paleta deve corresponder aos filamentos reais.');
  }
}

export async function readPreparedDesigner(source:ImportedProject):Promise<PreparedDesigner|undefined>{
  if(!source.zip?.file(DESIGNER_DESCRIPTOR))return;
  const bytes=await readPackageEntry(source.zip,DESIGNER_DESCRIPTOR,96*1024);
  const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)) as PreparedDesigner;
  validateDescriptor(value,source.project);
  if(value.geometrySha256!==await geometryFingerprint(source.project))throw Error('O pacote preparado não corresponde à geometria. Solicite uma revisão válida ao modelador.');
  return value;
}

/** Creates a copy; the original package and every model/settings entry stay intact. */
export async function prepareDesignerPackage(source:ImportedProject,regions:EditableRegion[],title:string):Promise<Uint8Array>{
  if(!source.zip)throw Error('Envie um projeto 3MF preparado.');
  const value:PreparedDesigner={format:'am3d-designer',version:1,title,geometrySha256:await geometryFingerprint(source.project),regions,exportFormats:['3mf','zip','stl']};
  validateDescriptor(value,source.project);
  const zip=await openProjectPackage(source.original);zip.file(DESIGNER_DESCRIPTOR,JSON.stringify(value));
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE',compressionOptions:{level:6}});
}
