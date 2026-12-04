'use client';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import * as Dialog from '@radix-ui/react-dialog';
import {ArrowLeft,Download,Save,Undo2,Redo2,Type,Shapes,ImagePlus,Layers,Eye,EyeOff,Trash2,Copy,ArrowUp,ArrowDown,RotateCcw,X,Box,PenTool,Loader2,Grid3X3,AlignCenter,AlignVerticalJustifyCenter,SlidersHorizontal,ZoomIn,ZoomOut,Focus} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import ProfileMenu from '@/components/auth/ProfileMenu';
import BrandLogo from '@/components/brand/BrandLogo';
import LazyModel3DViewer from './LazyModel3DViewer';
import {designRectangle,validateDesignScene} from '@/lib/studio/project/design-policy';
import {surfaceContours} from '@/lib/studio/project/design';
import {sanitizeVectorSvg} from '@/lib/studio/project/vector';
import {rasterFileToSvg} from '@/lib/studio/project/raster';
import type {DesignScene,DesignElement,DesignShape,VectorDesignElement,EditableRegion,PrintProject,ProjectPart} from '@/lib/studio/project/types';

const field='min-h-11 w-full rounded-lg border border-white/15 bg-[#101217] px-3 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400';
const shapes:Array<{shape:DesignShape;label:string;icon:string}>=[{shape:'star',label:'Estrela',icon:'★'},{shape:'heart',label:'Coração',icon:'♥'},{shape:'tree',label:'Árvore',icon:'▲'},{shape:'smile',label:'Sorriso',icon:'☺'},{shape:'circle',label:'Círculo',icon:'●'},{shape:'rectangle',label:'Retângulo',icon:'■'}];
const pathOf=(contours:Array<Array<[number,number]>>)=>contours.map(loop=>loop.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join('')+'Z').join('');

interface Props {
 title:string;modelHref:string;project:PrintProject;parts:ProjectPart[];region:EditableRegion;scene:DesignScene;
 processing:boolean;busy:boolean;failure:string;warnings:string[];saved:boolean;canUndo:boolean;canRedo:boolean;
 formats:Array<'3mf'|'stl'|'zip'>;exportFile:{url:string;name:string}|null;draftKey?:string;
 onScene:(scene:DesignScene)=>void;onUndo:()=>void;onRedo:()=>void;onSave:()=>void;onExport:(format:'3mf'|'stl'|'zip')=>void;
}

