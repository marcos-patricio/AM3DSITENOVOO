import 'server-only';
import { cache } from 'react';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';

export const digitalCommerceEnabled=cache(async()=>{
  const db=createSupabaseAdminClient()||await createSupabaseServerClient();
  const {data,error}=await db.from('studio_settings').select('digital_commerce_enabled').order('id').limit(1).maybeSingle();
  // Missing schema cannot accidentally enable commercial downloads or requests.
  return !error&&data?.digital_commerce_enabled===true;
});
