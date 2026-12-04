'use client';
import type { PrintProject, EditableRegion, ProjectEdit, ProjectPart } from './types';
import type {PreparedDesigner} from './designer-package';

export class ProjectWorkerClient {
  private worker:Worker;
  private id=0;
  private closed=false;
  private editing=false;
  private queued?: {regions:EditableRegion[];edits:ProjectEdit[];resolve:(value:{parts:ProjectPart[];warnings:string[]})=>void;reject:(error:Error)=>void};
  private pending=new Map<number,{resolve:(result:unknown)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
  constructor(){
    this.worker=new Worker(new URL('./project.worker.ts',import.meta.url));
    this.worker.onmessage=event=>{const record=this.pending.get(event.data.id);if(!record)return;clearTimeout(record.timer);this.pending.delete(event.data.id);if(event.data.ok)record.resolve(event.data.result);else record.reject(new Error(event.data.error));};
    this.worker.onerror=()=>this.dispose('Não foi possível inicializar o editor. Abra no navegador externo ou baixe o arquivo original.');
  }
  private request<T>(data:Record<string,unknown>,transfer:Transferable[]=[]):Promise<T>{
    if(this.closed)return Promise.reject(new Error('Processamento encerrado. Reabra o editor para continuar.'));
    const id=++this.id;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>this.dispose('O projeto excedeu o tempo disponível. Tente em outro dispositivo ou baixe o original.'),60000);this.pending.set(id,{resolve:result=>resolve(result as T),reject,timer});this.worker.postMessage({id,...data},transfer);});
  }
  load(bytes:Uint8Array,format:'stl'|'3mf'){return this.request<{project:PrintProject;thumbnail?:Uint8Array;prepared?:PreparedDesigner}>({action:'load',bytes,format},[bytes.buffer as ArrayBuffer]);}
  edit(regions:EditableRegion[],edits:ProjectEdit[]){
    return new Promise<{parts:ProjectPart[];warnings:string[]}>((resolve,reject)=>{
      if(this.closed){reject(new Error('Processamento encerrado.'));return;}
      const next={regions,edits,resolve,reject};
      if(this.editing){this.queued?.reject(new Error('Geração substituída por um texto mais recente.'));this.queued=next;}
      else void this.executeEdit(next);
    });
  }
  private async executeEdit(job:NonNullable<ProjectWorkerClient['queued']>){
    this.editing=true;
    try{job.resolve(await this.request<{parts:ProjectPart[];warnings:string[]}>({action:'edit',regions:job.regions,edits:job.edits}));}
    catch(error){job.reject(error instanceof Error?error:new Error('Não foi possível gerar a geometria.'));}
    finally{this.editing=false;const next=this.queued;this.queued=undefined;if(next&&!this.closed)void this.executeEdit(next);}
  }
  export(format:'original'|'stl'|'3mf'|'zip',regions:EditableRegion[],edits:ProjectEdit[],plateId?:string){return this.request<{bytes:Uint8Array}>({action:'export',exportFormat:format,regions,edits,plateId});}
  dispose(message='Processamento cancelado.'){this.closed=true;this.worker.terminate();this.queued?.reject(new Error(message));this.queued=undefined;for(const record of this.pending.values()){clearTimeout(record.timer);record.reject(new Error(message));}this.pending.clear();}
}
export async function fetchProjectBytes(url:string,signal:AbortSignal){
  const response=await fetch(url,{signal});if(!response.ok||!response.body)throw new Error('Não foi possível carregar o arquivo.');
  if(Number(response.headers.get('content-length')||0)>50*1024*1024)throw new Error('Arquivo acima do limite do editor.');
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  for(;;){const{done,value}=await reader.read();if(done)break;size+=value.length;if(size>50*1024*1024){await reader.cancel();throw new Error('Arquivo acima de 50 MB. Baixe o original para abri-lo no fatiador.');}chunks.push(value);}
  const result=new Uint8Array(size);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}return result;
}
