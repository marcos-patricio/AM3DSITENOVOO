'use client';
import Link from 'next/link';
import {LogOut} from 'lucide-react';
import {supabase} from '@/lib/supabase';
import {Button,buttonVariants} from '@/components/ui/button';
export default function StudioAccountBar({user,dark=false,redirectPath='/modelos-3d'}:{user:{id:string;email:string}|null;dark?:boolean;redirectPath?:string}){
 const cls=`${buttonVariants({variant:'ghost',size:'sm'})} ${dark?'text-white/80 hover:bg-white/10':''}`;
 return <nav aria-label="Sua área no Studio" className="flex flex-wrap items-center gap-1">
  <Link href="/modelos-3d/personalizar" className={cls}>Personalizar</Link><Link href="/modelos-3d/favoritos" className={cls}>Favoritos</Link><Link href="/modelos-3d/biblioteca" className={cls}>Biblioteca</Link>
  <Link href={`/conta?next=${encodeURIComponent(redirectPath)}`} className={cls}>{user?'Minha conta':'Entrar / Criar conta'}</Link>
  {user&&<Button aria-label="Sair da conta" title={user.email} variant="ghost" size="icon" onClick={async()=>{try{sessionStorage.removeItem('am3d-studio-pending');}catch{}await supabase.auth.signOut();window.location.reload();}}><LogOut className="h-4 w-4"/></Button>}
 </nav>;
}
