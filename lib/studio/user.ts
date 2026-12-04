import 'server-only';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import { checkRateLimit } from '@/lib/security';
import {downloadVisitorHash} from './download-security';

export async function studioUser(){
  const session=await createSupabaseServerClient();const {data:{user},error}=await session.auth.getUser();
  if(error||!user)return null;
  const db=createSupabaseAdminClient();if(!db)throw new Error('Serviço temporariamente indisponível.');
  return {user,db};
}
export function userRequestAllowed(request:Request,userId:string,action:string,max=30){
  return checkRateLimit(`${action}:user:${userId}`,max,60000).allowed&&checkRateLimit(`${action}:visitor:${downloadVisitorHash(request.headers)||'unknown'}`,max*3,60000).allowed;
}
