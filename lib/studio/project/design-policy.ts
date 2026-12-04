import type { DesignScene, EditableRegion, ProjectEdit, VectorDesignElement } from './types';

export const DESIGN_SHAPES = ['rectangle','circle','star','heart','tree','smile'] as const;
const baseKeys=['id','kind','label','visible'];
const vectorKeys=[...baseKeys,'x','y','widthMm','heightMm','rotationDeg','color'];

/** The published revision, never the visitor, owns the geometric contract. */
export function validateDesignScene(region:EditableRegion,scene:DesignScene):void {
  if(!region.designer||!scene||scene.version!==1||Object.keys(scene).some(k=>!['version','elements'].includes(k))||!Array.isArray(scene.elements)||scene.elements.length>region.designer.maxElements)throw Error('Design inválido ou com elementos demais.');
  const ids=new Set<string>(),originals=new Set<string>();let svgBytes=0;
  for(const item of scene.elements){
    if(!item||typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(item.id)||ids.has(item.id)||typeof item.label!=='string'||item.label.length>80||typeof item.visible!=='boolean')throw Error('Identificação de elemento inválida.');
    ids.add(item.id);
    if(item.kind==='original'){
      if(Object.keys(item).some(k=>![...baseKeys,'partId'].includes(k))||!region.replacePartIds.includes(item.partId)||originals.has(item.partId))throw Error('Componente original não autorizado.');
      originals.add(item.partId);continue;
    }
    const extras=item.kind==='text'?['text','font']:item.kind==='shape'?['shape']:item.kind==='svg'?['svgContent']:null;
    if(!extras||Object.keys(item).some(k=>![...vectorKeys,...extras].includes(k)))throw Error('Tipo de elemento não permitido.');
    if(![item.x,item.y,item.widthMm,item.heightMm,item.rotationDeg].every(Number.isFinite)||item.widthMm<=0||item.heightMm<=0||item.widthMm>region.maxWidthMm||item.heightMm>region.maxHeightMm||Math.abs(item.x)>region.maxWidthMm||Math.abs(item.y)>region.maxHeightMm||Math.abs(item.rotationDeg)>180)throw Error(`Dimensões ou posição inválidas: ${item.label}.`);
    if(typeof item.color!=='string'||!region.colors.some(c=>c.toLowerCase()===item.color.toLowerCase()))throw Error('Escolha uma cor dos filamentos autorizados.');
    if(item.kind==='text'&&(typeof item.text!=='string'||!item.text.trim()||item.text.length>80||/[\u0000-\u001f\u007f]/.test(item.text)||!region.fonts.includes(item.font||'')))throw Error('Texto ou fonte inválidos. Use até 80 caracteres em uma linha.');
    if(item.kind==='shape'&&!DESIGN_SHAPES.includes(item.shape as typeof DESIGN_SHAPES[number]))throw Error('Forma não autorizada.');
    if(item.kind==='svg'){
      if(region.allowSvg===false||typeof item.svgContent!=='string'||!item.svgContent.trim())throw Error('SVG não autorizado.');
      svgBytes+=new TextEncoder().encode(item.svgContent).length;
      if(svgBytes>64*1024)throw Error('Simplifique os SVGs: o design aceita até 64 KB de vetores.');
    }
  }
}

export function validateDesignerEdit(region:EditableRegion,edit:ProjectEdit,expected:ProjectEdit){
  if(!edit.design||edit.svgContent||edit.assetId||Object.keys(edit).some(k=>edit[k as keyof ProjectEdit]!==undefined&&k!=='design'&&!Object.hasOwn(expected,k)))throw Error('Este modelo aceita somente elementos dentro do design autorizado.');
  for(const key of Object.keys(expected) as Array<keyof ProjectEdit>)if(key!=='design'&&edit[key]!==expected[key])throw Error('Base, relevo e orientação de impressão são protegidos.');
  validateDesignScene(region,edit.design);
}

export function designRectangle(item:VectorDesignElement):Array<[number,number]>{
  const a=item.rotationDeg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>[item.x+c*x*item.widthMm/2-s*y*item.heightMm/2,item.y+s*x*item.widthMm/2+c*y*item.heightMm/2]);
}
