'use client';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {Loader2,RotateCcw,Maximize,Grid3X3,Eye,EyeOff,Rotate3D} from 'lucide-react';
import {ProjectWorkerClient,fetchProjectBytes} from '@/lib/studio/project/client';
import type {PrintProject,ProjectPart,Vec3} from '@/lib/studio/project/types';
import type {CadPartMesh} from '@/lib/studio/cad/types';
import {FILAMENT_PRESETS} from '@/lib/studio/constants';
import {toast} from 'sonner';

export interface Model3DViewerProps{
 parts?:CadPartMesh[];project?:PrintProject;modelUrl?:string|null;modelFormat?:'stl'|'3mf';dark?:boolean;heightClassName?:string;activeColor?:string;
 onColorChange?:(hex:string)=>void;showColorPicker?:boolean;boundsLabel?:string;selectedPartId?:string;onSelectPart?:(id:string)=>void;
 onSurfaceSelect?:(surface:{partId:string;point:Vec3;normal:Vec3})=>void;
}
type View='iso'|'top'|'front'|'back'|'side'|'bottom';
export default function Model3DViewer({parts,project,modelUrl,modelFormat='stl',dark=false,heightClassName='h-[360px] md:h-[520px]',activeColor='#f97316',onColorChange,showColorPicker=true,boundsLabel,selectedPartId,onSelectPart,onSurfaceSelect}:Model3DViewerProps){
 const frame=useRef<HTMLDivElement>(null),container=useRef<HTMLDivElement>(null),scene=useRef<THREE.Scene|null>(null),group=useRef<THREE.Group|null>(null),bed=useRef<THREE.Group|null>(null),camera=useRef<THREE.PerspectiveCamera|null>(null),controls=useRef<OrbitControls|null>(null);
 const callbacks=useRef({onSelectPart,onSurfaceSelect});callbacks.current={onSelectPart,onSurfaceSelect};
 const [loaded,setLoaded]=useState<PrintProject|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[grid,setGrid]=useState(true),[spin,setSpin]=useState(false),[plate,setPlate]=useState('1'),[hidden,setHidden]=useState<string[]>([]),[dimensions,setDimensions]=useState('');
 const data=project||loaded,meshes=useMemo(()=>parts||data?.parts||[],[parts,data]);
 useEffect(()=>{if(data&&!data.plates.some(p=>p.id===plate))setPlate(data.plates[0]?.id||'1');},[data,plate]);
 const distance=useRef(100),target=useRef(new THREE.Vector3());
 const fittedSource=useRef('');
 const view=(preset:View)=>{const cam=camera.current,orbit=controls.current;if(!cam||!orbit)return;const d=distance.current,t=target.current;cam.up.set(0,0,1);
  if(preset==='iso')cam.position.set(t.x+d*.7,t.y-d*.8,t.z+d*.7);
  if(preset==='top'||preset==='bottom'){cam.up.set(0,1,0);cam.position.set(t.x,t.y,t.z+(preset==='top'?d:-d));}
  if(preset==='front')cam.position.set(t.x,t.y-d,t.z);if(preset==='side')cam.position.set(t.x+d,t.y,t.z);
  if(preset==='back')cam.position.set(t.x,t.y+d,t.z);
  orbit.target.copy(t);orbit.update();};
 useEffect(()=>{
  if(!modelUrl||parts)return;const controller=new AbortController(),worker=new ProjectWorkerClient();let active=true;setLoading(true);setError('');
  fetchProjectBytes(modelUrl,controller.signal).then(bytes=>worker.load(bytes,modelFormat)).then(result=>{if(active){setLoaded(result.project);setPlate(result.project.plates[0]?.id||'1');setHidden([]);}}).catch(e=>{if(active)setError(e.message||'Não foi possível abrir a geometria.');}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;controller.abort();worker.dispose();};
 },[modelUrl,modelFormat,parts]);
 useEffect(()=>{
  const host=container.current;if(!host)return;
  const world=new THREE.Scene();world.background=new THREE.Color(dark?'#15171b':'#f6f7f8');scene.current=world;
  fittedSource.current='';
  const cam=new THREE.PerspectiveCamera(40,1,.01,100000);cam.up.set(0,0,1);camera.current=cam;
  let renderer:THREE.WebGLRenderer;try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'});}catch{setError('WebGL indisponível. Baixe o original ou abra esta página no navegador externo.');return;}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,window.innerWidth<768?1.5:2));renderer.setClearColor(world.background);host.appendChild(renderer.domElement);
  world.add(new THREE.HemisphereLight(0xffffff,0x60646c,2.3));const light=new THREE.DirectionalLight(0xffffff,2.2);light.position.set(150,-150,300);world.add(light);
  const objects=new THREE.Group(),plateGroup=new THREE.Group();world.add(objects,plateGroup);group.current=objects;bed.current=plateGroup;
  const orbit=new OrbitControls(cam,renderer.domElement);orbit.enableDamping=true;orbit.dampingFactor=.08;orbit.minDistance=1;orbit.maxDistance=20000;controls.current=orbit;
  orbit.touches.ONE=THREE.TOUCH.ROTATE;orbit.touches.TWO=THREE.TOUCH.DOLLY_PAN;renderer.domElement.style.touchAction='none';
  const resize=()=>{const width=host.clientWidth,height=host.clientHeight;if(!width||!height)return;renderer.setSize(width,height);cam.aspect=width/height;cam.updateProjectionMatrix();};const observer=new ResizeObserver(resize);observer.observe(host);resize();
  let pointer:[number,number]=[0,0];const down=(event:PointerEvent)=>{pointer=[event.clientX,event.clientY];};
  const up=(event:PointerEvent)=>{if(Math.hypot(event.clientX-pointer[0],event.clientY-pointer[1])>6)return;const rect=renderer.domElement.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height)*2+1),cam);
   const hit=ray.intersectObjects(objects.children,false).find(hit=>hit.object.visible);if(!hit)return;callbacks.current.onSelectPart?.(hit.object.userData.id);
   if(hit.face){const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);callbacks.current.onSurfaceSelect?.({partId:hit.object.userData.id,point:hit.point.toArray() as Vec3,normal:normal.toArray() as Vec3});}};
  renderer.domElement.addEventListener('pointerdown',down);renderer.domElement.addEventListener('pointerup',up);
  let raf=0;const animate=()=>{raf=requestAnimationFrame(animate);if(document.hidden)return;orbit.update();renderer.render(world,cam);};animate();
  return()=>{cancelAnimationFrame(raf);observer.disconnect();orbit.dispose();renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointerup',up);world.traverse(object=>{if(object instanceof THREE.Mesh||object instanceof THREE.LineSegments||object instanceof THREE.Line){object.geometry?.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>material?.dispose());}});renderer.dispose();renderer.domElement.remove();scene.current=null;group.current=null;bed.current=null;};
 },[dark]);
 useEffect(()=>{
  const objects=group.current;if(!objects)return;for(const child of [...objects.children]){if(child instanceof THREE.Mesh){child.geometry.dispose();(child.material as THREE.Material).dispose();}objects.remove(child);}
  const bounds=new THREE.Box3();
  for(const [index,part] of meshes.entries()){
   const info=part as Partial<ProjectPart>,id=info.id||String(index);if(info.plateId&&info.plateId!==plate)continue;
   const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(part.positions,3));geometry.setIndex(new THREE.BufferAttribute(part.indices,1));geometry.computeVertexNormals();
   const modifier=Boolean(info.subtype&&info.subtype!=='normal_part');const material=new THREE.MeshStandardMaterial({color:modifier?'#f87171':part.color||activeColor,roughness:.72,metalness:0,wireframe:modifier,transparent:modifier,opacity:modifier?.45:1});
   if(id===selectedPartId){material.emissive.set('#f97316');material.emissiveIntensity=.18;}
   const object=new THREE.Mesh(geometry,material);object.userData.id=id;object.name=part.name;object.visible=!hidden.includes(id)&&(!modifier||hidden.includes('show:'+id));objects.add(object);
   if(object.visible&&!modifier){geometry.computeBoundingBox();bounds.union(geometry.boundingBox!);}
  }
  if(!bounds.isEmpty()){const size=bounds.getSize(new THREE.Vector3());bounds.getCenter(target.current);distance.current=Math.max(size.x,size.y,size.z,10)*2.3;setDimensions(`${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} mm`);const key=`${data?.sourceSha256||'procedural'}:${plate}`;if(fittedSource.current!==key){fittedSource.current=key;view('iso');}}
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[meshes,plate,dark]);
 useEffect(()=>{group.current?.children.forEach(object=>{if(object instanceof THREE.Mesh){const id=object.userData.id;const part=meshes.find((p,i)=>((p as Partial<ProjectPart>).id||String(i))===id) as Partial<ProjectPart>|undefined;const modifier=Boolean(part?.subtype&&part.subtype!=='normal_part');object.visible=!hidden.includes(id)&&(!modifier||hidden.includes('show:'+id));const material=object.material as THREE.MeshStandardMaterial;material.emissive.set(id===selectedPartId?'#f97316':'#000000');material.emissiveIntensity=id===selectedPartId?.18:0;}});},[hidden,selectedPartId,meshes]);
 useEffect(()=>{
  const root=bed.current;if(!root)return;for(const object of [...root.children]){if(object instanceof THREE.Line||object instanceof THREE.LineSegments){object.geometry.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(m=>m.dispose());}root.remove(object);}
  const area=data?.printer?.bed,hasBed=area&&plate===(data?.plates[0]?.id||'1');let size=200,cx=0,cy=0;
  if(hasBed){const xs=area.map(p=>p[0]),ys=area.map(p=>p[1]);size=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));cx=(Math.max(...xs)+Math.min(...xs))/2;cy=(Math.max(...ys)+Math.min(...ys))/2;
   const points=area.map(([x,y])=>new THREE.Vector3(x,y,0));const outline=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:dark?'#ffad47':'#f97316'}));root.add(outline);}
  const helper=new THREE.GridHelper(size,Math.min(500,Math.max(10,Math.round(size))),dark?0x454850:0xbfc4cc,dark?0x292c33:0xe0e3e7);helper.rotation.x=Math.PI/2;helper.position.set(cx,cy,-.02);root.add(helper,new THREE.AxesHelper(Math.min(size*.15,30)));root.visible=grid;
 },[data,plate,dark,grid]);
 useEffect(()=>{if(controls.current)controls.current.autoRotate=spin;},[spin]);
 useEffect(()=>{if(!parts&&loaded?.kind==='stl')group.current?.children.forEach(object=>{if(object instanceof THREE.Mesh)(object.material as THREE.MeshStandardMaterial).color.set(activeColor);});},[activeColor,loaded,parts]);
 const button=`inline-flex min-h-10 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${dark?'hover:bg-white/10':'hover:bg-gray-100'}`;
 return <div ref={frame} className={`am3d-viewer overflow-hidden rounded-xl border ${dark?'border-white/10 bg-[#15171b] text-white':'border-gray-200 bg-white text-gray-800'}`}>
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-current/10 px-3 py-2"><span className="text-xs font-medium">{boundsLabel||dimensions||'Visualização 3D em milímetros'}</span><div className="flex items-center gap-1">{(['iso','top','front','back','side','bottom'] as View[]).map((preset,i)=><button type="button" key={preset} className={button} onClick={()=>view(preset)}>{['Perspectiva','Topo','Frente','Traseira','Lado','Baixo'][i]}</button>)}</div></div>
  <div className={`am3d-viewer-canvas relative ${heightClassName}`}><div ref={container} className="h-full w-full"/>{loading&&<div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/30 text-white"><Loader2 className="h-6 w-6 animate-spin"/>Lendo a geometria real do arquivo…</div>}{error&&<div role="alert" className="absolute inset-0 flex items-center justify-center bg-black/80 p-6 text-center text-sm text-white">{error}</div>}</div>
  <div className="flex flex-wrap items-center gap-1 border-t border-current/10 px-3 py-2"><button type="button" className={button} onClick={()=>view('iso')}><RotateCcw className="h-4 w-4"/>Centralizar</button><button type="button" className={button} aria-pressed={grid} onClick={()=>setGrid(!grid)}><Grid3X3 className="h-4 w-4"/>Grade</button><button type="button" className={button} aria-pressed={spin} onClick={()=>setSpin(!spin)}><Rotate3D className="h-4 w-4"/>Rotação</button><button type="button" className={button} onClick={()=>{if(document.fullscreenElement){document.exitFullscreen?.().catch(()=>toast.info('Não foi possível sair da tela cheia.'));}else if(frame.current?.requestFullscreen){frame.current.requestFullscreen().catch(()=>toast.info('Tela cheia não suportada. Abra no navegador externo para ampliar.'));}else toast.info('Tela cheia indisponível neste navegador. Abra no navegador externo para ampliar.');}}><Maximize className="h-4 w-4"/>Tela cheia</button>
   {data&&data.plates.length>1&&<label className="ml-auto text-xs">Placa<select value={plate} onChange={e=>setPlate(e.target.value)} className="ml-2 min-h-10 rounded-lg border border-current/20 bg-transparent px-2">{data.plates.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
  </div>
  {data&&<details className="border-t border-current/10 px-3 py-2 text-sm"><summary className="cursor-pointer py-2">Objetos e informações de impressão</summary><p className="my-2 text-xs opacity-65">{data.printer&&plate===data.plates[0]?.id?`${data.printer.name} · mesa ${data.printer.bed.map(p=>p.join('×')).join(' / ')} mm`:'Grade de referência em milímetros; origem da mesa não informada nesta placa.'}</p><ul className="space-y-1">{data.parts.filter(p=>p.plateId===plate).map(part=>{const id=part.id,modifier=part.subtype!=='normal_part',visible=modifier?hidden.includes('show:'+id):!hidden.includes(id);return <li key={id} className="flex items-center gap-2"><button type="button" className={button} aria-label={`${visible?'Ocultar':'Mostrar'} ${part.name}`} onClick={()=>setHidden(list=>{const key=modifier?'show:'+id:id;return list.includes(key)?list.filter(v=>v!==key):[...list,key];})}>{visible?<Eye className="h-4 w-4"/>:<EyeOff className="h-4 w-4"/>}</button><button type="button" className="min-h-10 flex-1 text-left text-xs" onClick={()=>onSelectPart?.(id)}>{part.name}{part.protected!==undefined&&<span className="ml-2 opacity-60">{part.protected?'Protegido':'Editável'}</span>}{modifier&&<span className="ml-2 opacity-60">{part.subtype==='negative_part'?'Volume negativo':'Modificador'}</span>}</button></li>;})}</ul>{data.warnings.map(w=><p key={w} className="mt-2 text-xs text-amber-600">{w}</p>)}</details>}
  {showColorPicker&&onColorChange&&(!data||data.kind==='stl')&&<div className="flex flex-wrap items-center gap-2 border-t border-current/10 p-3" aria-label="Cor da prévia">{FILAMENT_PRESETS.map(color=><button type="button" key={color.hex} title={color.name} aria-label={color.name} aria-pressed={activeColor===color.hex} onClick={()=>onColorChange(color.hex)} className="h-9 w-9 rounded-full border-2 border-white/50 focus-visible:ring-2 focus-visible:ring-primary" style={{backgroundColor:color.hex}}/>)}</div>}
 </div>;
}
