'use client';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {Undo2,Redo2,RotateCcw,Save,Download,Type,FileUp,Move,Palette,Lock,Loader2,Layers} from 'lucide-react';
import {toast} from 'sonner';
import StoreLayout from '@/components/store/StoreLayout';
import {Button,buttonVariants} from '@/components/ui/button';
import {useViewport} from '@/hooks/use-viewport';
import {ProjectWorkerClient} from '@/lib/studio/project/client';
import {fetchProjectBytes} from '@/lib/studio/project/client';
import type {EditableRegion,PrintProject,ProjectEdit,ProjectPart} from '@/lib/studio/project/types';
import type {ModelConfiguration} from '@/lib/types';
import LazyModel3DViewer from './LazyModel3DViewer';
import TextModelWorkspace from './TextModelWorkspace';
import dynamic from 'next/dynamic';
import {regionDefaultEdit} from '@/lib/studio/project/parameters';
import {useAuth} from '@/components/auth/AuthProvider';
const DesignerWorkspace=dynamic(()=>import('./DesignerWorkspace'),{ssr:false});

interface Version {id:string;sourceSha256:string;sourceFormat:'stl'|'3mf';revision:number;regions:EditableRegion[];manifest:{exportFormats?:Array<'stl'|'3mf'|'zip'>}}
function initialEdit(region:EditableRegion):ProjectEdit{return regionDefaultEdit(region);}
export default function ProjectEditor({versionId,initialProject,title='Meu projeto 3D',modelHref='/modelos-3d',coverImage}:{versionId:string;user:{id:string;email:string}|null;initialProject?:ModelConfiguration|null;title?:string;modelHref?:string;coverImage?:string}){
 const {user,status:authStatus}=useAuth();
 const authScope=useRef<string|undefined>(undefined);
 const {isMobile:dark}=useViewport(),worker=useRef<ProjectWorkerClient|null>(null),requestVersion=useRef(0),abort=useRef<AbortController|null>(null);
 const [version,setVersion]=useState<Version|null>(null),[project,setProject]=useState<PrintProject|null>(null),[preview,setPreview]=useState<ProjectPart[]>([]);
 const [edits,setEdits]=useState<ProjectEdit[]>([]),[past,setPast]=useState<ProjectEdit[][]>([]),[future,setFuture]=useState<ProjectEdit[][]>([]);
 const [name,setName]=useState((initialProject?.title||title).slice(0,120)),[projectId,setProjectId]=useState(initialProject?.id||''),[regionId,setRegionId]=useState(''),[selected,setSelected]=useState('');
 const displayProject=useMemo(()=>project?{...project,parts:preview.map(part=>({...part,protected:version?.regions.some(region=>region.protectedPartIds.includes(part.id))}))}:undefined,[project,preview,version]);
 const [tool,setTool]=useState<'text'|'svg'|'move'|'color'>('text'),[loading,setLoading]=useState(true),[processing,setProcessing]=useState(false),[busy,setBusy]=useState(false),[failure,setFailure]=useState(''),[warnings,setWarnings]=useState<string[]>([]),[saved,setSaved]=useState(Boolean(initialProject)),[exportFile,setExportFile]=useState<{url:string;name:string}|null>(null),[plate,setPlate]=useState('1'),[exporting,setExporting]=useState(false);
 const committed=(next:ProjectEdit[])=>{setPast(items=>[...items,edits].slice(-49));setFuture([]);setEdits(next);setSaved(false);};
 useEffect(()=>{
  const controller=new AbortController(),client=new ProjectWorkerClient();worker.current=client;abort.current=controller;let active=true;
  (async()=>{
   const metadataResponse=await fetch(`/api/studio/templates/${versionId}`,{signal:controller.signal}),metadata=await metadataResponse.json();if(!metadataResponse.ok)throw new Error(metadata.error);
   const sourceResponse=await fetch('/api/studio/template-source',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId}),signal:controller.signal}),source=await sourceResponse.json();if(!sourceResponse.ok)throw new Error(source.error);
   const result=await client.load(await fetchProjectBytes(source.signedUrl,controller.signal),metadata.template.sourceFormat);
   if(result.project.sourceSha256!==metadata.template.sourceSha256)throw new Error('O arquivo não corresponde à versão imutável deste projeto. Nenhuma alteração será exportada.');
   let restored=structuredClone(initialProject?.params.edits||[]) as ProjectEdit[];
   if(!initialProject)restored=(metadata.template.regions as EditableRegion[]).filter(region=>region.designer||(region.allowText!==false&&region.defaults?.text?.trim())).map(initialEdit);
   try{const pending=sessionStorage.getItem('am3d-studio-pending');if(pending){const state=JSON.parse(pending);if(state.versionId===versionId&&Array.isArray(state.edits)&&state.edits.length<=32&&typeof state.name==='string'){restored=state.edits;setName(state.name.slice(0,120));sessionStorage.removeItem('am3d-studio-pending');}}}catch{/* Private browsing may disable session storage; editing and exports remain available. */}
   for(const edit of restored)if(edit.assetId&&!edit.svgContent){const assetResponse=await fetch(`/api/studio/assets?id=${edit.assetId}`,{signal:controller.signal}),asset=await assetResponse.json();if(!assetResponse.ok)throw new Error('Um SVG privado não está disponível.');const svgResponse=await fetch(asset.signedUrl,{signal:controller.signal});if(!svgResponse.ok)throw new Error('Não foi possível recuperar seu SVG.');edit.svgContent=await svgResponse.text();if(edit.svgContent.length>256*1024)throw new Error('SVG acima do limite.');}
   if(!active)return;setVersion(metadata.template);setProject(result.project);setPreview(result.project.parts);setPlate(result.project.plates[0]?.id||'1');setRegionId(metadata.template.regions[0]?.id||'');setEdits(restored);setWarnings(result.project.warnings);
   fetch('/api/studio/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),versionId,type:'preview'})}).catch(()=>{});
  })().catch(error=>{if(active)setFailure(error.message||'Não foi possível abrir o projeto.');}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;controller.abort();client.dispose();worker.current=null;};
 },[versionId,initialProject]);
 useEffect(()=>{
  if(authStatus==='loading'||!version)return;const scope=user?.id||'guest';
  if(authScope.current!==undefined&&authScope.current!==scope){try{localStorage.removeItem(`am3d-designer:${versionId}:${authScope.current}`);if(authScope.current!=='guest')sessionStorage.removeItem('am3d-studio-pending');}catch{/* Local storage is optional. */}setEdits(version.regions.filter(r=>r.designer||(r.allowText!==false&&r.defaults?.text?.trim())).map(initialEdit));setProjectId('');setName(title);setPast([]);setFuture([]);setSaved(false);}
  authScope.current=scope;
 },[user?.id,authStatus,version,versionId,title]);
 useEffect(()=>{
  if(!version||!project||!worker.current)return;const id=++requestVersion.current;let cancelled=false;setProcessing(true);
  const timer=setTimeout(()=>{worker.current?.edit(version.regions,edits).then(result=>{if(cancelled||id!==requestVersion.current)return;setPreview(result.parts);setWarnings([...project.warnings,...result.warnings]);setFailure('');}).catch(error=>{if(!cancelled&&id===requestVersion.current)setFailure(error.message);}).finally(()=>{if(!cancelled&&id===requestVersion.current)setProcessing(false);});},250);
  return()=>{cancelled=true;clearTimeout(timer);};
 },[edits,version,project]);
 useEffect(()=>()=>{if(exportFile)URL.revokeObjectURL(exportFile.url);},[exportFile]);
 const region=version?.regions.find(r=>r.id===regionId);
 const formats=version?.manifest.exportFormats||['stl','3mf','zip'];
 useEffect(()=>{if(!region)return;if(region.allowText===false&&tool==='text')setTool(region.allowSvg===false?'color':'svg');if(region.allowSvg===false&&tool==='svg')setTool(region.allowText===false?'color':'text');},[region,tool]);
 const current=edits.find(e=>e.regionId===regionId);
 const defaults:ProjectEdit={mode:region?.modes.includes('replace')?'replace':region?.modes[0]||'raised',text:'',font:region?.fonts[0]||'LiberationSans-Bold',widthMm:Math.min(region?.maxWidthMm||1,24),heightMm:Math.min(region?.maxHeightMm||1,8),offsetX:0,offsetY:0,rotationDeg:0,reliefMm:region?.minReliefMm||.2,color:region?.colors.find(c=>c.toLowerCase()==='#000000')||region?.colors[0]||'#000000',letterSpacingMm:0,...region?.defaults,regionId};
 const edit=current||(region?regionDefaultEdit(region):defaults);
 useEffect(()=>{if(edit.mode==='color')setTool('color');},[edit.mode]);
 const change=(values:Partial<ProjectEdit>)=>{const next={...edit,...values};committed([...edits.filter(e=>e.regionId!==regionId),next]);};
 const undo=()=>{const last=past[past.length-1];if(!last)return;setFuture(items=>[edits,...items]);setPast(items=>items.slice(0,-1));setEdits(last);setSaved(false);};
 const redo=()=>{const next=future[0];if(!next)return;setPast(items=>[...items,edits]);setFuture(items=>items.slice(1));setEdits(next);setSaved(false);};
 const importSvg=async(event:React.ChangeEvent<HTMLInputElement>)=>{const file=event.target.files?.[0];if(!file)return;if(file.size>256*1024){toast.error('O SVG deve ter até 256 KB.');return;}change({svgContent:await file.text(),assetId:undefined,text:''});setTool('svg');};
 const save=async()=>{
  if(!version)return;
  if(!user){try{const state=JSON.stringify({versionId,name,edits});if(state.length>750000)throw new Error();sessionStorage.setItem('am3d-studio-pending',state);window.location.assign(`/conta?next=${encodeURIComponent(window.location.pathname)}`);}catch{toast.error('Não foi possível guardar este rascunho no navegador. Exporte sua peça antes de entrar.');}return;}
  setBusy(true);try{
   const stored:ProjectEdit[]=[];
   for(const value of edits){let assetId=value.assetId;if(value.svgContent&&!assetId){const form=new FormData();form.set('file',new File([value.svgContent],'logo.svg',{type:'image/svg+xml'}));const response=await fetch('/api/studio/assets',{method:'POST',body:form}),body=await response.json();if(!response.ok)throw new Error(body.error);assetId=body.asset.id;}const{svgContent:_svg,...clean}=value;stored.push({...clean,assetId});}
   const response=await fetch('/api/studio/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:projectId||undefined,title:name,templateVersionId:versionId,edits:stored})}),body=await response.json();if(!response.ok)throw new Error(body.error);
   setProjectId(body.project.id);setSaved(true);setEdits(previous=>previous.map(value=>({...value,assetId:stored.find(item=>item.regionId===value.regionId)?.assetId})));toast.success('Projeto salvo na sua biblioteca.');
  }catch(error){toast.error(error instanceof Error?error.message:'Não foi possível salvar.');}finally{setBusy(false);}
 };
 const download=async(format:'original'|'stl'|'3mf'|'zip')=>{if(!worker.current||!version)return;if(format!=='original'&&!formats.includes(format))return;setBusy(true);setExporting(true);try{
  const {bytes}=await worker.current.export(format,version.regions,edits,plate);const extension=format==='original'?version.sourceFormat:format;
  const textRegion=version.regions.find(r=>r.textOnly),textValue=edits.find(e=>e.regionId===textRegion?.id)?.text||textRegion?.originalText;
  const baseName=textRegion?`Porta_Polaroid_${(textValue||'personalizado').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'_').slice(0,70)}_AM3DBR`:name.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,70)||'AM3DBR';
  const fileName=`${baseName}.${extension}`;
  const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:extension==='stl'?'application/octet-stream':'application/zip'}));setExportFile({url,name:fileName});const anchor=document.createElement('a');anchor.href=url;anchor.download=fileName;anchor.click();
  fetch('/api/studio/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),versionId,type:format==='original'?'export_original':`export_${format}`})}).catch(()=>{});
  if(format==='3mf'&&edits.length)toast.info('Projeto gerado. Abra no fatiador e fatie novamente antes de imprimir.');
 }catch(error){toast.error(error instanceof Error?error.message:'Não foi possível exportar.');}finally{setBusy(false);setExporting(false);}};
 const panel=dark?'border-white/10 bg-[var(--am3d-card,#1f1f1f)]':'border-gray-200 bg-white';
 if(project&&version&&region?.designer)return <DesignerWorkspace key={`${versionId}:${user?.id||'guest'}`} title={name} modelHref={modelHref} project={project} parts={preview} region={region} scene={edit.design||region.designer.initialScene} processing={processing} busy={busy} failure={failure} warnings={warnings} saved={saved} canUndo={!!past.length} canRedo={!!future.length} formats={formats} exportFile={exportFile} draftKey={authStatus==='loading'?undefined:`am3d-designer:${versionId}:${user?.id||'guest'}`} onScene={design=>change({design})} onUndo={undo} onRedo={redo} onSave={save} onExport={download}/>;
 const field=`mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-sm ${dark?'border-white/15 bg-[#141414] text-white':'border-gray-200 bg-white text-gray-900'}`;
 const number=(label:string,key:keyof ProjectEdit,min:number,max:number,step=.1)=><label className="block text-xs">{label}<input type="number" className={field} value={Number(edit[key])} min={min} max={max} step={step} onChange={event=>change({[key]:Number(event.target.value)})}/></label>;
 if(project&&version&&region?.textOnly)return <TextModelWorkspace title={name} modelHref={modelHref} coverImage={coverImage} project={displayProject||project} parts={preview} region={region} edit={edit} processing={processing} busy={busy} failure={failure} warnings={warnings} saved={saved} formats={formats} onText={text=>change({text})} onReset={()=>committed([initialEdit(region)])} onSave={save} onExport={download} exportFile={exportFile}/>;
 return <StoreLayout><div className={dark?'space-y-3 pb-6':'mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6'}>
  <header className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${panel}`}><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-primary">AM3D Studio</p><h1 className="sr-only">Personalizar {title}</h1><input aria-label="Nome do projeto" value={name} maxLength={120} onChange={event=>{setName(event.target.value);setSaved(false);}} className="w-full bg-transparent text-base font-semibold outline-none"/><span className="text-xs opacity-60">{saved?'Salvo na biblioteca':projectId?'Alterações não salvas':'Projeto local — exporte sem cadastro'}</span></div>
   <Button variant="ghost" size="icon" aria-label="Desfazer" disabled={!past.length||busy} onClick={undo}><Undo2/></Button><Button variant="ghost" size="icon" aria-label="Refazer" disabled={!future.length||busy} onClick={redo}><Redo2/></Button><Button variant="ghost" size="icon" aria-label="Restaurar original" disabled={!edits.length||busy} onClick={()=>{if(window.confirm('Restaurar todos os componentes originais?'))committed([]);}}><RotateCcw/></Button><Button variant="outline" loading={busy} disabled={loading||processing||Boolean(failure)} onClick={save}><Save/><span className="max-sm:sr-only">Salvar</span></Button>
  </header>
  {loading&&<p role="status" className="flex items-center gap-2 p-5 text-sm"><Loader2 className="h-5 w-5 animate-spin"/>Lendo o projeto e conferindo sua versão…</p>}
  {(loading||processing||exporting)&&<Button variant="ghost" onClick={()=>{abort.current?.abort();worker.current?.dispose();setLoading(false);setProcessing(false);setBusy(false);setExporting(false);setFailure('Processamento cancelado. Reabra o editor para continuar ou volte ao modelo para baixar o original.');}}>Cancelar processamento</Button>}
  {failure&&<div role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 p-4 text-sm"><p>{failure}</p>{!project&&<p className="mt-2">Você pode voltar ao modelo para baixar o original ou tentar abrir em outro dispositivo.</p>}</div>}
  {project&&version&&<div className="grid min-w-0 gap-4 lg:grid-cols-[52px_minmax(0,1fr)_280px]">
   <nav aria-label="Ferramentas do editor" className={`flex justify-center gap-1 rounded-xl border p-1 lg:flex-col lg:justify-start ${panel}`}>{([{id:'text',icon:Type,label:'Texto'},{id:'svg',icon:FileUp,label:'Importar SVG'},{id:'move',icon:Move,label:'Posição e rotação'},{id:'color',icon:Palette,label:'Cores'}] as const).filter(item=>item.id==='color'||(edit.mode!=='color'&&(item.id!=='text'||region?.allowText!==false)&&(item.id!=='svg'||region?.allowSvg!==false))).map(item=><Button key={item.id} size="icon" variant={tool===item.id?'tertiary':'ghost'} aria-label={item.label} selected={tool===item.id} onClick={()=>setTool(item.id)}><item.icon/></Button>)}</nav>
   <section className="min-w-0"><LazyModel3DViewer project={displayProject} parts={preview} dark={dark} selectedPartId={selected} onSelectPart={setSelected} showColorPicker={false} heightClassName="h-[52dvh] min-h-[300px] lg:h-[65dvh]"/>{processing&&<p role="status" className="mt-2 flex items-center gap-2 text-xs"><Loader2 className="h-4 w-4 animate-spin"/>Atualizando geometria…</p>}<div className="mt-3 flex flex-wrap gap-3 text-xs opacity-70"><span>{project.printer?.name||'Impressora não informada'}</span>{project.settings.nozzleMm&&<span>Bico {project.settings.nozzleMm} mm</span>}{project.settings.layerMm&&<span>Camada {project.settings.layerMm} mm</span>}</div></section>
   <aside className={`min-w-0 rounded-xl border p-4 ${panel}`}><details open className="am3d-editor-tools"><summary className="mb-4 cursor-pointer font-semibold lg:hidden">Configurações de personalização</summary><div className="space-y-4">
    <label className="block text-sm font-semibold">Área personalizável<select className={field} value={regionId} onChange={event=>setRegionId(event.target.value)}>{version.regions.map(region=><option key={region.id} value={region.id}>{region.name}</option>)}</select></label>
    {region&&<>
      <label className="block text-xs">Tipo<select className={field} value={edit.mode} onChange={event=>change({mode:event.target.value as ProjectEdit['mode']})}>{region.modes.map(mode=><option key={mode} value={mode}>{{raised:'Relevo',engraved:'Gravação',replace:'Substituir arte',color:'Cor do componente'}[mode]}</option>)}</select></label>
      {tool==='text'&&<><label className="block text-xs">Seu texto<textarea className={field} value={edit.text} maxLength={80} rows={2} onChange={event=>change({text:event.target.value,svgContent:undefined,assetId:undefined})}/></label><label className="block text-xs">Fonte<select className={field} value={edit.font} onChange={event=>change({font:event.target.value})}>{region.fonts.map(font=><option key={font} value={font}>{font.replaceAll('-',' ')}</option>)}</select></label>{number('Espaçamento entre letras','letterSpacingMm',-2,5,.1)}</>}
      {tool==='svg'&&<><label className="block text-xs">Logo SVG<input type="file" accept=".svg,image/svg+xml" className="mt-2 block max-w-full text-xs" onChange={importSvg}/></label><p className="text-xs opacity-60">Até 256 KB. Use caminhos preenchidos; converta textos e efeitos em curvas. As cores devem corresponder à paleta permitida.</p>{edit.svgContent&&<Button variant="ghost" onClick={()=>change({svgContent:undefined,assetId:undefined})}>Remover SVG</Button>}</>}
      {tool==='move'&&<div className="grid grid-cols-2 gap-3">{number('Largura (mm)','widthMm',.1,region.maxWidthMm)}{number('Altura (mm)','heightMm',.1,region.maxHeightMm)}{number('Posição X (mm)','offsetX',-region.maxWidthMm,region.maxWidthMm)}{number('Posição Y (mm)','offsetY',-region.maxHeightMm,region.maxHeightMm)}{number('Rotação (°)','rotationDeg',region.minRotationDeg,region.maxRotationDeg,1)}{number('Relevo / profundidade (mm)','reliefMm',region.minReliefMm,region.maxReliefMm,.01)}</div>}
      {tool==='color'&&<div className="flex flex-wrap gap-2">{region.colors.map(color=><button type="button" key={color} title={color} aria-label={`Cor ${color}`} aria-pressed={edit.color===color} className={`h-11 w-11 rounded-full border-2 ${edit.color===color?'border-primary':'border-current/20'}`} style={{backgroundColor:color}} onClick={()=>change({color})}/>)}</div>}
      <p className="flex items-start gap-2 text-xs opacity-65"><Lock className="h-4 w-4 shrink-0"/>{region.protectedPartIds.length} componentes protegidos. Encaixes e dimensões funcionais não podem ser editados.</p>
    </>}
   </div></details></aside>
  </div>}
  {warnings.length>0&&<details className={`rounded-xl border p-4 text-sm ${panel}`}><summary className="cursor-pointer font-semibold">Orientações de impressão ({warnings.length})</summary>{warnings.map((warning,index)=><p key={index} className="mt-2 text-sm opacity-75">{warning}</p>)}</details>}
  <footer className={`sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 lg:bottom-3 ${panel}`}><div className="flex flex-wrap items-center gap-2"><Download className="h-4 w-4 text-primary"/><span className="text-sm font-semibold">Exportar</span>{project&&project.plates.length>1&&<select className={field} value={plate} onChange={event=>setPlate(event.target.value)} aria-label="Placa do STL">{project.plates.map(plate=><option key={plate.id} value={plate.id}>{plate.name}</option>)}</select>}</div><div className="flex flex-wrap gap-2"><Button variant="ghost" disabled={loading||busy||!project} onClick={()=>download('original')}>Original</Button><Button variant="outline" disabled={loading||processing||busy||Boolean(failure)} className={formats.includes('zip')?'':'hidden'} onClick={()=>download('zip')}><Layers/>STLs separados</Button><Button variant="outline" disabled={loading||processing||busy||Boolean(failure)} className={formats.includes('stl')?'':'hidden'} onClick={()=>download('stl')}>STL</Button><Button loading={busy} disabled={loading||processing||Boolean(failure)} className={formats.includes('3mf')?'':'hidden'} onClick={()=>download('3mf')}>Projeto 3MF</Button></div></footer>
  {exportFile&&<p role="status" className="text-sm">Se o download não iniciou, <a className="font-semibold text-primary underline" href={exportFile.url} download={exportFile.name}>salve o arquivo gerado</a>. No Instagram, tente abrir esta página no navegador externo.</p>}
  <p className="text-xs leading-relaxed opacity-60">STL contém somente geometria em milímetros. O projeto 3MF preserva os recursos compatíveis da origem; após personalizar, abra no seu fatiador, confira os avisos e fatie novamente. O arquivo original permanece intacto.</p>
  <Link href="/modelos-3d" className={buttonVariants({variant:'ghost'})}>Voltar aos modelos</Link>
 </div></StoreLayout>;
}
