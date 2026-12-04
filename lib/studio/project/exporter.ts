import { Matrix4, Vector3 } from 'three';
import type { Node, Document, Element } from '@xmldom/xmldom';
import { attribute as attr, children, descendants, openProjectPackage, readPackageEntry, xmlBytes } from './package';
import { customizeProject, toSolid } from './customize';
import { manifoldToPartMesh } from '../cad/manifoldKernel';
import { exportPartsTo3mf, exportPartsToBinaryStl } from '../cad/exporters';
import type { ImportedProject } from './importer';
import type { EditableRegion, ProjectEdit, ProjectPart } from './types';
import {emptyBounds,expandBounds} from './importer';

export async function printableParts(parts:ProjectPart[]){
  const baked:ProjectPart[]=[];
  for(const part of parts.filter(p=>p.subtype==='normal_part')){
    let solid=await toSolid(part);
    try{
      for(const negative of parts.filter(p=>p.subtype==='negative_part'&&p.buildIndex===part.buildIndex)){
        const cutter=await toSolid(negative);try{const cut=solid.subtract(cutter);solid.delete();solid=cut;}finally{cutter.delete();}
      }
      if(solid.status()!=='NoError'||solid.volume()<=0)throw new Error('Uma peça não possui volume imprimível válido.');
      const mesh=manifoldToPartMesh(part.name,part.color,solid),bounds=emptyBounds();for(let i=0;i<mesh.positions.length;i+=3)expandBounds(bounds,[mesh.positions[i],mesh.positions[i+1],mesh.positions[i+2]]);
      baked.push({...part,...mesh,bounds});
    }finally{solid.delete();}
  }
  return baked;
}

export async function exportCustomizedStl(source:ImportedProject,regions:EditableRegion[],edits:ProjectEdit[],plateId?:string){
  if(source.project.plates.length>1&&!plateId)throw new Error('Selecione uma placa para exportar STL.');
  const result=await customizeProject(source,regions,edits);const parts=await printableParts(result.parts.filter(p=>!plateId||p.plateId===plateId));
  if(!parts.length)throw new Error('Nenhuma geometria imprimível.');
  let union=await toSolid(parts[0]);
  try{for(const part of parts.slice(1)){const next=await toSolid(part);try{const sum=union.add(next);union.delete();union=sum;}finally{next.delete();}}
    if(union.status()!=='NoError'||union.volume()<=0)throw new Error('A união das peças não é uma malha válida.');
    return exportPartsToBinaryStl([manifoldToPartMesh('AM3DBR personalizado','#f97316',union)]);
  }finally{union.delete();}
}

function remapTree(original:Node,clone:Node,mapping:Map<Node,Node>){mapping.set(original,clone);for(let i=0;i<original.childNodes.length;i++)remapTree(original.childNodes[i],clone.childNodes[i],mapping);}
function setMesh(document:Document,object:Element,part:ProjectPart,world:number[]){
  const namespace=document.documentElement!.namespaceURI;
  for(const mesh of children(object,'mesh'))object.removeChild(mesh);
  const mesh=document.createElementNS(namespace,'mesh'),vertices=document.createElementNS(namespace,'vertices'),triangles=document.createElementNS(namespace,'triangles');
  const inverse=new Matrix4().fromArray(world).invert(),position=new Vector3();
  const unit=({micron:.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000} as Record<string,number>)[attr(document.documentElement!,'unit')||'millimeter'];
  for(let i=0;i<part.positions.length;i+=3){position.fromArray(part.positions,i).applyMatrix4(inverse);const vertex=document.createElementNS(namespace,'vertex');for(const [axis,value] of [['x',position.x],['y',position.y],['z',position.z]] as const)vertex.setAttribute(axis,String(value/unit));vertices.appendChild(vertex);}
  for(let i=0;i<part.indices.length;i+=3){const triangle=document.createElementNS(namespace,'triangle');let face=[part.indices[i],part.indices[i+1],part.indices[i+2]];if(new Matrix4().fromArray(world).determinant()<0)face=[face[0],face[2],face[1]];for(let j=0;j<3;j++)triangle.setAttribute(`v${j+1}`,String(face[j]));triangles.appendChild(triangle);}
  mesh.appendChild(vertices);mesh.appendChild(triangles);object.appendChild(mesh);
}

