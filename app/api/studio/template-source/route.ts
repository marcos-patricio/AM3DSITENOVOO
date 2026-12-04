import { NextResponse } from 'next/server';
import { templateAccess } from '@/lib/studio/templates';
import { readBoundedJson } from '@/lib/request-body';
import { isUuid } from '@/lib/studio/server';
import { allowedStudioOrigin,downloadVisitorHash } from '@/lib/studio/download-security';
export async function POST(request:Request){
 if(!allowedStudioOrigin(request))return NextResponse.json({error:'Origem não autorizada.'},{status:403});
 const hash=downloadVisitorHash(request.headers);if(!hash)return NextResponse.json({error:'Prévia temporariamente indisponível.'},{status:503});
 const body=await readBoundedJson(request,4096).catch(()=>null);if(!body||!isUuid(body.versionId||''))return NextResponse.json({error:'Template inválido.'},{status:400});
 const access=await templateAccess(body.versionId);if(!access)return NextResponse.json({error:'Template não encontrado.'},{status:404});
 const{data:allowed,error:budgetError}=await access.db.rpc('studio_preview_budget',{p_hash:hash});if(budgetError||allowed!==true)return NextResponse.json({error:'Limite de prévias atingido ou serviço indisponível.'},{status:budgetError?503:429});
 const {data,error}=await access.db.storage.from(access.version.source_bucket).createSignedUrl(access.version.source_path,60);
 return NextResponse.json(error?{error:'Não foi possível abrir o arquivo de origem.'}:{signedUrl:data?.signedUrl,format:access.version.source_format,sha256:access.version.source_sha256},{status:error?503:200});
}
