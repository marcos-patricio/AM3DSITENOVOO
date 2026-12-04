import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { DOMParser, XMLSerializer, type Document } from '@xmldom/xmldom';
import { attribute, descendants, parseProjectXml } from './package';
import { loadStudioFont, commandsToContours } from '../cad/fontVector';

export interface VectorLayer { color:string; contours:Array<Array<[number,number]>>; elementId?:string }
const allowedTags=new Set(['svg','g','path','polygon','polyline','rect','circle','ellipse','line','defs','title','desc','style']);
const allowedCss=new Set(['fill','fill-rule','fill-opacity','stroke','stroke-width','opacity','display','visibility']);
export function sanitizeVectorSvg(source:string):string {
  if(!source || source.length>256*1024)throw new Error('O SVG deve ter até 256 KB.');
  const doc=parseProjectXml(source);if(doc.documentElement?.localName!=='svg')throw new Error('Arquivo SVG inválido.');
  const nodes=descendants(doc,'*');
  if(nodes.length>2048)throw new Error('O SVG possui elementos demais. Simplifique a arte.');
  const styles=new Map<string,Array<[string,string]>>();
  for(const node of Array.from(doc.getElementsByTagName('*'))){
    if(!allowedTags.has(node.localName!))throw new Error(`Elemento SVG não suportado: ${node.localName}. Converta textos, efeitos e traços em caminhos preenchidos.`);
    for(const attr of Array.from(node.attributes)){
      if(/^on/i.test(attr.name)||/href/i.test(attr.name)||/url\s*\(|javascript:|data:|expression\s*\(|@import/i.test(attr.value))throw new Error('SVG contém conteúdo ativo ou referências externas.');
      if(attr.name==='d' && attr.value.length>150000)throw new Error('Caminho SVG complexo demais.');
    }
    if(node.localName==='style'){
      const css=node.textContent||'';if(/@|url\s*\(|expression|javascript:|[<>]/i.test(css))throw new Error('Estilo SVG inseguro.');
      for(const match of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)){
        const declarations=match[2].split(';').filter(Boolean).map(p=>p.split(':').map(s=>s.trim())).filter(p=>p.length===2&&allowedCss.has(p[0])) as Array<[string,string]>;
        for(const selector of match[1].split(',').map(v=>v.trim())){if(!/^[.#][a-zA-Z_][\w-]*$/.test(selector))throw new Error('Use estilos de classe ou atributos SVG simples.');styles.set(selector,declarations);}
      }
    }
  }
  let points=0;
  for(const node of Array.from(doc.getElementsByTagName('*'))){
    const declarations=[...(styles.get('#'+attribute(node,'id'))||[]),...attribute(node,'class').split(/\s+/).flatMap(c=>styles.get('.'+c)||[])];
    for(const pair of attribute(node,'style').split(';').filter(Boolean).map(v=>v.split(':').map(x=>x.trim())))if(pair.length===2&&allowedCss.has(pair[0]))declarations.push(pair as [string,string]);
    for(const [key,value] of declarations)node.setAttribute(key,value);
    if(['opacity','fill-opacity','stroke-opacity'].some(key=>node.hasAttribute(key)&&!['1','100%'].includes(attribute(node,key))))throw new Error('Transparência SVG não é suportada em peças sólidas. Use cores planas.');
    if(node.hasAttribute('stroke')&&!['none','transparent'].includes(attribute(node,'stroke')))throw new Error('Converta traços SVG em caminhos preenchidos antes de importar.');
    if(/^(rgba|hsla)\(/i.test(attribute(node,'fill')))throw new Error('Use cores sólidas no SVG, sem transparência.');
    node.removeAttribute('style');node.removeAttribute('class');
    if(node.localName==='style')node.parentNode?.removeChild(node);
    points+=(attribute(node,'d').match(/[a-z]/ig)||[]).length;
  }
  if(points>10000)throw new Error('O SVG excede o limite de comandos vetoriais.');
  return new XMLSerializer().serializeToString(doc);
}

export function vectorizeSvg(source:string,width:number,height:number):VectorLayer[]{
  const safe=sanitizeVectorSvg(source);
  // SVGLoader normally expects a browser DOM. Workers use a restricted XML DOM;
  // only its tag query is needed because gradients/references were rejected.
  class WorkerParser extends DOMParser {
    parseFromString(...args:Parameters<DOMParser['parseFromString']>){
      const doc=super.parseFromString(...args);
      const add=(node:Document|ReturnType<Document['createElement']>)=>{Object.assign(node,{querySelectorAll:(selector:string)=>Array.from(node.getElementsByTagName('*')).filter(child=>selector.split(',').map(s=>s.trim()).includes(child.localName!))});};
      add(doc);for(const node of Array.from(doc.getElementsByTagName('*')))add(node);
      return doc;
    }
  }
  const scope=globalThis as unknown as {DOMParser?:typeof WorkerParser};const previous=scope.DOMParser;scope.DOMParser=WorkerParser;
  let parsed:ReturnType<SVGLoader['parse']>;
  try{parsed=new SVGLoader().parse(safe);}finally{if(previous)scope.DOMParser=previous;else delete scope.DOMParser;}
  const layers:VectorLayer[]=[];let pointCount=0;
  for(const path of parsed.paths){
    const style=path.userData?.style as Record<string,string>|undefined;
    if(style?.fill==='none'||style?.display==='none'||style?.visibility==='hidden')continue;
    const contours:Array<Array<[number,number]>>=[];
    for(const shape of path.toShapes()){
      const points=shape.extractPoints(48);
      for(const loop of [points.shape,...points.holes]){pointCount+=loop.length;if(pointCount>40000)throw new Error('Arte vetorial complexa demais para personalização.');if(loop.length>=3)contours.push(loop.map(p=>[p.x,-p.y]));}
    }
    if(contours.length)layers.push({color:'#'+path.color.getHexString(),contours});
  }
  return fitLayers(layers,width,height);
}
export function fitLayers(layers:VectorLayer[],width:number,height:number):VectorLayer[]{
  const points=layers.flatMap(l=>l.contours.flat());if(!points.length)throw new Error('A arte não contém caminhos preenchidos.');
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const [x,y] of points){if(!Number.isFinite(x)||!Number.isFinite(y))throw new Error('Coordenada vetorial inválida.');minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  const scale=Math.min(width/Math.max(0.001,maxX-minX),height/Math.max(0.001,maxY-minY));
  return layers.map(layer=>({...layer,contours:layer.contours.map(loop=>loop.map(([x,y]):[number,number]=>[(x-(minX+maxX)/2)*scale,(y-(minY+maxY)/2)*scale]))}));
}
export async function vectorizeText(text:string,fontId:string,width:number,height:number,spacing:number,color:string):Promise<VectorLayer[]>{
  text=text.normalize('NFC');
  if(!text.trim()||text.length>80)throw new Error('Digite entre 1 e 80 caracteres.');
  const font=await loadStudioFont(fontId);const size=100,scale=size/font.unitsPerEm;let x=0;
  const contours:Array<Array<[number,number]>>=[];
  for(let i=0;i<text.length;i++){
    const glyph=font.charToGlyph(text[i]);if(!glyph.index&&text[i].trim())throw new Error('Este caractere não está disponível na fonte do modelo. Use letras, números e acentos suportados.');if(i)x+=font.getKerningValue(font.charToGlyph(text[i-1]),glyph)*scale+spacing*size/Math.max(1,height);
    contours.push(...commandsToContours(glyph.getPath(x,0,size).commands));x+=(glyph.advanceWidth||font.unitsPerEm*.5)*scale;
  }
  return fitLayers([{color,contours}],width,height);
}