export default function DesignerWorkspace({title,modelHref,project,parts,region,scene,processing,busy,failure,warnings,saved,canUndo,canRedo,formats,exportFile,draftKey,onScene,onUndo,onRedo,onSave,onExport}:Props){
 const [selected,setSelected]=useState(''),[panel,setPanel]=useState<'add'|'properties'|'layers'|null>('add'),[view,setView]=useState<'design'|'3d'>('design'),[grid,setGrid]=useState(true),[exportOpen,setExportOpen]=useState(false),[format,setFormat]=useState<'3mf'|'stl'|'zip'>(formats.includes('3mf')?'3mf':formats[0]),[importing,setImporting]=useState(false),[draft,setDraft]=useState<DesignScene|null>(null),[draftStatus,setDraftStatus]=useState('');
 const [threshold,setThreshold]=useState(160),[upload,setUpload]=useState<File|null>(null);
 const [zoom,setZoom]=useState(1),[cameraCenter,setCameraCenter]=useState<[number,number]>([0,0]);
 const svg=useRef<SVGSVGElement>(null),fileInput=useRef<HTMLInputElement>(null),id=useId().replaceAll(':','');
 const selectedItem=scene.elements.find(e=>e.id===selected),vector=selectedItem&&selectedItem.kind!=='original'?selectedItem:undefined;
 const [gesture,setGesture]=useState<{item:VectorDesignElement;mode:'move'|'scale'|'rotate';start:[number,number];next:VectorDesignElement}|null>(null);
 const latestGesture=useRef(gesture);latestGesture.current=gesture;
 const visiblePaths=useMemo(()=>parts.filter(p=>p.designElementId||region.replacePartIds.includes(p.id)).map(p=>({id:p.designElementId||scene.elements.find(e=>e.kind==='original'&&e.partId===p.id)?.id||'',path:pathOf(surfaceContours(p,region)),color:p.color})),[parts,region,scene.elements]);
 const basePath=useMemo(()=>{const base=project.parts.find(p=>p.id===region.targetPartId);return base?pathOf(surfaceContours(base,{...region,minReliefMm:0})):'';},[project,region]);
 const selectedBox=vector?designRectangle(gesture?.next||vector):undefined;
 const width=region.maxWidthMm+12,height=Math.max(region.maxHeightMm+12,width*.5);
 const commit=(elements:DesignElement[])=>{if(elements.length>region.designer!.maxElements){toast.error(`Use até ${region.designer!.maxElements} elementos.`);return;}onScene({version:1,elements});};
 const update=(change:Partial<VectorDesignElement>)=>{if(!vector)return;commit(scene.elements.map(e=>e.id===vector.id?{...vector,...change}:e));};

 useEffect(()=>{
  setDraft(null);setDraftStatus('');if(!draftKey)return;
  try{const raw=localStorage.getItem(draftKey);if(raw&&raw.length<=128*1024){const value=JSON.parse(raw);if(value.source===project.sourceSha256){validateDesignScene(region,value.scene);if(JSON.stringify(value.scene)!==JSON.stringify(scene))setDraft(value.scene);}}}catch{setDraftStatus('Não foi possível recuperar o rascunho local.');}
  // Offer recovery once per immutable version/account, never replace current work automatically.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[draftKey,project.sourceSha256]);
 useEffect(()=>{
  if(!draftKey||draft)return;
  const timer=setTimeout(()=>{try{const raw=JSON.stringify({source:project.sourceSha256,scene});if(raw.length>128*1024)throw Error();localStorage.setItem(draftKey,raw);setDraftStatus('Rascunho neste dispositivo');}catch{setDraftStatus('Armazenamento local indisponível; exporte ou salve na conta.');}},900);
  return()=>clearTimeout(timer);
 },[draftKey,project.sourceSha256,scene,draft]);

 function add(kind:'text'|'shape',shape?:DesignShape){
  const item:VectorDesignElement={id:crypto.randomUUID(),kind,label:kind==='text'?'Texto':shapes.find(s=>s.shape===shape)?.label||'Forma',visible:true,x:0,y:0,widthMm:kind==='text'?Math.min(42,region.maxWidthMm):Math.min(7,region.maxWidthMm),heightMm:Math.min(7,region.maxHeightMm),rotationDeg:0,color:region.colors.find(c=>c.toLowerCase()===(kind==='text'?'#d92332':'#218048'))||region.colors[0],...(kind==='text'?{text:'Seu texto',font:region.fonts[0]}:{shape:shape!})};
  commit([...scene.elements,item]);setSelected(item.id);setPanel('properties');setView('design');
 }
 async function importFile(file:File,level=threshold){
  setImporting(true);
  try{
   const color=region.colors.find(c=>c.toLowerCase()==='#d92332')||region.colors[0];
   const isSvg=/\.svg$/i.test(file.name);
   if(isSvg&&file.size>64*1024)throw Error('Use SVG de até 64 KB.');
   const content=isSvg?sanitizeVectorSvg(await file.text()):await rasterFileToSvg(file,color,level);
   const item:VectorDesignElement={id:crypto.randomUUID(),kind:'svg',label:file.name.slice(0,80),visible:true,x:0,y:0,widthMm:Math.min(16,region.maxWidthMm),heightMm:Math.min(9,region.maxHeightMm),rotationDeg:0,color,svgContent:content};
   commit([...scene.elements,item]);setSelected(item.id);setPanel('properties');setView('design');setUpload(null);
  }catch(e){toast.error(e instanceof Error?e.message:'Não foi possível importar.');}finally{setImporting(false);}
 }
 function point(event:React.PointerEvent):[number,number]{const matrix=svg.current?.getScreenCTM();if(!matrix)return [0,0];const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());return [p.x,-p.y];}
 function start(event:React.PointerEvent,item:VectorDesignElement,mode:'move'|'scale'|'rotate'){
  event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);setSelected(item.id);setPanel('properties');setGesture({item,mode,start:point(event),next:item});
 }
 function move(event:React.PointerEvent){
  const g=latestGesture.current;if(!g)return;const p=point(event);let next={...g.item};
  if(g.mode==='move'){next.x=g.item.x+p[0]-g.start[0];next.y=g.item.y+p[1]-g.start[1];if(Math.abs(next.x)<.4)next.x=0;if(Math.abs(next.y)<.4)next.y=0;}
  if(g.mode==='scale'){const scale=Math.hypot(p[0]-g.item.x,p[1]-g.item.y)/Math.max(.01,Math.hypot(g.start[0]-g.item.x,g.start[1]-g.item.y));const bounded=Math.max(.1,Math.min(scale,region.maxWidthMm/g.item.widthMm,region.maxHeightMm/g.item.heightMm));next.widthMm=g.item.widthMm*bounded;next.heightMm=g.item.heightMm*bounded;}
  if(g.mode==='rotate'){next.rotationDeg=g.item.rotationDeg+(Math.atan2(p[1]-g.item.y,p[0]-g.item.x)-Math.atan2(g.start[1]-g.item.y,g.start[0]-g.item.x))*180/Math.PI;while(next.rotationDeg<-180)next.rotationDeg+=360;while(next.rotationDeg>180)next.rotationDeg-=360;}
  const updated={...g,next};latestGesture.current=updated;setGesture(updated);
 }
 function finish(){const g=latestGesture.current;if(!g)return;commit(scene.elements.map(e=>e.id===g.item.id?g.next:e));latestGesture.current=null;setGesture(null);}
 function reorder(delta:number){const i=scene.elements.findIndex(e=>e.id===selected);if(i<0||i+delta<0||i+delta>=scene.elements.length)return;const next=[...scene.elements];[next[i],next[i+delta]]=[next[i+delta],next[i]];commit(next);}
 const number=(label:string,key:'x'|'y'|'widthMm'|'heightMm'|'rotationDeg')=>vector&&<label className="space-y-1 text-xs">{label}<input className={field} type="number" step={key==='rotationDeg'?1:.1} value={Number(vector[key].toFixed(2))} onChange={e=>{
  const n=Number(e.target.value);if(!Number.isFinite(n))return;
  if(key==='widthMm'||key==='heightMm'){if(n<=0)return;const scale=n/vector[key];update({widthMm:vector.widthMm*scale,heightMm:vector.heightMm*scale});}else update({[key]:n});
 }}/></label>;

 return <div className="flex min-h-dvh min-w-0 flex-col overflow-x-clip bg-[#111318] text-white">
  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#191c22] px-3 py-2 md:px-5"><div className="flex min-w-0 items-center gap-2"><Link href={modelHref} aria-label="Voltar ao modelo" className="rounded-lg p-3 hover:bg-white/10"><ArrowLeft className="h-5 w-5"/></Link><BrandLogo size="compact" className="h-7 w-7"/><div className="min-w-0"><p className="text-xs font-bold tracking-wide text-orange-300">AM3D Designer</p><h1 className="max-w-[42vw] truncate text-sm font-medium md:max-w-md">{title}</h1></div></div><div className="flex items-center gap-1"><Button variant="ghost" size="icon" aria-label="Desfazer" disabled={!canUndo||busy} onClick={onUndo}><Undo2/></Button><Button variant="ghost" size="icon" aria-label="Refazer" disabled={!canRedo||busy} onClick={onRedo}><Redo2/></Button><Button variant="ghost" aria-label="Salvar projeto" disabled={busy||processing||!!failure} onClick={onSave}><Save/><span className="hidden lg:inline">Salvar</span></Button><Button disabled={busy||processing||!!failure} onClick={()=>setExportOpen(true)}><Download/><span className="max-sm:sr-only">Exportar</span></Button><ProfileMenu/></div></header>
  <div className="flex min-w-0 flex-1 flex-col md:flex-row">
   <aside className="order-2 min-w-0 border-t border-white/10 bg-[#191c22] md:order-1 md:w-72 md:shrink-0 md:border-r md:border-t-0 lg:w-80">
    <nav aria-label="Ferramentas de design" className="flex gap-1 border-b border-white/10 p-2">{([{id:'add',label:'Adicionar',icon:Shapes},{id:'properties',label:'Editar',icon:SlidersHorizontal},{id:'layers',label:'Camadas',icon:Layers}] as const).map(tool=><button key={tool.id} type="button" aria-pressed={panel===tool.id} onClick={()=>setPanel(panel===tool.id?null:tool.id)} className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg px-2 text-sm ${panel===tool.id?'bg-orange-400/15 text-orange-200':'hover:bg-white/10'}`}><tool.icon className="h-4 w-4"/>{tool.label}</button>)}</nav>
    <div className={`${panel?'':'hidden md:block'} max-h-[40dvh] space-y-4 overflow-y-auto overscroll-contain p-4 md:max-h-[calc(100dvh-145px)]`}>
     {(panel==='add'||!panel)&&<><h2 className="font-semibold">Crie seu design</h2><p className="text-xs leading-relaxed text-white/60">Decore a faixa inferior. Encaixes, foto e ímãs permanecem protegidos.</p><Button variant="secondary" className="w-full" onClick={()=>add('text')}><Type/>Adicionar texto</Button><div className="grid grid-cols-3 gap-2">{shapes.map(s=><button key={s.shape} onClick={()=>add('shape',s.shape)} className="min-h-16 rounded-lg border border-white/15 p-2 text-xs hover:border-orange-300"><span className="mb-1 block text-xl text-orange-200">{s.icon}</span>{s.label}</button>)}</div>
      <Button variant="secondary" className="w-full" loading={importing} onClick={()=>fileInput.current?.click()}><ImagePlus/>Importar logo ou imagem</Button><input ref={fileInput} type="file" accept=".svg,.png,.jpg,.jpeg" className="hidden" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file){if(/\.svg$/i.test(file.name))void importFile(file);else setUpload(file);}}}/><p className="text-xs leading-relaxed text-white/55">SVG de uma cor, com letras convertidas em curvas. PNG/JPG viram uma silhueta: use logos escuros com fundo claro ou transparente.</p>
      <p className="text-xs leading-relaxed text-white/55">QR Code precisa de área de silêncio e módulos imprimíveis; não é oferecido nesta faixa de apenas {region.maxHeightMm.toFixed(1)} mm. Os símbolos acima são vetores, não imagens de emoji do celular.</p>
      <Button variant="ghost" onClick={()=>commit([])}><Trash2/>Limpar decoração</Button><Button variant="ghost" onClick={()=>{onScene(structuredClone(region.designer!.initialScene));setSelected('');}}><RotateCcw/>Restaurar original</Button>
     </>}
     {panel==='properties'&&<><h2 className="font-semibold">{selectedItem?.label||'Selecione um elemento'}</h2>{!selectedItem&&<p className="text-sm text-white/60">Toque na arte ou escolha um item em Camadas.</p>}
      {selectedItem?.kind==='original'&&<><p className="text-sm leading-relaxed text-white/65">Esta é a malha original, preservada fielmente. Você pode removê-la e criar sua própria decoração.</p>{selectedItem.partId===region.replacePartIds[0]&&<Button variant="secondary" onClick={()=>{const item:VectorDesignElement={id:selectedItem.id,kind:'text',label:'Texto',visible:true,x:0,y:0,widthMm:50,heightMm:7.33,rotationDeg:0,color:region.colors.find(c=>c.toLowerCase()==='#d92332')||region.colors[0],font:region.fonts[0],text:'Feliz Natal'};commit(scene.elements.map(e=>e.id===item.id?item:e));}}>Editar com uma fonte disponível</Button>}</>}
      {vector&&<>{vector.kind==='text'&&<><label className="block space-y-2 text-sm">Texto<input className={field} maxLength={80} value={vector.text} onChange={e=>update({text:e.target.value})}/></label><label className="block space-y-2 text-xs">Fonte<select className={field} value={vector.font} onChange={e=>update({font:e.target.value})}>{region.fonts.map(font=><option key={font}>{font}</option>)}</select></label></>}
       <div className="grid grid-cols-2 gap-3">{number('Largura limite (mm)','widthMm')}{number('Altura limite (mm)','heightMm')}{number('Posição X (mm)','x')}{number('Posição Y (mm)','y')}{number('Rotação (°)','rotationDeg')}</div><p className="text-xs text-white/50">A arte cabe nesta caixa sem distorcer; largura e altura mudam proporcionalmente.</p><div className="flex gap-2"><Button variant="ghost" size="icon" aria-label="Centralizar horizontalmente" onClick={()=>update({x:0})}><AlignCenter/></Button><Button variant="ghost" size="icon" aria-label="Centralizar verticalmente" onClick={()=>update({y:0})}><AlignVerticalJustifyCenter/></Button><Button variant="ghost" size="icon" aria-label="Duplicar" onClick={()=>{const item={...vector,id:crypto.randomUUID(),label:vector.label+' cópia',x:vector.x+1};commit([...scene.elements,item]);setSelected(item.id);}}><Copy/></Button></div>
       <fieldset className="flex flex-wrap gap-3"><legend className="mb-2 text-xs">Filamento da decoração</legend>{region.colors.map(color=><button key={color} title={color} aria-label={`Cor ${color}`} aria-pressed={vector.color.toLowerCase()===color.toLowerCase()} className={`h-11 w-11 rounded-full border-2 ${vector.color.toLowerCase()===color.toLowerCase()?'border-orange-400 ring-2 ring-orange-400/30':'border-white/30'}`} style={{backgroundColor:color}} onClick={()=>update({color})}/>)}</fieldset>
      </>}
      {selectedItem&&<Button variant="ghost" onClick={()=>{commit(scene.elements.filter(e=>e.id!==selected));setSelected('');}}><Trash2/>Excluir elemento</Button>}
     </>}
     {panel==='layers'&&<><h2 className="font-semibold">Camadas do design</h2><p className="text-xs text-white/55">Os itens acima cobrem os anteriores. As peças funcionais ficam protegidas.</p>{[...scene.elements].reverse().map(item=><div key={item.id} className={`flex items-center gap-1 rounded-lg border p-1 ${item.id===selected?'border-orange-300':'border-white/15'}`}><button className="min-h-11 min-w-0 flex-1 truncate px-2 text-left text-sm" onClick={()=>setSelected(item.id)}>{item.label}</button><Button size="icon" variant="ghost" aria-label={`${item.visible?'Ocultar':'Mostrar'} ${item.label}`} onClick={()=>commit(scene.elements.map(e=>e.id===item.id?{...e,visible:!e.visible}:e))}>{item.visible?<Eye className="h-4 w-4"/>:<EyeOff className="h-4 w-4"/>}</Button></div>)}{!scene.elements.length&&<p className="text-sm text-white/60">Sua moldura está sem decoração.</p>}<div className="flex gap-2"><Button variant="ghost" disabled={!selected} onClick={()=>reorder(1)}><ArrowUp/>Subir</Button><Button variant="ghost" disabled={!selected} onClick={()=>reorder(-1)}><ArrowDown/>Descer</Button></div></>}
     <p className="text-xs text-white/45">{saved?'Salvo na biblioteca':draftStatus||'Download gratuito. Entre para salvar na conta.'}</p>
    </div>
   </aside>
   <main className="order-1 min-w-0 flex-1 p-2 md:order-2 md:p-4">
    {draft&&<div role="status" className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-orange-300/30 bg-orange-400/10 p-3 text-sm"><span>Há um rascunho deste projeto neste dispositivo.</span><Button variant="ghost" onClick={()=>{onScene(draft);setDraft(null);}}>Recuperar</Button><Button variant="ghost" onClick={()=>setDraft(null)}>Descartar</Button></div>}
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div className="flex gap-1 rounded-lg bg-white/5 p-1"><Button variant={view==='design'?'tertiary':'ghost'} aria-pressed={view==='design'} onClick={()=>setView('design')}><PenTool/>Design 2D</Button><Button variant={view==='3d'?'tertiary':'ghost'} aria-pressed={view==='3d'} onClick={()=>{setView('3d');setPanel(null);}}><Box/>Modelo / placa 3D</Button></div>{view==='design'&&<div className="flex gap-1"><Button variant="ghost" size="icon" aria-label="Diminuir zoom 2D" disabled={zoom<=1} onClick={()=>setZoom(z=>Math.max(1,z/1.4))}><ZoomOut/></Button><Button variant="ghost" size="icon" aria-label="Aumentar zoom 2D" disabled={zoom>=4} onClick={()=>{if(vector)setCameraCenter([vector.x,vector.y]);setZoom(z=>Math.min(4,z*1.4));}}><ZoomIn/></Button><Button variant="ghost" size="icon" aria-label="Centralizar área de design" onClick={()=>{setZoom(1);setCameraCenter([0,0]);}}><Focus/></Button><Button variant="ghost" size="icon" aria-label="Alternar grade" aria-pressed={grid} onClick={()=>setGrid(!grid)}><Grid3X3/></Button></div>}</div>
    {view==='3d'?<LazyModel3DViewer project={{...project,parts}} parts={parts} dark showColorPicker={false} heightClassName="h-[48dvh] min-h-[260px] md:h-[calc(100dvh-265px)]"/>:<section aria-label="Área de design em milímetros" className="relative overflow-hidden rounded-xl border border-white/10 bg-[#20242c]">
     <svg ref={svg} role="img" aria-label="Design real na faixa autorizada. Use Camadas e os campos para editar por teclado." viewBox={`${cameraCenter[0]-width/zoom/2} ${-cameraCenter[1]-height/zoom/2} ${width/zoom} ${height/zoom}`} className={`w-full touch-none ${panel?'h-[32dvh]':'h-[48dvh]'} min-h-[210px] select-none md:h-[calc(100dvh-265px)]`} onPointerMove={move} onPointerUp={finish} onPointerCancel={()=>{latestGesture.current=null;setGesture(null);}} onPointerDown={()=>setSelected('')}>
      <defs><pattern id={`grid-${id}`} width="2" height="2" patternUnits="userSpaceOnUse"><path d="M2 0H0V2" fill="none" stroke="#ffffff" strokeOpacity=".08" strokeWidth=".08"/></pattern></defs>
      {grid&&<rect x={-width/2} y={-height/2} width={width} height={height} fill={`url(#grid-${id})`}/>}
      <g transform="scale(1 -1)"><path d={basePath} fill="#fff" fillRule="nonzero" pointerEvents="none"/>
       <polygon points={region.polygon.map(p=>p.join(',')).join(' ')} fill="#f97316" fillOpacity=".06" stroke="#fb923c" strokeWidth=".18" strokeDasharray="1 .6" pointerEvents="none"/>
       {visiblePaths.map((p,i)=>{const item=scene.elements.find(e=>e.id===p.id);const moved=gesture?.item.id===p.id&&gesture.mode==='move';return <path key={`${p.id}-${i}`} d={p.path} fill={p.color} fillRule="evenodd" stroke={selected===p.id?'#f97316':'none'} strokeWidth=".12" transform={moved?`translate(${gesture.next.x-gesture.item.x} ${gesture.next.y-gesture.item.y})`:undefined} onPointerDown={event=>{event.stopPropagation();setSelected(p.id);setPanel('properties');if(item&&item.kind!=='original')start(event,item,'move');}}/>;})}
       {selectedBox&&vector&&<g><polygon points={selectedBox.map(p=>p.join(',')).join(' ')} fill="transparent" stroke={failure?'#ef4444':'#f97316'} strokeWidth=".2" onPointerDown={event=>start(event,vector,'move')}/><circle cx={selectedBox[2][0]} cy={selectedBox[2][1]} r="4" fill="transparent" onPointerDown={event=>start(event,vector,'scale')}/><circle cx={selectedBox[2][0]} cy={selectedBox[2][1]} r="1" fill="#fb923c" stroke="#111" strokeWidth=".15" pointerEvents="none"/><circle cx={(gesture?.next||vector).x} cy={(gesture?.next||vector).y+(gesture?.next||vector).heightMm/2+3} r="4" fill="transparent" onPointerDown={event=>start(event,vector,'rotate')}/><circle cx={(gesture?.next||vector).x} cy={(gesture?.next||vector).y+(gesture?.next||vector).heightMm/2+3} r="1" fill="#fff" stroke="#f97316" strokeWidth=".2" pointerEvents="none"/></g>}
       {gesture&&gesture.next.x===0&&<path d={`M0 ${-height/2}V${height/2}`} stroke="#fb923c" strokeWidth=".1" strokeDasharray=".5 .5" pointerEvents="none"/>}
       {gesture&&gesture.next.y===0&&<path d={`M${-width/2} 0H${width/2}`} stroke="#fb923c" strokeWidth=".1" strokeDasharray=".5 .5" pointerEvents="none"/>}
      </g>
     </svg><p className="absolute bottom-2 left-3 right-3 pointer-events-none text-center text-xs text-white/60">Área útil {region.maxWidthMm.toFixed(1)} × {region.maxHeightMm.toFixed(1)} mm · arraste para mover · alças para escala e rotação</p>
    </section>}
    {processing&&<p role="status" className="mt-2 flex items-center gap-2 text-xs text-orange-200"><Loader2 className="h-4 w-4 animate-spin"/>Gerando geometria real… A prévia anterior fica visível até a conclusão.</p>}
    {failure&&<p role="alert" className="mt-2 rounded-lg border border-red-400/30 bg-red-950/40 p-3 text-sm">{failure} Ajuste o elemento selecionado; a exportação fica bloqueada enquanto houver erro.</p>}
    {!!warnings.length&&<details className="mt-2 text-xs text-white/60"><summary>Verificação de impressão</summary>{warnings.map((w,i)=><p key={i} className="mt-1">{w}</p>)}</details>}
   </main>
  </div>
  <Dialog.Root open={!!upload} onOpenChange={open=>{if(!open&&!importing)setUpload(null);}}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[80] bg-black/75"/><Dialog.Content className="fixed inset-x-3 top-1/2 z-[90] -translate-y-1/2 space-y-4 rounded-2xl border border-white/15 bg-[#1b1e25] p-6 text-white md:inset-x-auto md:left-1/2 md:w-[440px] md:-translate-x-1/2"><Dialog.Title className="text-lg font-semibold">Converter imagem em relevo</Dialog.Title><Dialog.Description className="text-sm text-white/65">PNG/JPG será convertido localmente em silhueta de uma cor. Fotografias e detalhes pequenos podem exigir um logo mais simples.</Dialog.Description><label className="block space-y-2 text-sm">Limiar escuro/claro: {threshold}<input type="range" min="30" max="240" value={threshold} className="w-full" onChange={e=>setThreshold(Number(e.target.value))}/></label><Button loading={importing} onClick={()=>{if(upload)void importFile(upload);}}>Converter e adicionar</Button><Dialog.Close asChild><Button variant="ghost" disabled={importing}>Cancelar</Button></Dialog.Close></Dialog.Content></Dialog.Portal></Dialog.Root>
  <Dialog.Root open={exportOpen} onOpenChange={setExportOpen}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[80] bg-black/75"/><Dialog.Content className="fixed inset-x-3 top-1/2 z-[90] max-h-[85dvh] -translate-y-1/2 space-y-5 overflow-y-auto rounded-2xl border border-white/15 bg-[#1b1e25] p-6 text-white md:inset-x-auto md:left-1/2 md:w-[460px] md:-translate-x-1/2"><div className="flex items-center justify-between"><Dialog.Title className="text-lg font-semibold">Exportar design</Dialog.Title><Dialog.Close aria-label="Fechar exportação" className="p-2"><X/></Dialog.Close></div><Dialog.Description className="text-sm text-white/65">{title} · download gratuito, sem cadastro.</Dialog.Description><fieldset className="space-y-2"><legend className="mb-2 text-sm">Formato</legend>{formats.map(f=><label key={f} className="flex min-h-12 items-center gap-3 rounded-lg border border-white/15 p-3 text-sm"><input type="radio" name="designer-export" checked={format===f} onChange={()=>setFormat(f)}/>{f==='3mf'?'3MF Bambu — recomendado':f==='zip'?'ZIP com componentes STL':'STL da placa'}</label>)}</fieldset><p className="text-xs leading-relaxed text-white/65">{format==='3mf'?'Preserva peças funcionais, filamentos, posição, modificadores e pausas do original. Os caches antigos são invalidados; fatie novamente no Bambu Studio.':'STL contém geometria em mm. Não preserva cores, configurações, modificadores ou pausas; não equivale ao projeto Bambu.'}</p><Button className="w-full" disabled={processing||!!failure||busy} loading={busy} onClick={()=>onExport(format)}><Download/>Baixar {format.toUpperCase()}</Button>{exportFile&&<a className="block break-words text-sm text-orange-300 underline" href={exportFile.url} download={exportFile.name}>Baixar novamente: {exportFile.name}</a>}</Dialog.Content></Dialog.Portal></Dialog.Root>
 </div>;
}
