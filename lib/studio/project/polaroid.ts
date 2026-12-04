import type { EditableRegion, PrintProject } from './types';
import { validateRegion } from './customize';

/** Measures the actual imported version; object numbers alone are never identifiers. */
export function polaroidTextRegion(project: PrintProject): EditableRegion {
  const texts=project.parts.filter(p=>p.subtype==='normal_part'&&p.name==='Feliz_Natal_vermelho');
  if(texts.length!==1)throw Error('Esta origem não possui o componente separado Feliz_Natal_vermelho. A árvore não recebe uma região de texto automaticamente.');
  const text=texts[0],bases=project.parts.filter(p=>p.name==='Moldura_branca_1'&&p.subtype==='normal_part'&&p.buildIndex===text.buildIndex);
  if(bases.length!==1||text.extruder<1)throw Error('Moldura ou canal de filamento não identificado.');
  const base=bases[0],width=text.bounds.max[0]-text.bounds.min[0],height=text.bounds.max[1]-text.bounds.min[1],relief=text.bounds.max[2]-text.bounds.min[2];
  if(Math.abs(text.bounds.min[2]-base.bounds.max[2])>.002||relief<.19||relief>.81||width<10||height<2)throw Error('O texto não está apoiado no plano esperado. Prepare a região manualmente.');
  if(text.transform.some((v,i)=>i<12&&Math.abs(v-([0,5,10].includes(i)?1:0))>1e-6))throw Error('Orientação do texto diferente da origem validada.');
  const margin=.4,x=(text.bounds.min[0]+text.bounds.max[0])/2,y=(text.bounds.min[1]+text.bounds.max[1])/2;
  const region:EditableRegion={id:'polaroid-texto',name:'Texto da moldura',textOnly:true,originalText:'Feliz Natal',allowText:true,allowSvg:false,
    plateId:text.plateId,targetPartId:base.id,replacePartIds:[text.id],protectedPartIds:project.parts.filter(p=>p.id!==text.id).map(p=>p.id),
    origin:[x,y,base.bounds.max[2]],normal:[0,0,1],tangent:[1,0,0],polygon:[[-width/2-margin,-height/2-margin],[width/2+margin,-height/2-margin],[width/2+margin,height/2+margin],[-width/2-margin,height/2+margin]],
    marginMm:margin,maxWidthMm:width,maxHeightMm:height,minFeatureMm:.4,minReliefMm:relief,maxReliefMm:relief,minRotationDeg:0,maxRotationDeg:0,modes:['replace'],fonts:['DejaVuSans-Bold'],colors:[text.color],
    defaults:{mode:'replace',text:'Feliz Natal',font:'DejaVuSans-Bold',widthMm:width,heightMm:height,offsetX:0,offsetY:0,rotationDeg:0,reliefMm:relief,color:text.color,letterSpacingMm:0}};
  validateRegion(region,project);return region;
}

/** Separate opt-in revision: the text-only contract and its saved projects stay unchanged. */
export function polaroidDesignerRegion(project:PrintProject):EditableRegion {
  const textRegion=polaroidTextRegion(project),base=project.parts.find(p=>p.id===textRegion.targetPartId)!;
  const stars=project.parts.filter(p=>p.buildIndex===base.buildIndex&&p.subtype==='normal_part'&&p.name==='Duas_estrelas_verdes');
  if(stars.length!==1||Math.abs(base.bounds.max[0]-base.bounds.min[0]-100.9)>.01||Math.abs(base.bounds.max[1]-base.bounds.min[1]-120)>.01)throw Error('Prepare este modelo manualmente: origem diferente do Polaroid validado.');
  const replacePartIds=[...textRegion.replacePartIds,stars[0].id];
  const region:EditableRegion={...textRegion,id:'polaroid-design',name:'Design da faixa inferior',textOnly:false,originalText:undefined,allowSvg:true,
    replacePartIds,protectedPartIds:project.parts.filter(p=>!replacePartIds.includes(p.id)).map(p=>p.id),
    polygon:[[-42,-6],[42,-6],[42,6],[-42,6]],maxWidthMm:83.2,maxHeightMm:11.2,
    fonts:['DejaVuSans-Bold','DejaVuSerif-Bold'],colors:[...new Set(project.settings.colors||[])],
    defaults:{mode:'replace',text:'',font:'DejaVuSans-Bold',widthMm:83.2,heightMm:11.2,offsetX:0,offsetY:0,rotationDeg:0,reliefMm:textRegion.minReliefMm,color:textRegion.colors[0],letterSpacingMm:0},
    designer:{version:1,maxElements:16,initialScene:{version:1,elements:[{id:'original-text',kind:'original',label:'Feliz Natal original',partId:replacePartIds[0],visible:true},{id:'original-stars',kind:'original',label:'Estrelas originais',partId:stars[0].id,visible:true}]}}};
  validateRegion(region,project);return region;
}
