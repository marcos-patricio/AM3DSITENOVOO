import { NextResponse } from 'next/server';
import { randomUUID, createHash } from 'node:crypto';
import { studioUser, userRequestAllowed } from '@/lib/studio/user';
import { readBoundedForm } from '@/lib/request-body';
import { sanitizeVectorSvg } from '@/lib/studio/project/vector';
import { preparePublicMedia } from '@/lib/media-upload';
import { isUuid } from '@/lib/studio/server';
export async function GET(request:Request){
  const auth=await studioUser();if(!auth)return NextResponse.json({error:'Entre para acessar seus arquivos.'},{status:401});
  const id=new URL(request.url).searchParams.get('id')||'';
  if(!id){
    const[assets,settings]=await Promise.all([auth.db.from('studio_user_assets').select('id,file_name,kind,size_bytes,created_at').eq('user_id',auth.user.id).order('created_at',{ascending:false}),auth.db.from('studio_settings').select('user_asset_quota_bytes').order('id').limit(1).maybeSingle()]);
    if(assets.error||settings.error)return NextResponse.json({error:'Não foi possível consultar o armazenamento.'},{status:503});
    return NextResponse.json({assets:assets.data,usedBytes:(assets.data||[]).reduce((sum,a)=>sum+Number(a.size_bytes),0),quotaBytes:settings.data?.user_asset_quota_bytes??20971520});
  }
  if(!isUuid(id))return NextResponse.json({error:'Arquivo inválido.'},{status:400});
  const {data:asset,error}=await auth.db.from('studio_user_assets').select('id,storage_path,file_name,kind').eq('id',id).eq('user_id',auth.user.id).maybeSingle();
  if(error||!asset)return NextResponse.json({error:'Arquivo não encontrado.'},{status:404});
  const {data,error:signError}=await auth.db.storage.from('studio-user-assets').createSignedUrl(asset.storage_path,60);
  return NextResponse.json(signError?{error:'Arquivo temporariamente indisponível.'}:{asset:{id:asset.id,name:asset.file_name,kind:asset.kind},signedUrl:data?.signedUrl},{status:signError?503:200});
}
export async function POST(request:Request){
  const auth=await studioUser();if(!auth)return NextResponse.json({error:'Entre para guardar seus arquivos.'},{status:401});
  if(!userRequestAllowed(request,auth.user.id,'asset',10))return NextResponse.json({error:'Aguarde antes de enviar novamente.'},{status:429});
  try{
    const form=await readBoundedForm(request,2*1024*1024+65536),file=form.get('file'),kind=form.get('kind')==='avatar'?'avatar':'svg';
    if(!(file instanceof File)||!file.size||file.size>2*1024*1024)throw new Error('Arquivo inválido ou maior que 2 MB.');
    let bytes:Uint8Array,mime:string,extension:string;
    if(kind==='svg'){bytes=new TextEncoder().encode(sanitizeVectorSvg(await file.text()));mime='image/svg+xml';extension='svg';}
    else {const media=await preparePublicMedia(file);if(media.contentType!=='image/webp')throw new Error('Use uma imagem para sua foto.');bytes=new Uint8Array(media.data);mime='image/webp';extension='webp';}
    const id=randomUUID(),storagePath=`${auth.user.id}/${id}.${extension}`,name=file.name.replace(/[\u0000-\u001f/\\]/g,'').slice(0,180);
    const {error:reserveError}=await auth.db.rpc('studio_reserve_user_asset',{p_id:id,p_user_id:auth.user.id,p_path:storagePath,p_kind:kind,p_name:name,p_size:bytes.byteLength,p_sha256:createHash('sha256').update(bytes).digest('hex')});
    if(reserveError)return NextResponse.json({error:reserveError.code==='P0001'?'Limite de armazenamento atingido. Remova arquivos que não utiliza.':'Armazenamento aguardando configuração.'},{status:reserveError.code==='P0001'?409:503});
    const {error:uploadError}=await auth.db.storage.from('studio-user-assets').upload(storagePath,bytes,{contentType:mime,upsert:false});
    if(uploadError){await auth.db.from('studio_user_assets').delete().eq('id',id).eq('user_id',auth.user.id);throw new Error('Não foi possível enviar o arquivo.');}
    return NextResponse.json({asset:{id,name,kind,size:bytes.byteLength}});
  }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Envio inválido.'},{status:400});}
}
export async function DELETE(request:Request){
  const auth=await studioUser();if(!auth)return NextResponse.json({error:'Não autorizado.'},{status:401});
  const id=new URL(request.url).searchParams.get('id')||'';if(!isUuid(id))return NextResponse.json({error:'Arquivo inválido.'},{status:400});
  const {data:asset}=await auth.db.from('studio_user_assets').select('storage_path').eq('id',id).eq('user_id',auth.user.id).maybeSingle();
  if(!asset)return NextResponse.json({error:'Arquivo não encontrado.'},{status:404});
  const {error}=await auth.db.from('studio_user_assets').delete().eq('id',id).eq('user_id',auth.user.id);
  if(error)return NextResponse.json({error:'Este arquivo está vinculado a um projeto. Remova a referência antes de excluir.'},{status:409});
  const{error:cleanupError}=await auth.db.storage.from('studio-user-assets').remove([asset.storage_path]);
  if(cleanupError)await auth.db.from('studio_storage_cleanup').upsert({bucket:'studio-user-assets',path:asset.storage_path},{onConflict:'bucket,path'});
  else await auth.db.from('studio_storage_cleanup').delete().eq('bucket','studio-user-assets').eq('path',asset.storage_path);
  return NextResponse.json({deleted:true,cleanupPending:!!cleanupError});
}
