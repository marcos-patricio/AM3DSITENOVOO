import {notFound} from 'next/navigation';
import {getStudioModelBySlug} from '@/lib/studio/server';
import {createSupabaseAdminClient} from '@/lib/supabase-server';
import ProjectEditor from '@/components/studio/ProjectEditor';
export const metadata={title:'Personalizar modelo 3D',robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{slug:string}>}){
 const{slug}=await params,data=await getStudioModelBySlug(slug);if(!data.model?.prepared_template_id)notFound();
 const db=createSupabaseAdminClient();if(!db)throw new Error('Studio indisponível.');
 const{data:template}=await db.from('digital_templates').select('current_version_id').eq('id',data.model.prepared_template_id).eq('active',true).maybeSingle();
 if(!template?.current_version_id)notFound();
 return <ProjectEditor versionId={template.current_version_id} user={data.user} title={data.model.title} modelHref={`/modelos-3d/${slug}`} coverImage={data.model.cover_image_url}/>;
}
