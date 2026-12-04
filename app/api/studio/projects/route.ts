import { NextResponse } from 'next/server';
import { studioUser,userRequestAllowed } from '@/lib/studio/user';
import { templateAccess } from '@/lib/studio/templates';
import { isUuid } from '@/lib/studio/server';
import { readBoundedJson } from '@/lib/request-body';
import type { ProjectEdit } from '@/lib/studio/project/types';
import { validateEditPolicy } from '@/lib/studio/project/parameters';
import {sanitizeVectorSvg} from '@/lib/studio/project/vector';

export async function GET(request:Request){
 const auth=await studioUser();if(!auth)return NextResponse.json({error:'Entre para acessar seus projetos.'},{status:401});
 const id=new URL(request.url).searchParams.get('id');
 let query=auth.db.from('model_configurations').select('*').eq('user_id',auth.user.id).order('updated_at',{ascending:false}).limit(100);
 if(id){if(!isUuid(id))return NextResponse.json({error:'Projeto inválido.'},{status:400});query=query.eq('id',id);}
 const{data,error}=await query;if(error)return NextResponse.json({error:'Não foi possível consultar seus projetos.'},{status:503});
 return NextResponse.json(id?{project:data?.[0]||null}:{projects:data});
}
export async function POST(request:Request){
 const auth=await studioUser();if(!auth)return NextResponse.json({error:'Entre para salvar permanentemente. Você pode exportar sem criar conta.'},{status:401});
 if(!userRequestAllowed(request,auth.user.id,'project',20))return NextResponse.json({error:'Aguarde antes de salvar novamente.'},{status:429});
 try{
  const body=await readBoundedJson(request,128*1024);
  if(!isUuid(body.templateVersionId||'')||(body.id&&!isUuid(body.id))||typeof body.title!=='string'||!body.title.trim()||body.title.length>120||!Array.isArray(body.edits)||body.edits.length>32)throw new Error('Projeto inválido.');
  const access=await templateAccess(body.templateVersionId);if(!access)return NextResponse.json({error:'Template não disponível.'},{status:404});
  const assetIds:string[]=[];
  if(new Set(body.edits.map((edit:ProjectEdit)=>edit?.regionId)).size!==body.edits.length)throw new Error('Use uma personalização por região.');
  for(const edit of body.edits as ProjectEdit[]){
   const region=access.version.regions.find(r=>r.id===edit.regionId);
   if(region)validateEditPolicy(region,edit);
   if(region?.designer)for(const element of edit.design!.elements)if(element.kind==='svg')sanitizeVectorSvg(element.svgContent!);
   if(!region||!region.modes.includes(edit.mode)||![edit.widthMm,edit.heightMm,edit.offsetX,edit.offsetY,edit.rotationDeg,edit.reliefMm,edit.letterSpacingMm].every(Number.isFinite)||edit.widthMm<=0||edit.widthMm>region.maxWidthMm||edit.heightMm<=0||edit.heightMm>region.maxHeightMm||edit.reliefMm<region.minReliefMm||edit.reliefMm>region.maxReliefMm||edit.rotationDeg<region.minRotationDeg||edit.rotationDeg>region.maxRotationDeg||Math.abs(edit.letterSpacingMm)>10||!region.fonts.includes(edit.font)||!region.colors.some(c=>c.toLowerCase()===edit.color?.toLowerCase()))throw new Error('Parâmetros fora dos limites do template.');
   if(edit.svgContent)throw new Error('Guarde o SVG como arquivo privado antes de salvar o projeto.');
   if((edit.assetId&&region.allowSvg===false)||(!edit.assetId&&region.allowText===false&&edit.mode!=='color'))throw new Error('Tipo de arte não permitido.');
   if(edit.assetId){if(!isUuid(edit.assetId))throw new Error('Arquivo inválido.');assetIds.push(edit.assetId);}
   if(typeof edit.text!=='string'||edit.text.length>80)throw new Error('Texto inválido.');
  }
  const unique=[...new Set(assetIds)];
  if(unique.length){const{data,error}=await auth.db.from('studio_user_assets').select('id').eq('user_id',auth.user.id).eq('kind','svg').in('id',unique);if(error||data?.length!==unique.length)throw new Error('Um arquivo não pertence à sua conta.');}
  const{data,error}=await auth.db.rpc('studio_save_project',{p_id:body.id||null,p_user_id:auth.user.id,p_version_id:access.version.id,p_title:body.title.trim(),p_params:{format:1,edits:body.edits},p_asset_ids:unique});
  return NextResponse.json(error?{error:'Não foi possível salvar. O projeto pode ter atingido o limite ou ter sido removido.'}:{project:data},{status:error?409:200});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Projeto inválido.'},{status:400});}
}
export async function PATCH(request:Request){
 const auth=await studioUser();if(!auth)return NextResponse.json({error:'Não autorizado.'},{status:401});
 if(!userRequestAllowed(request,auth.user.id,'project-change',20))return NextResponse.json({error:'Aguarde antes de alterar novamente.'},{status:429});
 const body=await readBoundedJson(request,4096).catch(()=>null);if(!body||!isUuid(body.id||''))return NextResponse.json({error:'Projeto inválido.'},{status:400});
 const{data:source}=await auth.db.from('model_configurations').select('*').eq('id',body.id).eq('user_id',auth.user.id).maybeSingle();if(!source)return NextResponse.json({error:'Projeto não encontrado.'},{status:404});
 if(body.duplicate){
  const{data,error}=await auth.db.rpc('studio_duplicate_project',{p_id:source.id,p_user_id:auth.user.id});
  return NextResponse.json(error?{error:'Não foi possível duplicar.'}:{project:data},{status:error?409:200});
 }
 if(typeof body.title!=='string'||!body.title.trim()||body.title.length>120)return NextResponse.json({error:'Nome inválido.'},{status:400});
 const{error}=await auth.db.from('model_configurations').update({title:body.title.trim(),updated_at:new Date().toISOString()}).eq('id',source.id).eq('user_id',auth.user.id);
 return NextResponse.json(error?{error:'Não foi possível renomear.'}:{saved:true},{status:error?503:200});
}
export async function DELETE(request:Request){
 const auth=await studioUser();if(!auth)return NextResponse.json({error:'Não autorizado.'},{status:401});
 const id=new URL(request.url).searchParams.get('id')||'';if(!isUuid(id))return NextResponse.json({error:'Projeto inválido.'},{status:400});
 const{error}=await auth.db.from('model_configurations').delete().eq('id',id).eq('user_id',auth.user.id);return NextResponse.json(error?{error:'Não foi possível excluir.'}:{deleted:true},{status:error?503:200});
}
