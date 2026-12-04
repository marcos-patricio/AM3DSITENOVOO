import {NextResponse} from 'next/server';
import {requireAdminUser} from '@/lib/supabase-server';
export async function GET(request:Request){
 const auth=await requireAdminUser();if(!auth.authorized)return NextResponse.json({error:'Não autorizado.'},{status:401});
 const query=new URL(request.url).searchParams,from=query.get('from')||null,to=query.get('to')||null;
 if([from,to].some(value=>value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))))||(from&&to&&from>to))return NextResponse.json({error:'Período inválido.'},{status:400});
 const[v2,downloads]=await Promise.all([auth.supabase.rpc('studio_v2_stats',{p_from:from,p_to:to}),auth.supabase.rpc('studio_stats',{p_from:from,p_to:to})]);
 if(v2.error||downloads.error)return NextResponse.json({error:'Estatísticas indisponíveis. Confirme a migration v2.'},{status:503});
 return NextResponse.json({stats:v2.data,downloads:downloads.data});
}
