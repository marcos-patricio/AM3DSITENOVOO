'use client';
import {useEffect,useRef,useState} from 'react';
import {toast} from 'sonner';
import dynamic from 'next/dynamic';
import {Button} from '@/components/ui/button';
import {ProjectWorkerClient,fetchProjectBytes} from '@/lib/studio/project/client';
import {regionFromSurface,setReplacedComponents} from '@/lib/studio/project/region-assistant';
import {validateRegion} from '@/lib/studio/project/customize';
import {polaroidTextRegion,polaroidDesignerRegion} from '@/lib/studio/project/polaroid';
import {regionDefaultEdit} from '@/lib/studio/project/parameters';
import type {EditableRegion,PrintProject,ProjectEdit,Vec3} from '@/lib/studio/project/types';
import type {DigitalModel,DigitalModelFile} from '@/lib/types';
import {STUDIO_FONT_OPTIONS} from '@/lib/studio/constants';
const Viewer=dynamic(()=>import('@/components/studio/Model3DViewer'),{ssr:false});
type Template={id:string;title:string;model_id:string;active:boolean;current_version_id:string|null;draft_version_id:string|null};
const input='w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm';
export default function StudioTemplateWizard(){
 const [models,setModels]=useState<DigitalModel[]>([]),[files,setFiles]=useState<DigitalModelFile[]>([]),[templates,setTemplates]=useState<Template[]>([]);
 const [modelId,setModelId]=useState(''),[fileId,setFileId]=useState(''),[templateId,setTemplateId]=useState(''),[title,setTitle]=useState('');
 const [project,setProject]=useState<PrintProject|null>(null),[preview,setPreview]=useState<PrintProject|null>(null),[regions,setRegions]=useState<EditableRegion[]>([]),[regionId,setRegionId]=useState('');
 const [fingerprint,setFingerprint]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[validated,setValidated]=useState(false),[selectedPart,setSelectedPart]=useState('');
 const [exportFormats,setExportFormats]=useState<Array<'stl'|'3mf'|'zip'>>(['stl','3mf','zip']);
 const worker=useRef<ProjectWorkerClient|null>(null),abort=useRef<AbortController|null>(null),[testText,setTestText]=useState('AM3D');
 const region=regions.find(r=>r.id===regionId);
 async function overview(){const responses=await Promise.all([fetch('/api/admin/studio/overview'),fetch('/api/admin/studio/templates')]);const [data,items]=await Promise.all(responses.map(r=>r.json()));if(!responses[0].ok||!responses[1].ok)throw new Error(data.error||items.error);setModels(data.models||[]);setFiles(data.files||[]);setTemplates(items.templates||[]);}
 useEffect(()=>{overview().catch(e=>setError(e.message));return()=>{abort.current?.abort();worker.current?.dispose();};},[]);
 function updateRegions(next:EditableRegion[]){
  if(project){const editable=new Set(next.flatMap(r=>[...r.replacePartIds,...(r.editableTarget?[r.targetPartId]:[])]));const protectedIds=project.parts.filter(p=>!editable.has(p.id)).map(p=>p.id);next=next.map(r=>({...r,protectedPartIds:protectedIds}));}
  setRegions(next);setValidated(false);setPreview(null);
 }
 function changeRegion(change:Partial<EditableRegion>){updateRegions(regions.map(r=>r.id===regionId?{...r,...change}:r));}
 async function load(file:string,existing?:Template){
  setBusy(true);setError('');setValidated(false);setProject(null);setPreview(null);abort.current?.abort();worker.current?.dispose();const controller=new AbortController();abort.current=controller;
  try{
   let version:{regions:EditableRegion[];sourceSha256:string;manifest:PrintProject}|undefined;
   if(existing){const versionId=existing.draft_version_id||existing.current_version_id;const response=await fetch(`/api/studio/templates/${versionId}`);const data=await response.json();if(!response.ok)throw new Error(data.error);version=data.template;file=data.template.fileId;setFileId(file);}
   const response=await fetch(`/api/admin/studio/source?fileId=${encodeURIComponent(file)}`),data=await response.json();if(!response.ok)throw new Error(data.error);
   const client=new ProjectWorkerClient();worker.current=client;const result=await client.load(await fetchProjectBytes(data.signedUrl,controller.signal),data.file.format);
   if(version&&version.sourceSha256!==result.project.sourceSha256)throw new Error('A origem desta revisão mudou. Crie uma revisão a partir do novo arquivo.');
   const importedRegions=version?.regions||result.prepared?.regions||[];
   setFingerprint(data.file.fingerprint);setProject(result.project);setExportFormats(version?.manifest.exportFormats||result.prepared?.exportFormats||exportFormats);setModelId(data.file.modelId);setRegions(importedRegions);setRegionId(importedRegions[0]?.id||'');setTemplateId(existing?.id||templateId);setTitle(existing?.title||result.prepared?.title||title||models.find(m=>m.id===data.file.modelId)?.title||'');
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível importar.');}finally{setBusy(false);}
 }
 function surfacePick(surface:{partId:string;point:Vec3;normal:Vec3}){
  if(!project||busy)return;
  try{const item=regionFromSurface(project,surface);updateRegions([...regions,item]);setRegionId(item.id);toast.success('Plano medido. Ajuste os limites antes de publicar.');}catch(e){toast.error((e as Error).message);}
 }
 async function test(){
  if(!project||!worker.current||!regions.length)return;setBusy(true);setError('');setValidated(false);
  try{
   const edits:ProjectEdit[]=regions.map(r=>{validateRegion(r,project);if(r.designer)return regionDefaultEdit(r);return {regionId:r.id,mode:r.modes.find(mode=>mode!=='color')||r.modes[0],svgContent:r.allowText===false?'<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h4v4H0z"/></svg>':undefined,font:r.fonts[0],color:r.colors.find(c=>c.toLowerCase()==='#000000')||r.colors[0],widthMm:Math.min(r.maxWidthMm,12),heightMm:Math.min(r.maxHeightMm,4),offsetX:0,offsetY:0,rotationDeg:0,reliefMm:r.minReliefMm,letterSpacingMm:0,...r.defaults,text:r.defaults?.text||testText};});
   const result=await worker.current.edit(regions,edits);await worker.current.export('3mf',regions,edits);
   if(regions.some(r=>r.textOnly)){const probe=edits.map(e=>({...e,text:'Família Silva'}));await worker.current.edit(regions,probe);await worker.current.export('3mf',regions,probe);}
   if(regions.some(r=>r.designer)){const probe=edits.map(e=>{const r=regions.find(r=>r.id===e.regionId)!;return r.designer?{...e,design:{version:1 as const,elements:[{id:'probe',kind:'text' as const,label:'Texto de teste',visible:true,x:0,y:0,widthMm:Math.min(50,r.maxWidthMm),heightMm:Math.min(7,r.maxHeightMm),rotationDeg:0,color:r.colors.find(c=>c.toLowerCase()==='#d92332')||r.colors[0],font:r.fonts[0],text:'Família Silva'}]}}:e;});await worker.current.edit(regions,probe);await worker.current.export('3mf',regions,probe);}
   setPreview({...project,parts:result.parts});setValidated(true);toast.success('Prévia e exportação 3MF validadas geometricamente. Confira também no fatiador.');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function save(publish:boolean){
  if(!project)return;setBusy(true);setError('');
  try{const manifest={...project,exportFormats,sourceFingerprint:fingerprint,parts:project.parts.map(({positions: _p,indices: _i,normals: _n,...part})=>part)};
   const response=await fetch('/api/admin/studio/templates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({templateId:templateId||null,modelId,fileId,title,manifest,sourceSha256:project.sourceSha256,regions,publish,previewValidated:validated})});const data=await response.json();if(!response.ok)throw new Error(data.error);setTemplateId(data.template.id||data.template.template_id||templateId);await overview();toast.success(publish?'Revisão publicada.':'Rascunho salvo.');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <div className="space-y-5">
  <div><h1 className="text-2xl font-bold">Templates de personalização</h1><p className="mt-2 text-sm text-gray-600">Prepare uma superfície segura a partir do arquivo real. As revisões publicadas são imutáveis; projetos salvos continuam vinculados à revisão original.</p></div>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  <div className="flex flex-wrap gap-2">{templates.map(item=><div key={item.id} className="flex items-center gap-1 rounded-xl border p-2"><Button variant="ghost" disabled={busy} onClick={()=>load('',item)}>{item.title} · {item.active?'Publicado':'Rascunho'}</Button>{item.active&&<Button variant="tertiary" onClick={async()=>{const response=await fetch('/api/admin/studio/templates',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id,active:false})});if(response.ok)await overview();else toast.error('Não foi possível despublicar.');}}>Despublicar</Button>}</div>)}</div>
  <Button variant="secondary" disabled={busy} onClick={()=>{worker.current?.dispose();setTemplateId('');setTitle('');setProject(null);setRegions([]);setPreview(null);setValidated(false);setExportFormats(['stl','3mf','zip']);}}>Criar outro template</Button>
  {project?.parts.some(p=>p.name==='Feliz_Natal_vermelho')&&<Button disabled={busy} onClick={()=>{try{const region=polaroidTextRegion(project);updateRegions([region]);setRegionId(region.id);setTestText('Feliz Natal');}catch(e){setError((e as Error).message);}}}>Preparar Porta Polaroid — somente texto</Button>}
  {project?.parts.some(p=>p.name==='Feliz_Natal_vermelho')&&<Button variant="secondary" disabled={busy} onClick={()=>{try{const region=polaroidDesignerRegion(project);updateRegions([region]);setRegionId(region.id);}catch(e){setError((e as Error).message);}}}>Preparar Polaroid universal — AM3D Designer</Button>}
  {regions.some(r=>r.designer)&&<p className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm">Pacote Designer reconhecido: região, decoração, filamentos e proteção funcional configurados. Teste a prévia e publique; não é necessário preencher parâmetros técnicos.</p>}
  <section className="grid gap-3 rounded-2xl border bg-white p-5 md:grid-cols-3">
   <label className="space-y-1 text-sm">Modelo<select className={input} value={modelId} disabled={busy} onChange={e=>{setModelId(e.target.value);setFileId('');setTemplateId('');setTitle('');setProject(null);setRegions([]);setPreview(null);setValidated(false);}}><option value="">Selecione</option>{models.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label>
   <label className="space-y-1 text-sm">Origem cadastrada<select className={input} value={fileId} disabled={busy} onChange={e=>setFileId(e.target.value)}><option value="">STL ou 3MF</option>{files.filter(f=>f.model_id===modelId&&['stl','3mf'].includes(f.format)).map(f=><option key={f.id} value={f.id}>{f.file_name}</option>)}</select></label>
   <Button className="self-end" disabled={!fileId||busy} loading={busy} onClick={()=>load(fileId)}>Importar nova revisão</Button>
  </section>
  {project&&<><div className="rounded-xl border bg-white p-4 text-sm"><strong>{project.kind.toUpperCase()} · {project.parts.length} componentes · {project.plates.length} mesas</strong><p>{project.printer?.name||'Impressora não identificada'} · Bico: {project.settings.nozzleMm??'não informado'} mm · Camada: {project.settings.layerMm??'não informada'} mm · Paredes: {project.settings.walls??'não informadas'}</p>{project.warnings.map(w=><p key={w} className="mt-1 text-amber-800">{w}</p>)}</div>
   <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]"><div className="min-w-0"><p className="mb-2 text-sm text-gray-600">Clique numa face plana para criar uma região. Girar ou ocultar um componente não altera a malha.</p><Viewer project={preview||project} showColorPicker={false} selectedPartId={selectedPart} onSelectPart={setSelectedPart} onSurfaceSelect={preview?undefined:surfacePick}/>{preview&&<Button variant="secondary" onClick={()=>setPreview(null)}>Voltar à seleção de superfícies</Button>}</div>
   <aside className="space-y-4 rounded-2xl border bg-white p-4"><label className="block text-sm">Nome do template<input className={input} value={title} maxLength={160} onChange={e=>setTitle(e.target.value)}/></label>
    <fieldset className="flex flex-wrap gap-3 text-xs"><legend className="mb-2 font-semibold">Exportações disponíveis</legend>{(['stl','3mf','zip'] as const).map(format=><label key={format} className="flex items-center gap-1"><input type="checkbox" checked={exportFormats.includes(format)} onChange={e=>{setExportFormats(old=>e.target.checked?[...old,format]:old.filter(f=>f!==format));setValidated(false);}}/>{format.toUpperCase()}</label>)}</fieldset>
    <label className="block text-sm">Região<select className={input} value={regionId} onChange={e=>setRegionId(e.target.value)}><option value="">Selecione uma face na prévia</option>{regions.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    {region&&!region.designer&&<><label className="block text-sm">Nome da região<input className={input} value={region.name} onChange={e=>changeRegion({name:e.target.value})}/></label>
    <fieldset className="space-y-2 text-xs"><legend className="mb-2 font-semibold">Componentes substituíveis (todos os outros ficam protegidos)</legend>{project.parts.filter(p=>p.subtype==='normal_part'&&p.id!==region.targetPartId&&p.plateId===region.plateId).map(p=><label key={p.id} className="flex items-center gap-2"><input type="checkbox" checked={region.replacePartIds.includes(p.id)} onChange={e=>{const ids=e.target.checked?[...region.replacePartIds,p.id]:region.replacePartIds.filter(id=>id!==p.id);changeRegion(setReplacedComponents(region,ids,project));}}/>{p.name}</label>)}</fieldset>
    <div className="grid grid-cols-2 gap-3">{([['maxWidthMm','Largura máx. (mm)'],['maxHeightMm','Altura máx. (mm)'],['marginMm','Margem (mm)'],['minFeatureMm','Detalhe mínimo (mm)'],['minReliefMm','Relevo mínimo (mm)'],['maxReliefMm','Relevo máximo (mm)'],['minRotationDeg','Rotação mínima (°)'],['maxRotationDeg','Rotação máxima (°)']] as const).map(([key,label])=><label key={key} className="text-xs">{label}<input className={input} type="number" step="0.01" value={region[key]} onChange={e=>changeRegion({[key]:Number(e.target.value)})}/></label>)}</div>
    <fieldset className="space-y-2 text-xs"><legend className="mb-2 font-semibold">Permissões do visitante</legend>
     <div className="flex flex-wrap gap-3">{(['allowText','allowSvg'] as const).map(key=><label key={key} className="flex items-center gap-1"><input type="checkbox" checked={region[key]!==false} onChange={e=>changeRegion({[key]:e.target.checked})}/>{key==='allowText'?'Texto':'Logo SVG'}</label>)}</div>
     <label className="flex items-start gap-2"><input type="checkbox" checked={!region.protectedPartIds.includes(region.targetPartId)} onChange={e=>{if(e.target.checked&&!window.confirm('Liberar alterações na base desta região? Faça isso somente em uma superfície com profundidade segura medida e homologue no fatiador.'))return;changeRegion({editableTarget:e.target.checked,modes:e.target.checked?region.modes:region.modes.filter(mode=>mode!=='engraved'&&mode!=='color')});}}/>Permitir alteração da base dentro da região (avançado)</label>
     {(['raised','engraved','replace','color'] as const).map(mode=><label key={mode} className="flex items-center gap-2"><input type="checkbox" disabled={(['engraved','color'].includes(mode)&&region.protectedPartIds.includes(region.targetPartId))||(mode==='replace'&&!region.replacePartIds.length)} checked={region.modes.includes(mode)} onChange={e=>changeRegion({modes:e.target.checked?[...region.modes,mode]:region.modes.filter(value=>value!==mode)})}/>{{raised:'Adicionar relevo',engraved:'Gravar na superfície',replace:'Substituir componentes selecionados',color:'Cor do componente editável'}[mode]}</label>)}
    </fieldset>
    <fieldset className="space-y-2 text-xs"><legend className="mb-2 font-semibold">Fontes permitidas</legend>{STUDIO_FONT_OPTIONS.map(font=><label key={font.id} className="flex items-center gap-2"><input type="checkbox" checked={region.fonts.includes(font.id)} onChange={e=>changeRegion({fonts:e.target.checked?[...region.fonts,font.id]:region.fonts.filter(id=>id!==font.id)})}/>{font.label}</label>)}</fieldset>
    <label className="block text-xs">Texto padrão (opcional)<input className={input} maxLength={80} value={region.defaults?.text||''} onChange={e=>changeRegion({defaults:{...region.defaults,text:e.target.value}})}/></label>
    <div className="grid grid-cols-2 gap-3"><label className="text-xs">Largura inicial (mm)<input className={input} type="number" min="0.1" max={region.maxWidthMm} step="0.1" value={region.defaults?.widthMm??Math.min(region.maxWidthMm,24)} onChange={e=>changeRegion({defaults:{...region.defaults,widthMm:Number(e.target.value)}})}/></label><label className="text-xs">Altura inicial (mm)<input className={input} type="number" min="0.1" max={region.maxHeightMm} step="0.1" value={region.defaults?.heightMm??Math.min(region.maxHeightMm,8)} onChange={e=>changeRegion({defaults:{...region.defaults,heightMm:Number(e.target.value)}})}/></label></div>
    <fieldset className="flex flex-wrap gap-3 text-xs"><legend className="mb-2 font-semibold">Canais de cor permitidos</legend>{(project.settings.colors?.length?project.settings.colors:['#000000','#ffffff','#f97316']).map(color=><label key={color} className="flex items-center gap-1"><input type="checkbox" checked={region.colors.includes(color)} onChange={e=>changeRegion({colors:e.target.checked?[...region.colors,color]:region.colors.filter(c=>c!==color)})}/><span className="h-4 w-4 rounded-full border" style={{backgroundColor:color}}/>{color}</label>)}</fieldset>
    <p className="text-xs text-gray-600">Paleta real: {region.colors.join(', ')}. Cor do componente altera a peça inteira selecionada. Negativos e demais componentes permanecem protegidos. Defina a profundidade de gravação considerando a espessura funcional.</p><Button variant="destructive" onClick={()=>{updateRegions(regions.filter(r=>r.id!==region.id));setRegionId('');}}>Remover região</Button></>}
    <label className="block text-sm">Texto de homologação<input className={input} value={testText} maxLength={80} onChange={e=>{setTestText(e.target.value);setValidated(false);}}/></label>
    <Button variant="secondary" className="w-full" loading={busy} disabled={busy||!regions.length} onClick={test}>Testar geometria e exportação</Button>
    <Button variant="secondary" className="w-full" disabled={busy||!regions.length} onClick={()=>save(false)}>Salvar rascunho</Button><Button className="w-full" disabled={busy||!validated||!title.trim()} onClick={()=>save(true)}>Publicar revisão validada</Button>
    <Button variant="tertiary" disabled={!busy} onClick={()=>{abort.current?.abort();worker.current?.dispose();setBusy(false);setProject(null);setError('Processamento cancelado. Importe novamente para continuar.');}}>Cancelar processamento</Button>
   </aside></div></>}
 </div>;
}
