import { NextResponse } from 'next/server';
import { templateAccess, publicTemplateVersion } from '@/lib/studio/templates';
import { isUuid } from '@/lib/studio/server';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!isUuid(id))return NextResponse.json({error:'Template inválido.'},{status:400});
 const access=await templateAccess(id);if(!access)return NextResponse.json({error:'Template não encontrado ou ainda não publicado.'},{status:404});
 return NextResponse.json({template:{...publicTemplateVersion(access.version),...(access.admin?{fileId:access.version.file_id}:{})},title:access.template.title,model:access.model?{id:access.model.id,title:access.model.title,slug:access.model.slug}:null});
}
