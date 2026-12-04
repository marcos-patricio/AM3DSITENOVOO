import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { readBoundedJson } from '@/lib/request-body';
import { isUuid } from '@/lib/studio/server';
import { validateRegion } from '@/lib/studio/project/customize';
import type { EditableRegion, PrintProject } from '@/lib/studio/project/types';
import {sourceFingerprint} from '@/lib/studio/source-version';
export async function GET(){
 const auth=await requireAdminUser();if(!auth.authorized)return NextResponse.json({error:'Não autorizado.'},{status:401});
 const{data,error}=await auth.supabase.from('digital_templates').select('*,digital_models(id,title,slug),digital_template_versions!template_id(id,revision,created_at)').order('updated_at',{ascending:false});
 return NextResponse.json(error?{error:'Não foi possível consultar os templates. Confirme a migration v2.'}:{templates:data},{status:error?503:200});
}
export async function POST(request:Request){
 const auth=await requireAdminUser();if(!auth.authorized)return NextResponse.json({error:'Não autorizado.'},{status:401});
 try{
  const body=await readBoundedJson(request,512*1024);
  if(!isUuid(body.modelId||'')||!isUuid(body.fileId||'')||(body.templateId&&!isUuid(body.templateId))||!body.manifest||!Array.isArray(body.regions)||!body.regions.length||body.regions.length>32)throw new Error('Arquivo, modelo ou regiões inválidos.');
  if(typeof body.title!=='string'||!body.title.trim()||body.title.length>160||!/^[a-f0-9]{64}$/.test(body.sourceSha256||''))throw new Error('Nome ou identificação do arquivo inválida.');
  const manifest=body.manifest as PrintProject;if(!Array.isArray(manifest.parts)||manifest.parts.length>256||manifest.parts.some(part=>!part.id||part.positions||part.indices||part.normals))throw new Error('Salve apenas metadados do projeto, sem duplicar a malha.');
  if(manifest.exportFormats&&(!Array.isArray(manifest.exportFormats)||!manifest.exportFormats.length||manifest.exportFormats.length>3||manifest.exportFormats.some(format=>!['stl','3mf','zip'].includes(format))))throw new Error('Formatos de exportação inválidos.');
  for(const region of body.regions as EditableRegion[])validateRegion(region,manifest);
  const{data:file}=await auth.supabase.from('digital_model_files').select('*').eq('id',body.fileId).eq('model_id',body.modelId).maybeSingle();if(!file||!['stl','3mf'].includes(file.format))throw new Error('Arquivo de origem não encontrado neste modelo.');
  if(body.manifest.sourceFingerprint!==sourceFingerprint(file))throw new Error('O arquivo mudou desde a importação. Importe novamente.');
  if(body.publish===true&&body.previewValidated!==true)throw new Error('Teste a prévia geométrica antes de publicar.');
  const{data,error}=await auth.supabase.rpc('studio_save_template',{p_template_id:body.templateId||null,p_model_id:body.modelId,p_title:body.title.trim(),p_file_id:file.id,p_sha256:body.sourceSha256,p_manifest:manifest,p_regions:body.regions,p_publish:body.publish===true});
  return NextResponse.json(error?{error:'Não foi possível salvar o template. Reimporte se o arquivo foi substituído.'}:{template:data},{status:error?409:200});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Template inválido.'},{status:400});}
}
export async function PATCH(request:Request){
 const auth=await requireAdminUser();if(!auth.authorized)return NextResponse.json({error:'Não autorizado.'},{status:401});
 const body=await readBoundedJson(request,4096).catch(()=>null);if(!body||!isUuid(body.id||'')||typeof body.active!=='boolean')return NextResponse.json({error:'Template inválido.'},{status:400});
 const{error}=await auth.supabase.from('digital_templates').update({active:body.active,updated_at:new Date().toISOString()}).eq('id',body.id).not('current_version_id','is',null);
 return NextResponse.json(error?{error:'Não foi possível atualizar.'}:{saved:true},{status:error?503:200});
}
