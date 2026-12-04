import {Vector3} from 'three';
import type {EditableRegion,PrintProject,Vec3} from './types';
import {STUDIO_FONT_OPTIONS} from '../constants';
function hull(points:Array<[number,number]>){
 const sorted=[...new Map(points.map(point=>[point.map(v=>v.toFixed(5)).join(','),point])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(a:number[],b:number[],c:number[])=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const lower:Array<[number,number]>=[],upper:Array<[number,number]>=[];
 for(const p of sorted){while(lower.length>=2&&cross(lower[lower.length-2],lower[lower.length-1],p)<=0)lower.pop();lower.push(p);}
 for(const p of sorted.reverse()){while(upper.length>=2&&cross(upper[upper.length-2],upper[upper.length-1],p)<=0)upper.pop();upper.push(p);}
 return [...lower.slice(0,-1),...upper.slice(0,-1)];
}
export function regionFromSurface(project:PrintProject,surface:{partId:string;point:Vec3;normal:Vec3}):EditableRegion{
 const part=project.parts.find(p=>p.id===surface.partId);if(!part||part.subtype!=='normal_part')throw new Error('Escolha uma superfície de um componente positivo.');
 const normal=new Vector3(...surface.normal).normalize(),tangent=new Vector3(1,0,0);
 if(Math.abs(normal.dot(tangent))>.9)tangent.set(0,1,0);tangent.addScaledVector(normal,-normal.dot(tangent)).normalize();
 const vertical=new Vector3().crossVectors(normal,tangent).normalize(),point=new Vector3(...surface.point),center=new Vector3(...part.bounds.min).add(new Vector3(...part.bounds.max)).multiplyScalar(.5);
 center.addScaledVector(normal,point.clone().sub(center).dot(normal));
 const points:Array<[number,number]>=[];
 for(let i=0;i<part.positions.length;i+=3){const position=new Vector3().fromArray(part.positions,i);if(Math.abs(position.clone().sub(point).dot(normal))<.02){const local=position.sub(center);points.push([local.dot(tangent),local.dot(vertical)]);}}
 const polygon=hull(points);if(polygon.length<3||polygon.length>128)throw new Error('Superfície plana não identificada. Escolha outra face ou prepare uma base limpa.');
 const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1]),width=Math.max(...xs)-Math.min(...xs),height=Math.max(...ys)-Math.min(...ys);
 const feature=project.settings.nozzleMm||0,layer=project.settings.layerMm||0;
 return {id:crypto.randomUUID(),name:'Nova área de personalização',plateId:part.plateId,targetPartId:part.id,replacePartIds:[],protectedPartIds:project.parts.map(p=>p.id),origin:center.toArray() as Vec3,normal:normal.toArray() as Vec3,tangent:tangent.toArray() as Vec3,polygon,marginMm:feature,maxWidthMm:Math.max(.01,width-feature*2),maxHeightMm:Math.max(.01,height-feature*2),minFeatureMm:feature,minReliefMm:layer,maxReliefMm:layer,minRotationDeg:-180,maxRotationDeg:180,modes:['raised'],fonts:STUDIO_FONT_OPTIONS.map(font=>font.id),colors:project.settings.colors?.filter(color=>/^#[\da-f]{6}$/i.test(color))||['#000000']};
}
export function setReplacedComponents(region:EditableRegion,ids:string[],project:PrintProject):EditableRegion{
 const normal=new Vector3(...region.normal),origin=new Vector3(...region.origin),parts=project.parts.filter(p=>ids.includes(p.id));
 let min=Infinity,max=-Infinity;
 for(const part of parts)for(let i=0;i<part.positions.length;i+=3){const distance=new Vector3().fromArray(part.positions,i).sub(origin).dot(normal);min=Math.min(min,distance);max=Math.max(max,distance);}
 const relief=parts.length?Math.round((max-min)*1000)/1000:region.minReliefMm;
 return {...region,replacePartIds:ids,protectedPartIds:project.parts.filter(p=>!ids.includes(p.id)).map(p=>p.id),modes:ids.length?['replace']:['raised'],minReliefMm:relief,maxReliefMm:relief};
}
