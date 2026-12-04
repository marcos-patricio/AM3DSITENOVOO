'use client';
import React,{Suspense,useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type {User} from '@supabase/supabase-js';
import StoreLayout from '@/components/store/StoreLayout';
import {supabase} from '@/lib/supabase';
import {Button,buttonVariants} from '@/components/ui/button';
import {useViewport} from '@/hooks/use-viewport';
import {toast} from 'sonner';

function Account(){
  const query=useSearchParams(),{isMobile:dark}=useViewport();
  const [user,setUser]=useState<User|null>(null),[ready,setReady]=useState(false),[mode,setMode]=useState<'login'|'signup'|'reset'|'password'>(query.get('mode')==='password'?'password':'login');
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[confirmation,setConfirmation]=useState('');
  const [avatar,setAvatar]=useState('');
  useEffect(()=>{if(!user?.id)return;let active=true;fetch('/api/studio/profile').then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error);if(active)setName(data.profile?.display_name||'');if(data.profile?.avatar_asset_id){const result=await fetch(`/api/studio/assets?id=${data.profile.avatar_asset_id}`),asset=await result.json();if(result.ok&&active)setAvatar(asset.signedUrl);}}).catch(()=>{if(active)setMessage('Não foi possível carregar seu perfil. Tente novamente mais tarde.');});return()=>{active=false;};},[user]);
  const rawNext=query.get('next')||'/modelos-3d/biblioteca';
  const next=rawNext.startsWith('/')&&!rawNext.startsWith('//')&&!/[\\\u0000-\u0020]/.test(rawNext)?rawNext:'/modelos-3d/biblioteca';
  useEffect(()=>{let current=true;supabase.auth.getUser().then(({data})=>{if(current){setUser(data.user);setName(data.user?.user_metadata.display_name||data.user?.user_metadata.full_name||'');setReady(true);}});const{data}=supabase.auth.onAuthStateChange((event,session)=>{if(current)setUser(session?.user||null);if(event==='PASSWORD_RECOVERY')setMode('password');});return()=>{current=false;data.subscription.unsubscribe();};},[]);
  const callback=(path:string)=>`${window.location.origin}/auth/callback?next=${encodeURIComponent(path)}`;
  const submit=async(event:React.FormEvent)=>{event.preventDefault();setBusy(true);setMessage('');try{
    if(mode==='login'){const{error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;window.location.assign(next);}
    if(mode==='signup'){const{data,error}=await supabase.auth.signUp({email,password,options:{data:{display_name:name.trim().slice(0,100)},emailRedirectTo:callback(next)}});if(error)throw error;if(data.session)window.location.assign(next);else setMessage('Se o cadastro puder ser concluído, você receberá um e-mail de confirmação. Confira também a pasta de spam.');}
    if(mode==='reset'){const{error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:callback('/conta?mode=password')});if(error)throw error;setMessage('Se este endereço tiver uma conta, você receberá as instruções de recuperação.');}
    if(mode==='password'){const{error}=await supabase.auth.updateUser({password});if(error)throw error;await supabase.auth.signOut({scope:'others'});setPassword('');setMode('login');setMessage('Senha atualizada. Outras sessões foram encerradas.');}
  }catch{setMessage(mode==='login'?'Não foi possível entrar. Confira os dados e a confirmação do e-mail.':'Não foi possível concluir. Confira os dados ou tente mais tarde.');}finally{setBusy(false);}};
  const saveProfile=async()=>{setBusy(true);try{const response=await fetch('/api/studio/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:name})});const body=await response.json();if(!response.ok)throw new Error(body.error);toast.success('Perfil atualizado.');}catch(error){toast.error(error instanceof Error?error.message:'Não foi possível salvar.');}finally{setBusy(false);}};
  const uploadAvatar=async(event:React.ChangeEvent<HTMLInputElement>)=>{const file=event.target.files?.[0];if(!file)return;setBusy(true);try{const form=new FormData();form.set('file',file);form.set('kind','avatar');const response=await fetch('/api/studio/assets',{method:'POST',body:form}),body=await response.json();if(!response.ok)throw new Error(body.error);const result=await fetch('/api/studio/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({avatarAssetId:body.asset.id})});if(!result.ok)throw new Error('Não foi possível atualizar a foto.');toast.success('Foto atualizada.');}catch(error){toast.error(error instanceof Error?error.message:'Falha no envio.');}finally{setBusy(false);}};
  const removeAccount=async()=>{if(confirmation!=='EXCLUIR MINHA CONTA')return;setBusy(true);try{const response=await fetch('/api/studio/profile',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation})}),body=await response.json();if(!response.ok)throw new Error(body.error);await supabase.auth.signOut();window.location.assign('/');}catch(error){setMessage(error instanceof Error?error.message:'Não foi possível excluir.');}finally{setBusy(false);}};
  const field=`mt-1 h-12 w-full rounded-lg border px-3 text-base ${dark?'border-white/15 bg-[#181818] text-white':'border-gray-200 bg-white text-gray-900'}`;
  return <StoreLayout><div className={`mx-auto max-w-lg space-y-5 py-7 ${dark?'':'px-4'}`}><h1 className="text-2xl font-bold">Sua conta AM3DBR</h1><p className="text-sm opacity-65">Conta gratuita para guardar seus modelos e continuar seus projetos. Downloads públicos não exigem cadastro.</p>
    {!ready?<p role="status">Carregando sua conta…</p>:user&&mode!=='password'?<>
      <p className="break-all text-sm">{user.email}</p><label className="block text-sm">Seu nome<input className={field} value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label><Button loading={busy} onClick={saveProfile}>Salvar perfil</Button>
      {avatar&&<Image unoptimized src={avatar} alt="Sua foto de perfil" width={72} height={72} className="h-18 w-18 rounded-full object-cover"/>}
      <label className="block text-sm">Foto do perfil<input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadAvatar} disabled={busy} className="mt-2 block max-w-full text-sm"/></label>
      <div className="flex flex-wrap gap-2"><Link href="/modelos-3d/biblioteca" className={buttonVariants({variant:'outline'})}>Minha biblioteca</Link><Button variant="ghost" onClick={async()=>{await supabase.auth.signOut();setUser(null);}}>Sair da conta</Button></div>
      <details className="rounded-lg border border-current/15 p-4"><summary className="cursor-pointer font-semibold text-red-500">Excluir minha conta</summary><p className="mt-3 text-sm">Seus projetos, arquivos pessoais e favoritos serão removidos. Esta ação não pode ser desfeita. Faça login novamente antes de confirmar.</p><input className={field} aria-label="Digite EXCLUIR MINHA CONTA" placeholder="EXCLUIR MINHA CONTA" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/><Button className="mt-3" variant="destructive" loading={busy} disabled={confirmation!=='EXCLUIR MINHA CONTA'} onClick={removeAccount}>Excluir permanentemente</Button></details>
    </>:<>
      <div className="flex flex-wrap gap-2"><Button variant={mode==='login'?'tertiary':'ghost'} onClick={()=>setMode('login')}>Entrar</Button><Button variant={mode==='signup'?'tertiary':'ghost'} onClick={()=>setMode('signup')}>Criar conta</Button></div>
      <form onSubmit={submit} className="space-y-4">
        {mode==='signup'&&<label className="block text-sm">Nome<input required autoComplete="name" className={field} value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>}
        {mode!=='password'&&<label className="block text-sm">E-mail<input required type="email" autoComplete="email" className={field} value={email} maxLength={120} onChange={e=>setEmail(e.target.value)}/></label>}
        {mode!=='reset'&&<label className="block text-sm">{mode==='password'?'Nova senha':'Senha'}<input required type="password" minLength={mode==='login'?1:12} maxLength={128} autoComplete={mode==='login'?'current-password':'new-password'} className={field} value={password} onChange={e=>setPassword(e.target.value)}/>{mode!=='login'&&<span className="text-xs opacity-60">Use pelo menos 12 caracteres.</span>}</label>}
        <Button type="submit" className="w-full" loading={busy}>{mode==='login'?'Entrar':mode==='signup'?'Criar conta gratuita':mode==='reset'?'Enviar recuperação':'Atualizar senha'}</Button>
      </form>
      {mode==='login'&&<Button variant="ghost" onClick={()=>setMode('reset')}>Esqueci minha senha</Button>}
      {mode!=='password'&&<Button variant="outline" className="w-full" onClick={async()=>{const{error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback(next)}});if(error)setMessage('Não foi possível abrir o Google. Tente no navegador externo.');}}>Continuar com Google</Button>}
    </>}
    {message&&<p role="status" className="rounded-lg border border-current/20 p-4 text-sm">{message}</p>}
  </div></StoreLayout>;
}
export default function AccountPage(){return <Suspense fallback={null}><Account/></Suspense>;}
