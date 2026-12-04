import {NextResponse} from 'next/server';
import {createSupabaseAdminClient,createSupabaseServerClient} from '@/lib/supabase-server';
import {readBoundedJson} from '@/lib/request-body';
import {allowedStudioOrigin,downloadVisitorHash} from '@/lib/studio/download-security';
import {checkRateLimit} from '@/lib/security';
import {isUuid} from '@/lib/studio/server';
import {templateAccess} from '@/lib/studio/templates';
import {createHash} from 'node:crypto';
export async function POST(request:Request){
 if(!allowedStudioOrigin(request))return NextResponse.json({error:'Origem inválida.'},{status:403});
 const hash=downloadVisitorHash(request.headers),db=createSupabaseAdminClient();if(!hash||!db)return NextResponse.json({error:'Estatísticas indisponíveis.'},{status:503});
 if(!checkRateLimit(`studio-event:${hash}`,30,60000).allowed)return NextResponse.json({error:'Limite atingido.'},{status:429});
 const body=await readBoundedJson(request,4096).catch(()=>null);
 if(!body||!isUuid(body.id||'')||!['preview','customization','export_original','export_stl','export_3mf','export_zip'].includes(body.type))return NextResponse.json({error:'Evento inválido.'},{status:400});
 const session=await createSupabaseServerClient(),{data:{user}}=await session.auth.getUser();let modelId:string|null=null,versionId:string|null=null;
 if(body.versionId){if(!isUuid(body.versionId))return NextResponse.json({error:'Versão inválida.'},{status:400});const access=await templateAccess(body.versionId);if(!access)return NextResponse.json({error:'Versão indisponível.'},{status:404});modelId=access.template.model_id;versionId=access.version.id;}
 else if(body.modelId&&isUuid(body.modelId)){const{data}=await db.from('digital_models').select('id').eq('id',body.modelId).eq('active',true).eq('archived_demo',false).eq('is_free',true).eq('price',0).maybeSingle();if(!data)return NextResponse.json({error:'Modelo indisponível.'},{status:404});modelId=data.id;}
 else return NextResponse.json({error:'Origem do evento não informada.'},{status:400});
 const{data:budget,error:budgetError}=await db.rpc('studio_preview_budget',{p_hash:createHash('sha256').update(`studio-events:${hash}`).digest('hex')});
 if(budgetError||budget!==true)return NextResponse.json({error:'Limite de estatísticas atingido ou serviço indisponível.'},{status:budgetError?503:429});
 const{error}=await db.from('studio_usage_events').upsert({id:body.id,user_id:user?.id||null,model_id:modelId,template_version_id:versionId,event_type:body.type,visitor_hash:hash},{onConflict:'id',ignoreDuplicates:true});
 return NextResponse.json(error?{error:'Não foi possível registrar a estatística.'}:{recorded:true},{status:error?503:200});
}
