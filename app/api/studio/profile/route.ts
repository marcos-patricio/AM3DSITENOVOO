import { NextResponse } from 'next/server';
import { studioUser,userRequestAllowed } from '@/lib/studio/user';
import { getAuthorizedAdminEmail } from '@/lib/supabase-server';
import { readBoundedJson } from '@/lib/request-body';
import { isUuid } from '@/lib/studio/server';
export async function GET(){
  const auth=await studioUser();if(!auth)return NextResponse.json({error:'Entre para ver seu perfil.'},{status:401});
  const {data,error}=await auth.db.from('studio_profiles').select('display_name,avatar_asset_id,created_at').eq('user_id',auth.user.id).maybeSingle();
  if(error)return NextResponse.json({error:'Perfil aguardando configuração do banco.'},{status:503});return NextResponse.json({profile:data,email:auth.user.email});
}
export async function PATCH(request:Request){
  const auth=await studioUser();if(!auth)return NextResponse.json({error:'Não autorizado.'},{status:401});
  if(!userRequestAllowed(request,auth.user.id,'profile'))return NextResponse.json({error:'Aguarde para salvar novamente.'},{status:429});
  const body=await readBoundedJson(request,4096).catch(()=>null);if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['displayName','avatarAssetId'].includes(key)))return NextResponse.json({error:'Perfil inválido.'},{status:400});
  const payload:Record<string,unknown>={user_id:auth.user.id,updated_at:new Date().toISOString()};
  if(body.displayName!==undefined){if(typeof body.displayName!=='string'||body.displayName.length>100)return NextResponse.json({error:'Nome inválido.'},{status:400});payload.display_name=body.displayName.trim();}
  if(body.avatarAssetId!==undefined){if(!isUuid(body.avatarAssetId||''))return NextResponse.json({error:'Foto inválida.'},{status:400});const{data}=await auth.db.from('studio_user_assets').select('id').eq('id',body.avatarAssetId).eq('user_id',auth.user.id).eq('kind','avatar').maybeSingle();if(!data)return NextResponse.json({error:'Foto não encontrada.'},{status:404});payload.avatar_asset_id=data.id;}
  const {error}=await auth.db.from('studio_profiles').upsert(payload,{onConflict:'user_id'});return NextResponse.json(error?{error:'Não foi possível salvar o perfil.'}:{saved:true},{status:error?503:200});
}
export async function DELETE(request:Request){
  const auth=await studioUser();if(!auth)return NextResponse.json({error:'Não autorizado.'},{status:401});
  if(auth.user.email?.toLowerCase()===getAuthorizedAdminEmail())return NextResponse.json({error:'A conta administrativa deve ser gerenciada separadamente para preservar o acesso à loja.'},{status:409});
  const body=await readBoundedJson(request,4096).catch(()=>null);
  if(body?.confirmation!=='EXCLUIR MINHA CONTA')return NextResponse.json({error:'Confirmação inválida.'},{status:400});
  const signedAt=Date.parse(auth.user.last_sign_in_at||'');
  if(!Number.isFinite(signedAt)||signedAt>Date.now()+30000||Date.now()-signedAt>300000)return NextResponse.json({error:'Saia e entre novamente na conta para confirmar sua identidade nos próximos cinco minutos.'},{status:403});
  const {data:assets,error:assetsError}=await auth.db.from('studio_user_assets').select('storage_path').eq('user_id',auth.user.id);
  if(assetsError)return NextResponse.json({error:'Não foi possível preparar a exclusão.'},{status:503});
  const {error}=await auth.db.auth.admin.deleteUser(auth.user.id);if(error)return NextResponse.json({error:'Não foi possível excluir a conta.'},{status:503});
  const paths=(assets||[]).map(asset=>asset.storage_path);
  if(paths.length){const{error:cleanupError}=await auth.db.storage.from('studio-user-assets').remove(paths);if(!cleanupError)await auth.db.from('studio_storage_cleanup').delete().eq('bucket','studio-user-assets').in('path',paths);}
  return NextResponse.json({deleted:true});
}
