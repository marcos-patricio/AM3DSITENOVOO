import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase-server';
import { isUuid } from '@/lib/studio/server';
import {sourceFingerprint} from '@/lib/studio/source-version';
export async function GET(request:Request){
 const auth=await requireAdminUser();if(!auth.authorized)return NextResponse.json({error:'Não autorizado.'},{status:401});
 const id=new URL(request.url).searchParams.get('fileId')||'';if(!isUuid(id))return NextResponse.json({error:'Arquivo inválido.'},{status:400});
 const{data:file}=await auth.supabase.from('digital_model_files').select('*').eq('id',id).maybeSingle();if(!file||!['stl','3mf'].includes(file.format)||!['digital-files','model3d-files'].includes(file.storage_bucket))return NextResponse.json({error:'Selecione um arquivo STL ou 3MF cadastrado.'},{status:404});
 const{data,error}=await auth.supabase.storage.from(file.storage_bucket).createSignedUrl(file.storage_path,60);
 return NextResponse.json(error?{error:'Não foi possível abrir o arquivo.'}:{signedUrl:data?.signedUrl,file:{id:file.id,modelId:file.model_id,name:file.file_name,format:file.format,fingerprint:sourceFingerprint(file)}},{status:error?503:200});
}
