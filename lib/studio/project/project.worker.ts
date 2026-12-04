import { importPrintProject, type ImportedProject } from './importer';
import { customizeProject } from './customize';
import { exportCustomized3mf, exportCustomizedStl, printableParts } from './exporter';
import { exportPartsToBinaryStl } from '../cad/exporters';
import JSZip from 'jszip';
import type { EditableRegion, ProjectEdit, ProjectPart } from './types';
import {readPackageEntry} from './package';
import {readPreparedDesigner} from './designer-package';

let source:ImportedProject|null=null;
interface Request {id:number;action:'load'|'edit'|'export';bytes?:Uint8Array;format?:'stl'|'3mf';regions?:EditableRegion[];edits?:ProjectEdit[];exportFormat?:'original'|'stl'|'3mf'|'zip';plateId?:string}
self.onmessage=async(event:MessageEvent<Request>)=>{
  // Dedicated Workers normally report an empty origin. Reject window contexts
  // and any explicit foreign origin without breaking the dedicated channel.
  if(typeof document!=='undefined'||(event.origin!==''&&event.origin!==self.location.origin))return;
  const request=event.data;
  try{
    let result:unknown;
    if(request.action==='load'){
      if(!request.bytes||!request.format)throw new Error('Arquivo não informado.');
      source=await importPrintProject(request.bytes,request.format);
      const project={...source.project};
      if(project.parts.some(part=>part.subtype==='negative_part'))project.parts=[...await printableParts(project.parts),...project.parts.filter(part=>part.subtype!=='normal_part')];
      let thumbnail:Uint8Array|undefined;
      const image=project.entries.find(path=>/^Metadata\/plate_1\.png$/i.test(path))||project.entries.find(path=>/thumbnail.*\.png$/i.test(path));
      if(image&&source.zip){try{const bytes=await readPackageEntry(source.zip,image,2*1024*1024);if([137,80,78,71,13,10,26,10].every((value,index)=>bytes[index]===value))thumbnail=bytes;}catch{/* A missing or oversized thumbnail does not invalidate the geometry. */}}
      result={project,thumbnail,prepared:await readPreparedDesigner(source)};
    }else{
      if(!source)throw new Error('Importe o arquivo antes de editar.');
      const regions=request.regions||[],edits=request.edits||[];
      if(request.action==='edit'){
        const edited=await customizeProject(source,regions,edits);
        if(edited.parts.some(part=>part.subtype==='negative_part'))edited.parts=[...await printableParts(edited.parts),...edited.parts.filter(part=>part.subtype!=='normal_part')];
        result=edited;
      }
      else{
        const format=request.exportFormat||'3mf';let bytes:Uint8Array;
        if(format==='original')bytes=new Uint8Array(source.original);
        else if(format==='3mf')bytes=await exportCustomized3mf(source,regions,edits);
        else if(format==='stl')bytes=await exportCustomizedStl(source,regions,edits,request.plateId);
        else{
          const edited=await customizeProject(source,regions,edits),parts=await printableParts(edited.parts.filter(part=>!request.plateId||part.plateId===request.plateId));
          const zip=new JSZip();for(const [index,part] of parts.entries())zip.file(`${index+1}-${part.name.replace(/[^\p{L}\p{N}_-]/gu,'-').slice(0,70)}.stl`,exportPartsToBinaryStl([part]));
          zip.file('LEIA-ME.txt','Componentes STL em milímetros. STL não preserva canais de filamento ou perfis. Importe os componentes como um conjunto e fatie novamente.');
          bytes=await zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
        }
        (self as unknown as Worker).postMessage({id:request.id,ok:true,result:{bytes}},[bytes.buffer as ArrayBuffer]);return;
      }
    }
    // Originals remain owned by this worker for exact export and protected-mesh comparisons.
    const cloneParts=(parts:ProjectPart[])=>parts.map(part=>({...part,positions:part.positions.slice(),normals:part.normals.slice(),indices:part.indices.slice()}));
    if(result&&typeof result==='object'){
      if('project' in result){const value=result as {project:ImportedProject['project']};value.project={...value.project,parts:cloneParts(value.project.parts)};}
      if('parts' in result){const value=result as {parts:ProjectPart[]};value.parts=cloneParts(value.parts);}
    }
    (self as unknown as Worker).postMessage({id:request.id,ok:true,result});
  }catch(error){(self as unknown as Worker).postMessage({id:request.id,ok:false,error:error instanceof Error?error.message:'Falha ao processar o projeto.'});}
};
