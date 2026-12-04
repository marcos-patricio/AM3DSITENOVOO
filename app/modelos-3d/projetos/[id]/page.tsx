import {notFound,redirect} from 'next/navigation';
import {studioUser} from '@/lib/studio/user';
import {isUuid} from '@/lib/studio/server';
import ProjectEditor from '@/components/studio/ProjectEditor';
import type {ModelConfiguration} from '@/lib/types';
import StudioCustomizerPageShell from '@/components/studio/StudioCustomizerPageShell';
import {isSupportedGenerator} from '@/lib/studio/cad/generators/registry';
export const metadata={title:'Seu projeto personalizado',robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{id:string}>}){
 const{id}=await params;if(!isUuid(id))notFound();const auth=await studioUser();if(!auth)redirect(`/conta?next=${encodeURIComponent(`/modelos-3d/projetos/${id}`)}`);
 const{data}=await auth.db.from('model_configurations').select('*').eq('id',id).eq('user_id',auth.user.id).maybeSingle();if(!data)notFound();
 if(!data.template_version_id){
  if(!isSupportedGenerator(data.generator_slug))notFound();
  return <StudioCustomizerPageShell generatorSlug={data.generator_slug} initialParams={data.params} user={{id:auth.user.id,email:auth.user.email||''}}/>;
 }
 return <ProjectEditor versionId={data.template_version_id} initialProject={data as ModelConfiguration} title={data.title} user={{id:auth.user.id,email:auth.user.email||''}}/>;
}
