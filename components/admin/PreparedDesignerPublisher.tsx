'use client';
import {useEffect,useRef,useState} from 'react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {ProjectWorkerClient,fetchProjectBytes} from '@/lib/studio/project/client';
import {regionDefaultEdit} from '@/lib/studio/project/parameters';
import type {PreparedDesigner} from '@/lib/studio/project/designer-package';
import type {PrintProject,ProjectEdit} from '@/lib/studio/project/types';
import type {DigitalModelFile} from '@/lib/types';
import LazyModel3DViewer from '@/components/studio/LazyModel3DViewer';

/** A declarative package supplies the technical contract; the admin only reviews and activates it. */
export default function PreparedDesignerPublisher({modelId,title,files,onPublished,onBusyChange}:{modelId:string;title:string;files:DigitalModelFile[];onPublished:()=>void;onBusyChange:(busy:boolean)=>void}){
 const [fileId,setFileId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ready,setReady]=useState<{project:PrintProject;descriptor:PreparedDesigner;fingerprint:string;fileId:string}|null>(null);
 const client=useRef<ProjectWorkerClient|null>(null),abort=useRef<AbortController|null>(null);
 const candidates=files.filter(f=>f.format==='3mf');
 useEffect(()=>()=>{abort.current?.abort();client.current?.dispose();},[]);
 const working=(value:boolean)=>{setBusy(value);onBusyChange(value);};
 async function analyze(){
  const selected=fileId||candidates[0]?.id;if(!selected)return;
  working(true);setReady(null);setError('');abort.current?.abort();client.current?.dispose();const controller=new AbortController();abort.current=controller;const worker=new ProjectWorkerClient();client.current=worker;
  try{
   const response=await fetch(`/api/admin/studio/source?fileId=${encodeURIComponent(selected)}`,{signal:controller.signal}),data=await response.json();if(!response.ok)throw Error(data.error);
   const result=await worker.load(await fetchProjectBytes(data.signedUrl,controller.signal),'3mf');
   if(!result.prepared)throw Error('Este 3MF não contém um pacote AM3D Designer preparado. Solicite o pacote ao modelador ou use o assistente avançado.');
   const regions=result.prepared.regions,edits=regions.map(regionDefaultEdit);
   await worker.edit(regions,edits);await worker.export('3mf',regions,edits);
   const probe:ProjectEdit[]=regions.map(r=>({...regionDefaultEdit(r),design:{version:1,elements:[{id:'probe',kind:'text',label:'Teste de impressão',visible:true,x:0,y:0,widthMm:Math.min(30,r.maxWidthMm),heightMm:Math.min(6,r.maxHeightMm),rotationDeg:0,color:r.colors[0],font:r.fonts[0],text:'AM3DBR'}]}}));
   await worker.edit(regions,probe);await worker.export('3mf',regions,probe);
   setReady({project:result.project,descriptor:result.prepared,fingerprint:data.file.fingerprint,fileId:selected});
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível analisar o pacote.');}finally{working(false);worker.dispose();client.current=null;}
 }
 async function publish(){
  if(!ready)return;working(true);setError('');
  try{
   const list=await fetch('/api/admin/studio/templates'),data=await list.json();if(!list.ok)throw Error(data.error);
   const existing=(data.templates||[]).filter((t:{model_id:string})=>t.model_id===modelId).sort((a:{active:boolean},b:{active:boolean})=>Number(b.active)-Number(a.active))[0];
   const {parts,...metadata}=ready.project;
   const manifest={...metadata,exportFormats:ready.descriptor.exportFormats,sourceFingerprint:ready.fingerprint,parts:parts.map(({positions:_p,indices:_i,normals:_n,...part})=>part)};
   const response=await fetch('/api/admin/studio/templates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({templateId:existing?.id||null,modelId,fileId:ready.fileId,title:title||ready.descriptor.title,manifest,sourceSha256:ready.project.sourceSha256,regions:ready.descriptor.regions,publish:true,previewValidated:true})}),result=await response.json();if(!response.ok)throw Error(result.error);
   onPublished();setReady(null);toast.success('Template ativado. Salve o modelo para publicar a personalização.');
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível ativar o pacote.');}finally{working(false);}
 }
 if(!candidates.length)return null;
 return <section className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50 p-4"><h3 className="font-semibold">Personalização com pacote preparado</h3><p className="text-sm text-gray-600">O pacote identifica automaticamente regiões, cores e componentes protegidos. Analise, confira a prévia e ative; não é necessário configurar medidas.</p>
  {candidates.length>1&&<label className="block text-sm">Arquivo 3MF<select className="mt-1 w-full rounded-lg border bg-white p-3" disabled={busy} value={fileId||candidates[0].id} onChange={e=>{setFileId(e.target.value);setReady(null);}}>{candidates.map(f=><option key={f.id} value={f.id}>{f.file_name}</option>)}</select></label>}
  <Button type="button" variant="secondary" loading={busy} disabled={busy} onClick={analyze}>Analisar pacote preparado</Button>
  {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
  {ready&&<><LazyModel3DViewer project={ready.project} showColorPicker={false} heightClassName="h-[300px]"/><p className="text-xs text-gray-600">Geometria de teste e exportação verificadas. {ready.descriptor.regions.length} região(ões) · {ready.project.plates.length} placa(s). Revisões anteriores e projetos salvos são preservados.</p><Button type="button" loading={busy} disabled={busy} onClick={publish}>Ativar personalização deste modelo</Button></>}
 </section>;
}
