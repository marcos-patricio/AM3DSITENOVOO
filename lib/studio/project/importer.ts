import { Matrix4, Vector3, BufferGeometry, BufferAttribute } from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import type JSZip from 'jszip';
import type { Document, Element } from '@xmldom/xmldom';
import { attribute as attr, children, descendants, openProjectPackage, packagePath, PROJECT_LIMITS, readPackageEntry, readXml, sha256 } from './package';
import type { Bounds3, PrintProject, ProjectPart, Vec3 } from './types';

export interface ImportedProject { project: PrintProject; original: Uint8Array; zip?: JSZip; documents: Map<string,Document>; sources: Map<string,{ object: Element; parent: Element; path: string; component: Element; world: number[] }> }
export const emptyBounds=():Bounds3=>({min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
export function expandBounds(bounds:Bounds3, point:Vec3) { for(let i=0;i<3;i++){if(!Number.isFinite(point[i]))throw new Error('Coordenada inválida na geometria.');bounds.min[i]=Math.min(bounds.min[i],point[i]);bounds.max[i]=Math.max(bounds.max[i],point[i]);} }
export function matrix3mf(text:string):Matrix4 {
  if(!text.trim())return new Matrix4(); const values=text.trim().split(/\s+/).map(Number);
  if(values.length!==12 || values.some(n=>!Number.isFinite(n)))throw new Error('Matriz 3MF inválida.');
  const m=new Matrix4().set(values[0],values[3],values[6],values[9],values[1],values[4],values[7],values[10],values[2],values[5],values[8],values[11],0,0,0,1);
  if(Math.abs(m.determinant())<1e-12)throw new Error('Transformação singular no projeto.'); return m;
}
export function partGeometry(part:Pick<ProjectPart,'positions'|'indices'>) { const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(part.positions,3));g.setIndex(new BufferAttribute(part.indices,1));g.computeVertexNormals();return g; }
function metadata(node:Element) { return Object.fromEntries(children(node,'metadata').filter(m=>attr(m,'key')).map(m=>[attr(m,'key'),attr(m,'value')||m.textContent||''])); }
const units:Record<string,number>={micron:0.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000};

export async function importPrintProject(bytes:Uint8Array,format:'stl'|'3mf'):Promise<ImportedProject> {
  if(bytes.length>PROJECT_LIMITS.file)throw new Error('O limite é 50 MB. Baixe o original para abrir no fatiador.');
  const documents=new Map<string,Document>(),sources:ImportedProject['sources']=new Map();
  const project:PrintProject={kind:format,sourceSha256:await sha256(bytes),parts:[],plates:[],bounds:emptyBounds(),warnings:[],entries:[],settings:{pauses:[]}};
  if(format==='stl'){
    const buffer=new Uint8Array(bytes).buffer;
    const binary=bytes.length>=84 && 84+new DataView(buffer).getUint32(80,true)*50===bytes.length;
    if(!binary && !/^\s*solid(?:\s|$)/i.test(new TextDecoder().decode(bytes.subarray(0,128))))throw new Error('STL inválido.');
    if(binary && (bytes.length-84)/50>PROJECT_LIMITS.triangles)throw new Error('Malha complexa demais para o editor no navegador.');
    const geometry=new STLLoader().parse(buffer);const position=geometry.getAttribute('position');
    if(position.count/3>PROJECT_LIMITS.triangles)throw new Error('Malha complexa demais.');
    const positions=new Float32Array(position.array),indices=new Uint32Array(position.count);for(let i=0;i<indices.length;i++)indices[i]=i;
    for(let i=0;i<positions.length;i+=3)expandBounds(project.bounds,[positions[i],positions[i+1],positions[i+2]]);
    project.parts.push({id:'stl:0',name:'Malha STL',sourcePath:'',objectId:'0',buildIndex:0,plateId:'1',transform:new Matrix4().toArray(),subtype:'normal_part',extruder:1,color:'#f97316',positions,indices,normals:new Float32Array(geometry.getAttribute('normal').array),bounds:project.bounds});geometry.dispose();
    project.plates=[{id:'1',name:'Geometria STL — sem configuração de impressora',buildIndices:[0]}];
    project.warnings.push('STL não informa unidade ou impressora. Coordenadas interpretadas em milímetros; confirme a escala antes de imprimir.');
    return {project,original:bytes,documents,sources};
  }
  const zip=await openProjectPackage(bytes);project.entries=Object.keys(zip.files).filter(name=>!zip.files[name].dir);
  const relationships=zip.file('_rels/.rels') ? await readXml(zip,'_rels/.rels') : null;
  const rootRelationship=relationships && descendants(relationships,'Relationship').find(r=>attr(r,'Type').endsWith('/3dmodel'));
  const rootPath=rootRelationship ? packagePath(attr(rootRelationship,'Target')) : '3D/3dmodel.model';
  const getDocument=async(path:string)=>{if(!documents.has(path))documents.set(path,await readXml(zip,path));return documents.get(path)!;};
  const root=await getDocument(rootPath);
  const settingsDocument=zip.file('Metadata/model_settings.config') ? await readXml(zip,'Metadata/model_settings.config') : null;
  if(settingsDocument)documents.set('Metadata/model_settings.config',settingsDocument);
  let settings:Record<string,unknown>={};
  if(zip.file('Metadata/project_settings.config')){const raw=await readPackageEntry(zip,'Metadata/project_settings.config',4*1024*1024); settings=JSON.parse(new TextDecoder().decode(raw)); if(!settings||typeof settings!=='object'||Array.isArray(settings))throw new Error('Configurações de projeto inválidas.');project.kind='bambu';}
  const number=(key:string)=>{const raw=settings[key];const n=Number(Array.isArray(raw)?raw[0]:raw);return Number.isFinite(n)&&n>0?n:undefined;};
  project.settings={nozzleMm:number('nozzle_diameter'),layerMm:number('layer_height'),walls:number('wall_loops'),infill:typeof settings.sparse_infill_density==='string'?settings.sparse_infill_density:undefined,supports:settings.enable_support===undefined?undefined:String(settings.enable_support)==='1',colors:Array.isArray(settings.filament_colour)?settings.filament_colour.map(String):undefined,material:Array.isArray(settings.filament_type)?settings.filament_type.map(String):undefined,pauses:[]};
  if(typeof settings.printer_model==='string' && Array.isArray(settings.printable_area)){
    const bed=settings.printable_area.map(p=>String(p).split('x').map(Number)).filter(p=>p.length===2&&p.every(Number.isFinite)) as Array<[number,number]>;
    if(bed.length>=3)project.printer={name:settings.printer_model,bed,height:number('printable_height')};
  }
  if(zip.file('Metadata/custom_gcode_per_layer.xml')){
    const pause=await readXml(zip,'Metadata/custom_gcode_per_layer.xml');
    for(const plate of descendants(pause,'plate'))for(const layer of children(plate,'layer')){
      const z=Number(attr(layer,'top_z'));if(Number.isFinite(z))project.settings.pauses.push({plate:attr(children(plate,'plate_info')[0]||plate,'id')||'1',z,command:attr(layer,'gcode')});
    }
  }
  const objectSettings=new Map(settingsDocument ? descendants(settingsDocument,'object').map(o=>[attr(o,'id'),o]) : []);
  const buildNode=descendants(root,'build')[0];if(!buildNode)throw new Error('Projeto sem lista de impressão.');
  const build=children(buildNode,'item');if(build.length>256)throw new Error('Quantidade de instâncias excedida.');
  if(settingsDocument)for(const plate of descendants(settingsDocument,'plate')){
    const m=metadata(plate);const indices=children(plate,'model_instance').map(instance=>{const im=metadata(instance);const matches=build.map((b,i)=>({b,i})).filter(({b})=>attr(b,'objectid')===im.object_id);return matches[Number(im.instance_id)||0]?.i;}).filter((i):i is number=>i!==undefined);
    project.plates.push({id:m.plater_id||String(project.plates.length+1),name:m.plater_name||`Placa ${project.plates.length+1}`,buildIndices:indices});
  }
  if(!project.plates.length)project.plates.push({id:'1',name:project.printer?.name ? 'Placa 1' : 'Sem perfil de impressora',buildIndices:build.map((_,i)=>i)});
  let triangles=0,vertices=0;
  async function visit(path:string,objectId:string,world:Matrix4,buildIndex:number,chain:string[],parent:Element,component:Element,rootObjectId:string,stack:Set<string>){
    const key=`${path}#${objectId}`;if(stack.has(key)||stack.size>=PROJECT_LIMITS.depth)throw new Error('Ciclo ou profundidade excessiva em componentes.');
    const nextStack=new Set(stack).add(key),document=await getDocument(path),model=document.documentElement!;
    const resource=children(model,'resources')[0];const object=resource&&children(resource,'object').find(o=>attr(o,'id')===objectId);if(!object)throw new Error(`Objeto ausente: ${key}`);
    const unit=units[attr(model,'unit')||'millimeter'];if(!unit)throw new Error('Unidade 3MF não suportada.');
    const mesh=children(object,'mesh')[0];
    if(mesh){
      const vv=children(children(mesh,'vertices')[0],'vertex'),tt=children(children(mesh,'triangles')[0],'triangle');
      vertices+=vv.length;triangles+=tt.length;if(vertices>PROJECT_LIMITS.vertices||triangles>PROJECT_LIMITS.triangles)throw new Error('Projeto pesado demais para este editor. O arquivo original permanece disponível.');
      const positions=new Float32Array(vv.length*3),indices=new Uint32Array(tt.length*3),bounds=emptyBounds();
      for(let i=0;i<vv.length;i++){
        if(['x','y','z'].some(key=>!attr(vv[i],key).trim()))throw new Error('Vértice incompleto na geometria.');
        const p=new Vector3(Number(attr(vv[i],'x'))*unit,Number(attr(vv[i],'y'))*unit,Number(attr(vv[i],'z'))*unit).applyMatrix4(world);
        if(p.length()>1_000_000)throw new Error('Dimensões fora dos limites do editor.');
        positions.set([p.x,p.y,p.z],i*3);expandBounds(bounds,[p.x,p.y,p.z]);expandBounds(project.bounds,[p.x,p.y,p.z]);
      }
      for(let i=0;i<tt.length;i++){
        if(['v1','v2','v3'].some(key=>!attr(tt[i],key).trim()))throw new Error('Triângulo incompleto na geometria.');
        const face=['v1','v2','v3'].map(k=>Number(attr(tt[i],k)));
        if(face.some(v=>!Number.isInteger(v)||v<0||v>=vv.length)||new Set(face).size<3)throw new Error('Triângulo inválido na geometria.');
        if(world.determinant()<0)[face[1],face[2]]=[face[2],face[1]];indices.set(face,i*3);
      }
      const os=objectSettings.get(rootObjectId);const ps=os&&children(os,'part').find(part=>attr(part,'id')===objectId);const m=ps?metadata(ps):{};
      const subtype=attr(ps||object,'subtype')|| (attr(object,'type')==='other'?'modifier':'normal_part');
      const kind:ProjectPart['subtype']=subtype==='negative_part'?'negative_part':subtype==='normal_part'?'normal_part':/support/.test(subtype)?'support':'modifier';
      const extruder=Number(m.extruder|| (os?metadata(os).extruder:'1'))||1;
      let color=project.settings.colors?.[extruder-1]||'#f97316';
      const pid=attr(object,'pid'),pindex=Number(attr(object,'pindex')||0);
      const base=resource&&children(resource,'basematerials').find(b=>attr(b,'id')===pid);
      if(base){color=attr(children(base,'base')[pindex]||base,'displaycolor').slice(0,7)||color;}
      const g=partGeometry({positions,indices});const id=`${buildIndex}:${chain.join('/')}:${key}`;
      project.parts.push({id,name:m.name||attr(object,'name')||`Objeto ${objectId}`,sourcePath:path,objectId,buildIndex,plateId:project.plates.find(p=>p.buildIndices.includes(buildIndex))?.id||'1',transform:world.toArray(),subtype:kind,extruder,color,positions,indices,normals:new Float32Array(g.getAttribute('normal').array),bounds});g.dispose();
      sources.set(id,{object,parent,path,component,world:world.toArray()});
      if(descendants(mesh,'triangle').some(t=>attr(t,'paint_color')||attr(t,'p2')||attr(t,'p3')))project.warnings.push('Pintura por triângulo é preservada no original; a prévia mostra a cor principal e a edição substitui a arte somente no componente autorizado.');
    }
    const components=children(object,'components')[0];
    if(components)for(const [index,child] of children(components,'component').entries()){
      const childPath=attr(child,'p:path') ? packagePath(attr(child,'p:path'),path) : path;
      const transform=matrix3mf(attr(child,'transform'));
      transform.elements[12]*=unit;transform.elements[13]*=unit;transform.elements[14]*=unit;
      await visit(childPath,attr(child,'objectid'),world.clone().multiply(transform),buildIndex,[...chain,String(index)],object,child,rootObjectId,nextStack);
    }
  }
  const rootUnit=units[attr(root.documentElement!,'unit')||'millimeter'];if(!rootUnit)throw new Error('Unidade inválida.');
  for(let index=0;index<build.length;index++){
    const item=build[index];if(attr(item,'printable')==='0')continue;
    const transform=matrix3mf(attr(item,'transform'));for(const i of [12,13,14])transform.elements[i]*=rootUnit;
    await visit(rootPath,attr(item,'objectid'),transform,index,[],buildNode,item,attr(item,'objectid'),new Set());
  }
  if(!project.parts.length)throw new Error('O projeto não contém malhas imprimíveis.');
  project.bounds=emptyBounds();for(const part of project.parts.filter(p=>p.subtype==='normal_part')){expandBounds(project.bounds,part.bounds.min);expandBounds(project.bounds,part.bounds.max);}
  if(!project.printer)project.warnings.push('O arquivo não informa dimensões confiáveis da impressora. A grade é apenas uma referência em milímetros.');
  project.warnings=[...new Set(project.warnings)];
  return {project,original:bytes,zip,documents,sources};
}
