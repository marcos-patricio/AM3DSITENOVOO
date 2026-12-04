import {NextResponse} from 'next/server';
import {requireAdminUser,createSupabaseAdminClient} from '@/lib/supabase-server';
export async function GET(request:Request){
 const auth=await requireAdminUser();if(!auth.authorized)return NextResponse.json({error:'Não autorizado.'},{status:401});
 const db=createSupabaseAdminClient();if(!db)return NextResponse.json({error:'Serviço de contas indisponível.'},{status:503});
 const page=Math.max(1,Math.min(10000,Number(new URL(request.url).searchParams.get('page'))||1));
 const{data,error}=await db.auth.admin.listUsers({page,perPage:50});if(error)return NextResponse.json({error:'Não foi possível consultar as contas.'},{status:503});
 const ids=data.users.map(user=>user.id);
 const[profiles,counts]=ids.length?await Promise.all([db.from('studio_profiles').select('user_id,display_name').in('user_id',ids),db.rpc('studio_admin_user_counts',{p_user_ids:ids})]):[{data:[],error:null},{data:[],error:null}];
 if(profiles.error||counts.error)return NextResponse.json({error:'Não foi possível consultar os indicadores das contas.'},{status:503});
 return NextResponse.json({page,hasMore:data.users.length===50,users:data.users.map(user=>({id:user.id,email:user.email,name:profiles.data?.find(profile=>profile.user_id===user.id)?.display_name||'',createdAt:user.created_at,lastSignIn:user.last_sign_in_at,status:user.banned_until&&Date.parse(user.banned_until)>Date.now()?'restrita':!user.email_confirmed_at?'aguardando confirmação':'ativa',counts:(counts.data as Array<{userId:string}>)?.find(count=>count.userId===user.id)||{projects:0,savedModels:0,favorites:0}}))});
}
