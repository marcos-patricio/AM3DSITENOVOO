import {NextResponse} from 'next/server';
import {requireAdminUser} from '@/lib/supabase-server';
export async function POST(){
 const auth=await requireAdminUser();if(!auth.authorized)return NextResponse.json({error:'Não autorizado.'},{status:401});
 const{data,error}=await auth.supabase.from('studio_storage_cleanup').select('id,bucket,path').order('created_at').limit(100);
 if(error)return NextResponse.json({error:'Fila indisponível.'},{status:503});
 let removed=0;
 for(const item of data||[]){
  if(!['studio-user-assets','digital-files','studio-images'].includes(item.bucket)||!item.path||item.path.includes('..')||item.path.startsWith('/'))continue;
  if(item.bucket==='studio-user-assets'){
   if(!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(svg|webp)$/i.test(item.path))continue;
   const{data:used,error:lookupError}=await auth.supabase.from('studio_user_assets').select('id').eq('storage_path',item.path).limit(1);if(lookupError||used?.length)continue;
  }else{
   const references=await Promise.all([auth.supabase.rpc('studio_storage_referenced',{p_bucket:item.bucket,p_path:item.path}),...['digital_model_files','digital_model_images'].map(table=>auth.supabase.from(table).select('id').eq('storage_bucket',item.bucket).eq('storage_path',item.path).limit(1))]);
   if(references.some(r=>r.error)||references[0].data===true||references.slice(1).some(r=>Array.isArray(r.data)&&r.data.length))continue;
  }
  const{error:storageError}=await auth.supabase.storage.from(item.bucket).remove([item.path]);
  if(!storageError){const{error:deleteError}=await auth.supabase.from('studio_storage_cleanup').delete().eq('id',item.id);if(!deleteError)removed++;}
 }
 return NextResponse.json({removed});
}
