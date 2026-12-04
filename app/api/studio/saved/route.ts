import { NextResponse } from 'next/server';
import { studioUser, userRequestAllowed } from '@/lib/studio/user';
import { isUuid } from '@/lib/studio/server';
import { readBoundedJson } from '@/lib/request-body';
export async function GET(){
  const auth=await studioUser();if(!auth)return NextResponse.json({items:[]});
  const {data,error}=await auth.db.from('studio_library_items').select('model_id,created_at,digital_models!inner(id,slug,title,cover_image_url,active,archived_demo)').eq('user_id',auth.user.id).eq('digital_models.active',true).eq('digital_models.archived_demo',false).order('created_at',{ascending:false});
  if(error)return NextResponse.json({error:'Não foi possível consultar sua biblioteca.'},{status:503});return NextResponse.json({items:data});
}
export async function POST(request:Request){
  const auth=await studioUser();if(!auth)return NextResponse.json({error:'Entre para salvar na biblioteca.'},{status:401});
  if(!userRequestAllowed(request,auth.user.id,'library'))return NextResponse.json({error:'Aguarde antes de salvar novamente.'},{status:429});
  const body=await readBoundedJson(request,4096).catch(()=>null);if(!body||!isUuid(body.modelId||''))return NextResponse.json({error:'Modelo inválido.'},{status:400});
  const {data:model}=await auth.db.from('digital_models').select('id').eq('id',body.modelId).eq('active',true).eq('archived_demo',false).eq('is_free',true).eq('price',0).maybeSingle();
  if(!model)return NextResponse.json({error:'Modelo indisponível.'},{status:404});
  const {error}=body.remove===true?await auth.db.from('studio_library_items').delete().eq('user_id',auth.user.id).eq('model_id',model.id):await auth.db.from('studio_library_items').upsert({user_id:auth.user.id,model_id:model.id},{onConflict:'user_id,model_id',ignoreDuplicates:true});
  return NextResponse.json(error?{error:'Não foi possível salvar.'}:{saved:body.remove!==true},{status:error?503:200});
}
