'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import StoreLayout from '@/components/store/StoreLayout';
import BrandLogo from '@/components/brand/BrandLogo';
import { Button } from '@/components/ui/button';

export default function AdminLogin() {
  const { status, profile, user, google } = useAuth();
  const router=useRouter(); const [error,setError]=useState('');
  useEffect(()=>{if(profile?.isAdmin)router.replace('/admin');},[profile?.isAdmin,router]);
  return <StoreLayout><section className="mx-auto my-12 max-w-md space-y-5 rounded-xl border border-gray-200 bg-white p-7 text-gray-900"><BrandLogo size="admin"/><h1 className="text-2xl font-semibold">Acesso administrativo</h1><p className="text-base text-gray-600">Entre com a conta Google autorizada da AM3DBR.</p>{status==='loading'?<p role="status">Confirmando sessão…</p>:<Button className="w-full" onClick={()=>google('/admin').catch(e=>setError(e.message))}>Continuar com Google</Button>}{user&&!profile?.isAdmin&&<p className="text-sm text-gray-600">Sua conta pública continua conectada. O painel exige autorização administrativa.</p>}{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}<Link href="/conta" className="inline-block text-sm underline">Voltar para minha conta</Link></section></StoreLayout>;
}
