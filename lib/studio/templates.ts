import 'server-only';
import { createSupabaseAdminClient, createSupabaseServerClient, getAuthorizedAdminEmail } from '@/lib/supabase-server';
import { checkUserEntitlement } from '@/lib/studio/server';
import type { EditableRegion, PrintProject } from '@/lib/studio/project/types';

export interface TemplateVersion {id:string;template_id:string;revision:number;file_id:string|null;source_bucket:string;source_path:string;source_sha256:string;source_format:'stl'|'3mf';manifest:Omit<PrintProject,'parts'>&{parts:Array<Record<string,unknown>>};regions:EditableRegion[];created_at:string}
export async function templateAccess(versionId:string){
  const session=await createSupabaseServerClient(),{data:{user}}=await session.auth.getUser();
  const db=createSupabaseAdminClient();if(!db)throw new Error('Studio temporariamente indisponível.');
  const {data:version,error}=await db.from('digital_template_versions').select('*').eq('id',versionId).maybeSingle();
  if(error||!version)return null;
  const {data:template}=await db.from('digital_templates').select('id,model_id,title,active,current_version_id').eq('id',version.template_id).maybeSingle();if(!template)return null;
  const {data:model}=await db.from('digital_models').select('*').eq('id',template.model_id).maybeSingle();
  const admin=user?.email?.trim().toLowerCase()===getAuthorizedAdminEmail();
  const {data:saved}=user?await db.from('model_configurations').select('id').eq('user_id',user.id).eq('template_version_id',versionId).limit(1).maybeSingle():{data:null};
  const publicVersion=template.active&&template.current_version_id===versionId&&model?.active&&model.is_customizable&&!model.archived_demo&&await checkUserEntitlement(model,user?.id,user?.email);
  if(!admin&&!saved&&!publicVersion)return null;
  return {db,user,admin,template,model,version:version as TemplateVersion};
}
export function publicTemplateVersion(version:TemplateVersion){
  return {id:version.id,templateId:version.template_id,revision:version.revision,sourceSha256:version.source_sha256,sourceFormat:version.source_format,manifest:version.manifest,regions:version.regions,createdAt:version.created_at};
}
