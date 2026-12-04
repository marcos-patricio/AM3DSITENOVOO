import type {Bounds3,PrintProject} from './types';
export interface PrintMetadata {
 kind:PrintProject['kind'];sourceSha256:string;printer?:PrintProject['printer'];settings:PrintProject['settings'];bounds:Bounds3;
 plates:PrintProject['plates'];components:Array<{name:string;subtype:string;plateId:string;bounds:Bounds3}>;warnings:string[];thumbnails:string[];
}
export function projectPrintMetadata(project:PrintProject):PrintMetadata{return {
 kind:project.kind,sourceSha256:project.sourceSha256,printer:project.printer,settings:project.settings,bounds:project.bounds,plates:project.plates,
 components:project.parts.map(part=>({name:part.name,subtype:part.subtype,plateId:part.plateId,bounds:part.bounds})),warnings:project.warnings,
 thumbnails:project.entries.filter(name=>/^(?:Metadata\/(?:plate_\d+|thumbnail)\.png|Auxiliaries\/\.thumbnails\/[^/]+\.png)$/i.test(name)).slice(0,32),
};}
export function parsePrintMetadata(raw:string):PrintMetadata {
 if(raw.length>65536)throw new Error('Metadados acima de 64 KB.');
 const value=JSON.parse(raw);
 if(!value||typeof value!=='object'||!['bambu','3mf','stl'].includes(value.kind)||!/^[a-f0-9]{64}$/.test(value.sourceSha256||'')||!value.settings||!value.bounds||!Array.isArray(value.plates)||!Array.isArray(value.components)||value.components.length>256||Object.keys(value).some(key=>!['kind','sourceSha256','printer','settings','bounds','plates','components','warnings','thumbnails'].includes(key)))throw new Error('Metadados de impressão inválidos.');
 let nodes=0;
 const check=(item:unknown,depth=0)=>{if(++nodes>8192||depth>8)throw new Error('Metadados complexos demais.');if(typeof item==='string'&&item.length>2048)throw new Error('Texto de metadados excessivo.');if(typeof item==='number'&&!Number.isFinite(item))throw new Error('Medida inválida.');if(Array.isArray(item)){if(item.length>2048)throw new Error('Metadados excessivos.');item.forEach(v=>check(v,depth+1));}else if(item&&typeof item==='object')for(const[key,v]of Object.entries(item)){if(['positions','indices','normals','__proto__','constructor','prototype'].includes(key))throw new Error('Não duplique malhas nos metadados.');check(v,depth+1);}};
 const strings=(item:unknown,limit:number)=>Array.isArray(item)&&item.length<=limit&&item.every(v=>typeof v==='string');
 const vector=(item:unknown,length:number)=>Array.isArray(item)&&item.length===length&&item.every(Number.isFinite);
 const bounds=(item:unknown)=>!!item&&typeof item==='object'&&vector((item as Bounds3).min,3)&&vector((item as Bounds3).max,3);
 const settings=value.settings;
 if(Array.isArray(settings)||!bounds(value.bounds)||!strings(value.warnings,64)||!strings(value.thumbnails,32)||value.plates.length>256||value.plates.some((plate:PrintProject['plates'][number])=>!plate||typeof plate.id!=='string'||typeof plate.name!=='string'||!Array.isArray(plate.buildIndices)||!plate.buildIndices.every(Number.isInteger))||value.components.some((part:PrintMetadata['components'][number])=>!part||typeof part.name!=='string'||typeof part.plateId!=='string'||!['normal_part','negative_part','modifier','support'].includes(part.subtype)||!bounds(part.bounds)))throw new Error('Estrutura de impressão inválida.');
 for(const key of ['nozzleMm','layerMm','walls'])if(settings[key]!==undefined&&(!Number.isFinite(settings[key])||settings[key]<=0))throw new Error('Medida de impressão inválida.');
 if((settings.colors!==undefined&&(!strings(settings.colors,64)||settings.colors.some((c:string)=>!/^#[a-f0-9]{6}$/i.test(c))))||(settings.material!==undefined&&!strings(settings.material,64))||(settings.infill!==undefined&&typeof settings.infill!=='string')||(settings.supports!==undefined&&typeof settings.supports!=='boolean')||!Array.isArray(settings.pauses)||settings.pauses.length>512||settings.pauses.some((pause:PrintProject['settings']['pauses'][number])=>!pause||!Number.isFinite(pause.z)||typeof pause.plate!=='string'||typeof pause.command!=='string'))throw new Error('Configurações de impressão inválidas.');
 if(value.printer&&(typeof value.printer.name!=='string'||!Array.isArray(value.printer.bed)||value.printer.bed.length<3||value.printer.bed.length>128||value.printer.bed.some((point:unknown)=>!vector(point,2))))throw new Error('Mesa de impressão inválida.');
 check(value);return value as PrintMetadata;
}
