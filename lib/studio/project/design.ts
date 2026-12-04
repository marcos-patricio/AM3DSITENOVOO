import type { EditableRegion, DesignScene, ProjectPart, DesignShape } from './types';
import { vectorizeText, vectorizeSvg, type VectorLayer } from './vector';
import { validateDesignScene } from './design-policy';

/** Original, project-owned vector primitives; no remote icons or system emoji fonts. */
export function shapeSvg(shape:DesignShape,color:string):string {
  const paths:Record<DesignShape,string>={
    rectangle:'M0 0H100V100H0Z',
    circle:'M100 50A50 50 0 1 1 0 50A50 50 0 1 1 100 50Z',
    star:Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,r=i%2?22:50;return `${i?'L':'M'}${50+r*Math.cos(a)} ${50+r*Math.sin(a)}`;}).join(' ')+'Z',
    heart:'M50 92C42 84 0 55 0 27C0 0 36 -7 50 18C64 -7 100 0 100 27C100 55 58 84 50 92Z',
    tree:'M50 0L78 30H65L88 57H72L100 88H59V100H41V88H0L28 57H12L35 30H22Z',
    smile:'M100 50A50 50 0 1 1 0 50A50 50 0 1 1 100 50ZM28 27V43H38V27ZM62 27V43H72V27ZM22 56C26 85 74 85 78 56H67C63 73 37 73 33 56Z',
  };
  if(!paths[shape]||!/^#[\da-f]{6}$/i.test(color))throw Error('Forma ou cor inválida.');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="${color}" fill-rule="evenodd" d="${paths[shape]}"/></svg>`;
}

export function projectToRegion(region:EditableRegion,x:number,y:number,z:number):[number,number,number]{
  const u=region.tangent,n=region.normal,v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]],p=[x-region.origin[0],y-region.origin[1],z-region.origin[2]];
  return [p.reduce((s,a,i)=>s+a*u[i],0),p.reduce((s,a,i)=>s+a*v[i],0),p.reduce((s,a,i)=>s+a*n[i],0)];
}

/** Top-facing triangles preserve the exact footprint, counters and gaps of the original decoration. */
export function surfaceContours(part:ProjectPart,region:EditableRegion):Array<Array<[number,number]>>{
  const result:Array<Array<[number,number]>>=[];
  for(let i=0;i<part.indices.length;i+=3){
    const points=[0,1,2].map(j=>{const k=part.indices[i+j]*3;return projectToRegion(region,part.positions[k],part.positions[k+1],part.positions[k+2]);});
    const [a,b,c]=points;
    if(points.every(p=>Math.abs(p[2]-region.minReliefMm)<.003)&&(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>1e-10)result.push(points.map(p=>[p[0],p[1]]));
  }
  return result;
}

export async function designLayers(region:EditableRegion,scene:DesignScene,parts:ProjectPart[]):Promise<VectorLayer[]>{
  validateDesignScene(region,scene);const layers:VectorLayer[]=[];let points=0;
  for(const item of scene.elements.filter(e=>e.visible)){
    try{
      if(item.kind==='original'){
        const part=parts.find(p=>p.id===item.partId);if(!part)throw Error('Decoração original não encontrada.');
        const contours=surfaceContours(part,region);if(!contours.length)throw Error('Decoração original fora do plano autorizado.');
        layers.push({color:part.color,contours,elementId:item.id});
      }else{
        let generated:VectorLayer[];
        if(item.kind==='text')generated=await vectorizeText(item.text!,item.font!,item.widthMm,item.heightMm,0,item.color);
        else generated=vectorizeSvg(item.kind==='shape'?shapeSvg(item.shape!,item.color):item.svgContent!,item.widthMm,item.heightMm);
        if(item.kind==='svg'&&new Set(generated.map(layer=>layer.color)).size>1)throw Error('Use um SVG de uma cor, sem fundo. Importe as cores como elementos separados.');
        const a=item.rotationDeg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
        for(const layer of generated)layers.push({color:item.color,elementId:item.id,contours:layer.contours.map(loop=>loop.map(([x,y]):[number,number]=>[item.x+c*x-s*y,item.y+s*x+c*y]))});
      }
      points=layers.reduce((n,l)=>n+l.contours.reduce((m,p)=>m+p.length,0),0);
      if(points>50000||layers.length>64)throw Error('Design complexo demais. Simplifique os elementos.');
    }catch(error){throw Error(`${item.label}: ${error instanceof Error?error.message:'Não foi possível gerar a geometria.'}`);}
  }
  return layers;
}
