import { Matrix4, Vector3 } from 'three';
import { getManifoldKernel, manifoldToPartMesh } from '../cad/manifoldKernel';
import { vectorizeSvg, vectorizeText } from './vector';
import { emptyBounds, expandBounds } from './importer';
import type { ImportedProject } from './importer';
import type { EditableRegion, PrintProject, ProjectEdit, ProjectPart, Vec3 } from './types';
import { validateEditPolicy, regionDefaultEdit } from './parameters';
import {designLayers} from './design';
import {validateDesignScene} from './design-policy';

export function regionFrame(region:EditableRegion){
  const n=new Vector3(...region.normal).normalize(),u=new Vector3(...region.tangent).normalize();
  if(Math.abs(n.dot(u))>.001)throw new Error('Plano editável inválido.');
  const v=new Vector3().crossVectors(n,u).normalize();
  return new Matrix4().makeBasis(u,v,n).setPosition(...region.origin);
}
function insidePolygon(x:number,y:number,polygon:Array<[number,number]>,margin:number){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [ax,ay]=polygon[i],[bx,by]=polygon[j];
    const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
    if(Math.hypot(x-ax-t*dx,y-ay-t*dy)<margin-1e-5)return false;
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
  }
  return inside;
}
export async function toSolid(part:Pick<ProjectPart,'positions'|'indices'>){
  const kernel=await getManifoldKernel();
  const mesh=new kernel.Mesh({numProp:3,vertProperties:part.positions,triVerts:part.indices});mesh.merge();
  const solid=new kernel.Manifold(mesh);
  if(solid.status()!=='NoError'){solid.delete();throw new Error('Malha aberta ou inválida. Prepare uma base limpa antes de habilitar a personalização.');}
  return solid;
}
export function validateRegion(region:EditableRegion,project:{parts:Array<{id:string}>}){
  if(!region || !region.id || region.polygon.length<3 || region.polygon.length>128 || !project.parts.some(p=>p.id===region.targetPartId))throw new Error('Região ou objeto de destino inválido.');
  const values=[...region.origin,...region.normal,...region.tangent,...region.polygon.flat(),region.marginMm,region.maxWidthMm,region.maxHeightMm,region.minFeatureMm,region.minReliefMm,region.maxReliefMm,region.minRotationDeg,region.maxRotationDeg];
  if(values.some(n=>!Number.isFinite(n))||region.marginMm<0||region.minFeatureMm<=0||region.minReliefMm<=0||region.maxReliefMm<region.minReliefMm||region.maxReliefMm>20||region.maxWidthMm<=0||region.maxHeightMm<=0)throw new Error('Limites geométricos inválidos.');
  if(Math.abs(new Vector3(...region.normal).length()-1)>.001||Math.abs(new Vector3(...region.tangent).length()-1)>.001)throw new Error('Vetores do plano devem ser unitários.');
  const all=new Set(project.parts.map(p=>p.id));
  if([...region.protectedPartIds,...region.replacePartIds].some(id=>!all.has(id))||region.replacePartIds.some(id=>region.protectedPartIds.includes(id)))throw new Error('Componentes protegidos não podem ser substituídos.');
  if(!region.modes.length||region.modes.some(mode=>!['raised','engraved','replace','color'].includes(mode)))throw new Error('Tipo de personalização inválido.');
  if(!region.fonts.length||region.fonts.length>4||!region.colors.length||region.colors.length>32||region.colors.some(color=>!/^#[a-f0-9]{6}$/i.test(color)))throw new Error('Configure pelo menos uma fonte e uma cor válidas.');
  if(region.defaults&&(typeof region.defaults.text!=='undefined'&&(typeof region.defaults.text!=='string'||region.defaults.text.length>80)))throw new Error('Texto padrão inválido.');
  if(region.defaults){
    const allowed=['mode','text','font','widthMm','heightMm','offsetX','offsetY','rotationDeg','reliefMm','color','letterSpacingMm'];
    if(Object.keys(region.defaults).some(key=>!allowed.includes(key)))throw new Error('Configuração padrão inválida.');
    for(const [key,max] of [['widthMm',region.maxWidthMm],['heightMm',region.maxHeightMm]] as const){const value=region.defaults[key];if(value!==undefined&&(!Number.isFinite(value)||value<=0||value>max))throw new Error('Dimensões padrão fora dos limites.');}
    if((region.defaults.font&&!region.fonts.includes(region.defaults.font))||(region.defaults.color&&!region.colors.includes(region.defaults.color))||(region.defaults.mode&&!region.modes.includes(region.defaults.mode)))throw new Error('Fonte, cor ou modo padrão não autorizado.');
  }
  // A convex allowed region makes vertex containment also protect all triangle edges.
  let sign=0;
  for(let i=0;i<region.polygon.length;i++){
    const a=region.polygon[i],b=region.polygon[(i+1)%region.polygon.length],c=region.polygon[(i+2)%region.polygon.length];
    const cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
    if(Math.abs(cross)>1e-8){if(sign&&Math.sign(cross)!==sign)throw new Error('Defina uma região convexa dentro da superfície segura.');sign=Math.sign(cross);}
  }
  if(!sign)throw new Error('Região sem área.');regionFrame(region);
  if(region.designer){
    if(region.designer.version!==1||!Number.isInteger(region.designer.maxElements)||region.designer.maxElements<1||region.designer.maxElements>16||region.textOnly||region.editableTarget||region.allowText!==true||region.allowSvg!==true||region.modes.length!==1||region.modes[0]!=='replace'||!region.replacePartIds.length||!region.protectedPartIds.includes(region.targetPartId)||region.minReliefMm!==region.maxReliefMm)throw Error('Contrato do Designer inválido. Mantenha a base protegida e o relevo fixo.');
    validateDesignScene(region,region.designer.initialScene);
    validateEditPolicy(region,regionDefaultEdit(region));
  }
  if(region.textOnly){
    if(region.allowText!==true||region.allowSvg!==false||region.modes.length!==1||region.modes[0]!=='replace'||region.replacePartIds.length!==1||region.fonts.length!==1||region.colors.length!==1||!region.defaults||!region.originalText||region.originalText!==region.defaults.text)throw Error('Configure a substituição de um texto original e os parâmetros fixos.');
    validateEditPolicy(region,regionDefaultEdit(region));
  }
}
export async function customizeProject(source:ImportedProject,regions:EditableRegion[],edits:ProjectEdit[]){
  let parts=[...source.project.parts];const warnings:string[]=[];
  if(edits.length>32)throw new Error('Quantidade de personalizações excedida.');
  const edited=new Set<string>();
  for(const edit of edits){
    const region=regions.find(r=>r.id===edit.regionId);if(!region)throw new Error('Região não autorizada.');validateRegion(region,source.project);
    validateEditPolicy(region,edit);
    if(edited.has(region.id))throw new Error('Use uma personalização por região.');edited.add(region.id);
    if(region.textOnly&&edit.text===region.originalText)continue;
    if(region.designer&&edit.design!.elements.every(e=>e.kind==='original')){
      const kept=new Set(edit.design!.elements.filter(e=>e.visible&&e.kind==='original').map(e=>e.kind==='original'?e.partId:''));
      parts=parts.filter(p=>!region.replacePartIds.includes(p.id)||kept.has(p.id));continue;
    }
    if(!region.modes.includes(edit.mode)||![edit.widthMm,edit.heightMm,edit.offsetX,edit.offsetY,edit.rotationDeg,edit.reliefMm,edit.letterSpacingMm].every(Number.isFinite))throw new Error('Parâmetros inválidos.');
    if(edit.widthMm<=0||edit.heightMm<=0||edit.widthMm>region.maxWidthMm||edit.heightMm>region.maxHeightMm||edit.rotationDeg<region.minRotationDeg||edit.rotationDeg>region.maxRotationDeg||edit.reliefMm<region.minReliefMm||edit.reliefMm>region.maxReliefMm||Math.abs(edit.letterSpacingMm)>10)throw new Error('Personalização fora dos limites autorizados.');
    if(!/^#[0-9a-f]{6}$/i.test(edit.color)||!region.colors.some(color=>color.toLowerCase()===edit.color.toLowerCase())||!region.fonts.includes(edit.font))throw new Error('Cor ou fonte não autorizada.');
    const target=source.project.parts.find(p=>p.id===region.targetPartId)!;
    if(edit.mode==='color'){
      if(region.protectedPartIds.includes(target.id))throw new Error('Este componente está protegido.');
      parts=parts.map(p=>p.id===target.id?{...p,color:edit.color}:p);continue;
    }
    if(edit.mode==='engraved'&&region.protectedPartIds.includes(target.id))throw new Error('A base protegida não pode receber gravação.');
    if((edit.svgContent&&region.allowSvg===false)||(!edit.svgContent&&region.allowText===false))throw new Error('Este tipo de arte não está habilitado nesta região.');
    const layers=region.designer?await designLayers(region,edit.design!,source.project.parts):edit.svgContent?.trim()?vectorizeSvg(edit.svgContent,edit.widthMm,edit.heightMm):await vectorizeText(edit.text,edit.font,edit.widthMm,edit.heightMm,edit.letterSpacingMm,edit.color);
    const kernel=await getManifoldKernel();const frame=regionFrame(region),inverse=frame.clone().invert();
    let surfaceMesh:Pick<ProjectPart,'positions'|'indices'>=target;
    const negatives=source.project.parts.filter(part=>part.subtype==='negative_part'&&part.buildIndex===target.buildIndex);
    if(negatives.length){let base=await toSolid(target);try{for(const negative of negatives){const cutter=await toSolid(negative);try{const cut=base.subtract(cutter);base.delete();base=cut;}finally{cutter.delete();}}surfaceMesh=manifoldToPartMesh(target.name,target.color,base);}finally{base.delete();}}
    const rotation=edit.rotationDeg*Math.PI/180,cos=Math.cos(rotation),sin=Math.sin(rotation);
    const transformedLayers=layers.map(layer=>layer.contours.map(loop=>loop.map(([x,y]):[number,number]=>[cos*x-sin*y+edit.offsetX,sin*x+cos*y+edit.offsetY])));
    const generated:ProjectPart[]=[];
    for(const [index,layer] of layers.entries()){
      const contours=transformedLayers[index];
      if(contours.some(loop=>loop.some(([x,y])=>!insidePolygon(x,y,region.polygon,region.marginMm))))throw new Error('Logo ou texto ultrapassa a região segura. Reduza o tamanho ou ajuste a posição.');
      let cs=kernel.CrossSection.ofPolygons(contours,'EvenOdd');
      if(cs.isEmpty()){cs.delete();throw new Error('Arte vetorial sem área imprimível.');}
      // SVG paint order: later opaque shapes cut earlier colors, so exported
      // filament parts do not occupy the same physical volume.
      for(const upperContours of transformedLayers.slice(index+1)){const upper=kernel.CrossSection.ofPolygons(upperContours,'EvenOdd');const cut=cs.subtract(upper);upper.delete();cs.delete();cs=cut;}
      if(cs.isEmpty()){cs.delete();continue;}
      if(edit.mode==='engraved'){
        const depth=edit.reliefMm+region.minFeatureMm,probe=cs.extrude(depth),shift=probe.translate([0,0,-depth]);probe.delete();
        const mappedProbe=shift.transform(frame.toArray() as Parameters<typeof shift.transform>[0]);shift.delete();
        const base=await toSolid(surfaceMesh);
        try{const supported=base.intersect(mappedProbe);try{if(mappedProbe.volume()-supported.volume()>1e-4)throw new Error('A gravação deixaria uma parede menor que o detalhe mínimo autorizado. Reduza a profundidade.');}finally{supported.delete();}}catch(error){cs.delete();throw error;}finally{mappedProbe.delete();base.delete();}
      }
      const surfaceContours:Array<Array<[number,number]>>=[];
      for(let triangle=0;triangle<surfaceMesh.indices.length;triangle+=3){
        const points=[0,1,2].map(corner=>new Vector3().fromArray(surfaceMesh.positions,surfaceMesh.indices[triangle+corner]*3).applyMatrix4(inverse));
        if(points.every(point=>Math.abs(point.z)<.02)){
          const area=(points[1].x-points[0].x)*(points[2].y-points[0].y)-(points[1].y-points[0].y)*(points[2].x-points[0].x);
          if(area>1e-10)surfaceContours.push(points.map(point=>[point.x,point.y]));
        }
      }
      const support=kernel.CrossSection.ofPolygons(surfaceContours,'NonZero');
      const unsupported=cs.subtract(support);const unsupportedArea=unsupported.area();unsupported.delete();support.delete();
      if(unsupportedArea>1e-4){cs.delete();throw new Error('A arte não está apoiada integralmente na superfície autorizada. Ajuste a região administrativa.');}
      const islands=cs.decompose();let unprintable=false;
      for(const island of islands){const core=island.offset(-region.minFeatureMm/2);if(core.isEmpty())unprintable=true;core.delete();island.delete();}
      if(unprintable){cs.delete();throw new Error(`Um detalhe isolado é menor que ${region.minFeatureMm} mm. Aumente ou simplifique a arte.`);}
      const eroded=cs.offset(-region.minFeatureMm/2);const ratio=eroded.area()/Math.max(1e-9,cs.area());eroded.delete();
      if(ratio<.005){cs.delete();throw new Error(`Detalhes menores que ${region.minFeatureMm} mm. Aumente ou simplifique a arte.`);}
      if(ratio<.3)warnings.push(`A região ${region.name} contém detalhes finos para o bico configurado. Revise no fatiador.`);
      let solid=cs.extrude(edit.reliefMm);cs.delete();
      if(edit.mode==='engraved'){const shifted=solid.translate([0,0,-edit.reliefMm]);solid.delete();solid=shifted;}
      const mapped=solid.transform(frame.toArray() as Parameters<typeof solid.transform>[0]);solid.delete();solid=mapped;
      try{
        // The entire new footprint must be supported by the administrator-selected surface.
        const raw=manifoldToPartMesh('Personalização',edit.color,solid);
        for(const previous of parts.filter(part=>part.id.startsWith('generated:'))){const other=await toSolid(previous);try{const collision=solid.intersect(other);try{if(collision.volume()>1e-4)throw new Error('Duas personalizações se sobrepõem. Afaste as artes ou ajuste as regiões.');}finally{collision.delete();}}finally{other.delete();}}
        for(const protectedId of region.protectedPartIds){
          const protectedPart=source.project.parts.find(p=>p.id===protectedId)!;
          const bound=protectedPart.bounds; const glyphBounds=emptyBounds();for(let i=0;i<raw.positions.length;i+=3)expandBounds(glyphBounds,[raw.positions[i],raw.positions[i+1],raw.positions[i+2]]);
          if(glyphBounds.max.some((v,i)=>v<=bound.min[i]+1e-5)||glyphBounds.min.some((v,i)=>v>=bound.max[i]-1e-5))continue;
          const other=await toSolid(protectedPart);try{const collision=solid.intersect(other);try{if(collision.volume()>1e-4)throw new Error('A personalização invade um componente protegido.');}finally{collision.delete();}}finally{other.delete();}
        }
        if(edit.mode==='engraved'){
          const base=await toSolid(parts.find(p=>p.id===target.id)!);try{const engraved=base.subtract(solid);try{if(engraved.status()!=='NoError'||engraved.volume()<=0)throw new Error('Gravação inválida.');const mesh=manifoldToPartMesh(target.name,target.color,engraved);parts=parts.map(p=>p.id===target.id?{...p,...mesh}:p);}finally{engraved.delete();}}finally{base.delete();}
        }else{
          const color=region.designer?layer.color:layers.length===1?edit.color:layer.color;
          if(!region.colors.some(c=>c.toLowerCase()===color.toLowerCase()))throw new Error('A arte contém uma cor fora da paleta autorizada.');
          const mesh=manifoldToPartMesh(`Arte ${region.name} ${index+1}`,color,solid),bounds=emptyBounds();for(let i=0;i<mesh.positions.length;i+=3)expandBounds(bounds,[mesh.positions[i],mesh.positions[i+1],mesh.positions[i+2]]);
          const extruder=source.project.kind==='bambu'?(source.project.settings.colors?.findIndex(c=>c.toLowerCase()===color.toLowerCase())??-1)+1:target.extruder;
          if(extruder<1)throw Error('A cor não corresponde a um filamento do projeto.');
          generated.push({...target,...mesh,id:`generated:${region.id}:${index}`,designElementId:layer.elementId,bounds,extruder,subtype:'normal_part',protected:false});
        }
      }finally{solid.delete();}
    }
    if(region.textOnly){
      if(generated.length!==1)throw Error('A substituição deve produzir um único componente de texto.');
      const original=source.project.parts.find(p=>p.id===region.replacePartIds[0]);
      if(!original||original.subtype!=='normal_part')throw Error('Componente de texto não encontrado.');
      const replacement={...original,positions:generated[0].positions,indices:generated[0].indices,normals:generated[0].normals,bounds:generated[0].bounds};
      parts=parts.map(p=>p.id===original.id?replacement:p);
    }else{
      if(edit.mode==='replace')parts=parts.filter(p=>!region.replacePartIds.includes(p.id));
      parts.push(...generated);
    }
  }
  for(const region of regions)for(const id of region.protectedPartIds){
    const original=source.project.parts.find(p=>p.id===id),current=parts.find(p=>p.id===id);
    if(!original||!current||original.positions!==current.positions||original.indices!==current.indices||original.transform!==current.transform||original.color!==current.color)throw new Error('A integridade de um componente protegido foi alterada.');
  }
  return {parts,warnings:[...new Set(warnings)]};
}