export async function exportCustomized3mf(source:ImportedProject,regions:EditableRegion[],edits:ProjectEdit[]):Promise<Uint8Array>{
  // A no-op returns the exact original bytes, including unknown extensions and slice metadata.
  if(!edits.length&&source.zip)return new Uint8Array(source.original);
  const result=await customizeProject(source,regions,edits);
  if(source.zip&&result.parts.length===source.project.parts.length&&result.parts.every((p,i)=>p===source.project.parts[i]))return new Uint8Array(source.original);
  await printableParts(result.parts); // Critical geometry errors stop the export.
  if(!source.zip)return exportPartsTo3mf(result.parts.filter(p=>p.subtype==='normal_part'),'AM3DBR personalizado');
  const zip=await openProjectPackage(source.original),documents=new Map<string,Document>(),mapping=new Map<Node,Node>(),modified=new Set<string>();
  for(const [path,document] of source.documents){const clone=document.cloneNode(true) as Document;remapTree(document,clone,mapping);documents.set(path,clone);}
  const config=documents.get('Metadata/model_settings.config');
  const configPart=(original:ProjectPart)=>{
    const link=source.sources.get(original.id)!;
    const parent=descendants(config!,'object').find(object=>attr(object,'id')===attr(link.parent,'id'));
    return parent&&children(parent,'part').find(part=>attr(part,'id')===original.objectId);
  };
  function assertExclusive(part:ProjectPart){
    const link=source.sources.get(part.id)!;
    if(source.project.parts.some(other=>other.id!==part.id&&((other.sourcePath===part.sourcePath&&other.objectId===part.objectId)||(other.buildIndex!==part.buildIndex&&source.sources.get(other.id)?.parent===link.parent))))throw new Error('Este objeto é compartilhado por múltiplas instâncias. Prepare um componente independente antes de editar.');
  }
  function applyColor(part:ProjectPart,object:Element,path:string,setting?:Element){
    if(source.project.kind==='bambu'){
      const channel=source.project.settings.colors?.findIndex(c=>c.toLowerCase()===part.color.toLowerCase())??-1;
      if(channel<0)throw new Error('A cor não existe nos canais de filamento do projeto. Escolha uma cor original ou exporte STL.');
      if(setting){let item=children(setting,'metadata').find(m=>attr(m,'key')==='extruder');if(!item){item=setting.ownerDocument!.createElement('metadata');item.setAttribute('key','extruder');setting.appendChild(item);}item.setAttribute('value',String(channel+1));}
    }else{
      const document=documents.get(path)!,resources=children(document.documentElement!,'resources')[0];
      const id=String(Math.max(0,...children(resources,'object').map(n=>Number(attr(n,'id'))),...children(resources,'basematerials').map(n=>Number(attr(n,'id'))))+1);
      const materials=document.createElementNS(document.documentElement!.namespaceURI,'basematerials');materials.setAttribute('id',id);
      const base=document.createElementNS(document.documentElement!.namespaceURI,'base');base.setAttribute('name','Personalização');base.setAttribute('displaycolor',part.color.toUpperCase()+'FF');materials.appendChild(base);resources.appendChild(materials);object.setAttribute('pid',id);object.setAttribute('pindex','0');
    }
  }
  // Replace geometry only for explicitly editable resources. Protected resources
  // and their transforms remain untouched, including negative/modifier volumes.
  for(const original of source.project.parts){
    const current=result.parts.find(p=>p.id===original.id),link=source.sources.get(original.id)!;
    if(current===original)continue;assertExclusive(original);
    if(!current){
      const component=mapping.get(link.component)!;component.parentNode!.removeChild(component);
      for(const [path,document] of source.documents)if(document===link.component.ownerDocument)modified.add(path);
      if(config){const setting=configPart(original);setting?.parentNode?.removeChild(setting);modified.add('Metadata/model_settings.config');}
    }else{
      const object=mapping.get(link.object) as Element;
      if(current.positions!==original.positions)setMesh(documents.get(link.path)!,object,current,link.world);
      const setting=config?configPart(original):undefined;
      if(current.color!==original.color)applyColor(current,object,link.path,setting);
      modified.add(link.path);
      if(setting)for(const stat of children(setting,'mesh_stat'))stat.setAttribute('face_count',String(current.indices.length/3));
      if(config)modified.add('Metadata/model_settings.config');
    }
  }
  for(const part of result.parts.filter(p=>p.id.startsWith('generated:'))){
    const region=regions.find(region=>part.id.startsWith(`generated:${region.id}:`))!;
    const anchor=source.project.parts.find(p=>p.id===(region.replacePartIds[0]||region.targetPartId))!;assertExclusive(anchor);
    const link=source.sources.get(anchor.id)!,document=documents.get(link.path)!,resources=children(document.documentElement!,'resources')[0];
    const id=String(Math.max(0,...Array.from(resources.childNodes).filter((node):node is Element=>node.nodeType===1).map(node=>Number(attr(node,'id'))||0))+1);
    const object=link.object.cloneNode(false) as Element;object.setAttribute('id',id);object.setAttribute('name',part.name);for(const key of Array.from(object.attributes).filter(a=>a.localName==='UUID').map(a=>a.name))object.setAttribute(key,crypto.randomUUID());setMesh(document,object,part,link.world);resources.appendChild(object);
    const component=link.component.cloneNode(false) as Element;component.setAttribute('objectid',id);for(const key of Array.from(component.attributes).filter(a=>a.localName==='UUID').map(a=>a.name))component.setAttribute(key,crypto.randomUUID());
    const parent=mapping.get(link.component.parentNode!)!;parent.appendChild(component);
    modified.add(link.path);for(const [path,original] of source.documents)if(original===link.component.ownerDocument)modified.add(path);
    let setting:Element|undefined;
    if(config){
      const originalConfig=source.documents.get('Metadata/model_settings.config')!;
      const originalParent=descendants(originalConfig,'object').find(o=>attr(o,'id')===attr(link.parent,'id'));
      const originalPart=originalParent&&children(originalParent,'part').find(p=>attr(p,'id')===anchor.objectId);
      const parentConfig=originalParent&&mapping.get(originalParent) as Element|undefined;
      if(!originalPart||!parentConfig)throw new Error('Metadados de componente Bambu não suportados para edição.');
      setting=originalPart.cloneNode(true) as Element;setting.setAttribute('id',id);parentConfig.appendChild(setting);
      for(const item of children(setting,'metadata')){if(attr(item,'key')==='name')item.setAttribute('value',part.name);if(attr(item,'key')==='source_file')item.setAttribute('value','AM3DBR-personalizado');}
      for(const stat of children(setting,'mesh_stat'))stat.setAttribute('face_count',String(part.indices.length/3));
      modified.add('Metadata/model_settings.config');
    }
    applyColor(part,object,link.path,setting);
  }
  if(config)for(const object of descendants(config,'object'))for(const item of children(object,'metadata'))if(item.hasAttribute('face_count'))item.removeAttribute('face_count');
  // Cached slicing, toolpaths, bounds and previews are stale after any geometry edit.
  const removed=new Set<string>();
  // A prepared-template fingerprint describes the source, not the customized copy.
  zip.remove('Metadata/am3d_designer.json');
  for(const path of Object.keys(zip.files))if(/\.(?:gcode|bgcode)(?:\..*)?$|^Metadata\/(?:slice_info\.config|plate_.*\.(?:png|json)|plate_no_light_.*\.png|top_.*\.png|pick_.*\.png)$|^Auxiliaries\/\.thumbnails\//i.test(path)){removed.add(path);zip.remove(path);}
  if(config)for(const node of descendants(config,'metadata'))if(removed.has(attr(node,'value')))node.parentNode?.removeChild(node);
  for(const [path,document] of documents)if(modified.has(path))zip.file(path,xmlBytes(document));
  // Thumbnail relationships cannot continue referring to invalidated entries.
  for(const path of Object.keys(zip.files).filter(path=>path.endsWith('.rels'))){
    const content=new TextDecoder().decode(await readPackageEntry(zip,path));
    if(/thumbnail/i.test(content)){
      const {parseProjectXml,xmlBytes}=await import('./package');const doc=parseProjectXml(content);let changed=false;
      for(const relation of descendants(doc,'Relationship'))if(/thumbnail/i.test(attr(relation,'Type'))){relation.parentNode?.removeChild(relation);changed=true;}
      if(changed)zip.file(path,xmlBytes(doc));
    }
  }
  zip.file('Metadata/am3d_customization.json',JSON.stringify({format:1,source:source.project.sourceSha256,resliceRequired:true,regions:edits.map(edit=>edit.regionId)}));
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE',compressionOptions:{level:6}});
}
