'use client';
import Image from 'next/image';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { UserRound, ShieldCheck, Library, Heart, FolderOpen, Download, Camera } from 'lucide-react';
import StoreLayout from '@/components/store/StoreLayout';
import { useAuth } from '@/components/auth/AuthProvider';
import { loginWithPassword, registerAccount, sendPasswordRecovery, changePassword } from '@/lib/auth-actions';
import { safeAuthNext } from '@/lib/auth-redirect';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

function Account() {
  const query = useSearchParams();
  const { user, status, profile, refresh, refreshProfile, google, signOut } = useAuth();
  const [mode, setMode] = useState(['signup','reset','password'].includes(query.get('mode') || '') ? query.get('mode')! : 'login');
  const [email,setEmail] = useState(''), [password,setPassword] = useState(''), [name,setName] = useState('');
  const [busy,setBusy] = useState(false), [message,setMessage] = useState(''), [confirmation,setConfirmation] = useState(''), [failedAvatar,setFailedAvatar] = useState(false);
  const next = safeAuthNext(query.get('next'));
  useEffect(() => { setName(String(profile?.displayName || user?.user_metadata.display_name || user?.user_metadata.full_name || '').slice(0,100)); }, [profile?.displayName,user?.id,user?.user_metadata.display_name,user?.user_metadata.full_name]);
  useEffect(() => { setFailedAvatar(false); }, [profile?.avatarUrl]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();setBusy(true);setMessage('');
    try {
      if (mode === 'login') { await loginWithPassword(email,password);window.location.assign(next); }
      if (mode === 'signup') { const data=await registerAccount(email,password,name,next);if(data.session)window.location.assign(next);else setMessage('Confira seu e-mail para confirmar o cadastro. Verifique também a pasta de spam.'); }
      if (mode === 'reset') { await sendPasswordRecovery(email);setMessage('Se este e-mail tiver uma conta, você receberá as instruções de recuperação.'); }
      if (mode === 'password') { await changePassword(password);setPassword('');setMode('login');setMessage('Senha atualizada. As outras sessões foram encerradas.'); }
    } catch { setMessage(mode === 'login' ? 'Não foi possível entrar. Confira os dados e a confirmação do e-mail.' : 'Não foi possível concluir. Confira os dados e tente novamente.'); }
    finally { setBusy(false); }
  };
  async function patchProfile(body: unknown) {
    const response = await fetch('/api/studio/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data = await response.json();if(!response.ok)throw Error(data.error || 'Não foi possível salvar.');await refreshProfile();
  }
  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];if(!file)return;setBusy(true);
    try { const form = new FormData();form.set('file',file);form.set('kind','avatar');const r = await fetch('/api/studio/assets',{method:'POST',body:form}), data = await r.json();if(!r.ok)throw Error(data.error);await patchProfile({avatarAssetId:data.asset.id});toast.success('Foto atualizada em toda a sua conta.'); }
    catch(e){toast.error((e as Error).message);}finally{setBusy(false);event.target.value='';}
  };
  const remove = async () => {
    if(confirmation !== 'EXCLUIR MINHA CONTA')return;setBusy(true);
    try {const r=await fetch('/api/studio/profile',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation})}),d=await r.json();if(!r.ok)throw Error(d.error);await signOut();window.location.assign('/');}
    catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
  };
  const field='mt-2 h-12 w-full rounded-lg border border-gray-300 bg-white px-3 text-base text-gray-900 outline-none focus:ring-2 focus:ring-primary';
  const box='rounded-xl border border-gray-200 bg-white p-5 text-gray-900 md:p-7';
  const shortcuts=[['Minha biblioteca','/modelos-3d/biblioteca',Library],['Favoritos','/modelos-3d/favoritos',Heart],['Meus projetos','/modelos-3d/biblioteca?aba=projetos',FolderOpen],['Downloads','/modelos-3d/biblioteca?aba=downloads',Download]] as const;
  return <StoreLayout><div className="mx-auto max-w-5xl space-y-6 py-7 md:px-6 md:py-12">
    <header><p className="mb-2 text-sm font-semibold text-orange-600 max-md:text-orange-300">Sua área AM3DBR</p><h1 className="text-3xl font-semibold tracking-tight">{user ? 'Minha conta' : 'Bom ter você por aqui'}</h1><p className="mt-3 max-w-xl text-base opacity-65">{user ? 'Seu perfil, modelos e projetos em um só lugar.' : 'Uma conta para guardar suas criações e continuar de onde parou.'}</p></header>
    {query.get('error') && <p role="status" className="rounded-lg border border-current/15 p-4 text-sm">{query.get('error') === 'admin_forbidden' ? 'Esta conta não tem acesso administrativo. Sua sessão pública continua ativa.' : query.get('error') === 'oauth_cancelled' ? 'O acesso pelo Google foi cancelado. Você pode tentar novamente.' : 'Não foi possível concluir o acesso. Abra novamente o link ou tente entrar.'}</p>}
    {status === 'loading' ? <p role="status" className="py-10">Carregando sua sessão…</p> : status === 'error' ? <div className={box}><p>Não foi possível confirmar sua sessão agora.</p><Button className="mt-4" onClick={refresh}>Tentar novamente</Button></div> : user && mode !== 'password' ? <>
      <div className="grid gap-6 md:grid-cols-[280px_1fr]"><aside className={box}><div className="mb-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-gray-100">
        {profile?.avatarUrl && !failedAvatar ?  <Image unoptimized width={80} height={80} src={profile.avatarUrl} alt="Sua foto de perfil" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={()=>setFailedAvatar(true)}/> : <UserRound className="h-9 w-9 text-gray-500"/>}
        </div><h2 className="break-words text-lg font-semibold">{profile?.displayName || name || 'Sua conta'}</h2><p className="mt-2 break-all text-sm text-gray-500">{user.email}</p><p className="mt-4 text-sm text-gray-500">Conta gratuita para modelos e projetos pessoais.</p><a href="#seguranca" className="mt-5 inline-flex items-center gap-2 text-sm font-medium"><ShieldCheck className="h-4 w-4"/>Segurança da conta</a></aside>
        <section className={`${box} space-y-5`}><h2 className="text-xl font-semibold">Perfil</h2><label className="block text-sm font-medium">Nome<input className={field} value={name} maxLength={100} autoComplete="name" onChange={e=>setName(e.target.value)}/></label><Button loading={busy} onClick={async()=>{setBusy(true);try{await patchProfile({displayName:name});toast.success('Perfil atualizado.');}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}}>Salvar perfil</Button><div className="border-t border-gray-100 pt-5"><label className="flex items-center gap-2 text-sm font-medium"><Camera className="h-4 w-4"/>Alterar foto</label><input type="file" aria-label="Enviar nova foto de perfil" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={upload} className="mt-3 block max-w-full text-sm"/><p className="mt-2 text-sm text-gray-500">PNG, JPEG ou WebP, até 2 MB. Sua foto fica no armazenamento privado da conta.</p></div></section>
      </div>
      <nav aria-label="Sua biblioteca e projetos" className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">{shortcuts.map(([label,href,Icon])=><Link key={href} href={href} className={`${box} flex items-center gap-3 transition-colors hover:border-orange-300`}><Icon className="h-5 w-5 text-orange-600"/><span className="text-sm font-medium">{label}</span></Link>)}</nav>
      <section id="seguranca" className={`${box} scroll-mt-24 space-y-4`}><h2 className="text-xl font-semibold">Segurança e métodos de acesso</h2><p className="text-sm text-gray-600">Métodos vinculados: {[...new Set(user.identities?.map(i=>i.provider)||[])].map(p=>p==='google'?'Google':p==='email'?'E-mail e senha':p).join(', ') || 'Conta verificada'}.</p><p className="text-sm text-gray-600">Sua identidade é gerenciada pelo Supabase Auth. Alterar o perfil não altera permissões administrativas.</p><Button variant="outline" onClick={()=>{setMode('reset');setEmail(user.email||'');}}>Receber link para alterar a senha</Button>
        <details className="border-t border-gray-200 pt-4"><summary className="cursor-pointer text-sm font-semibold text-red-700">Excluir minha conta</summary><p className="mt-4 text-sm text-gray-600">A exclusão remove seus projetos, favoritos e arquivos pessoais. É irreversível e exige um login realizado nos últimos cinco minutos.</p><input className={field} aria-label="Digite EXCLUIR MINHA CONTA" placeholder="EXCLUIR MINHA CONTA" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/><Button className="mt-3" variant="destructive" loading={busy} disabled={confirmation!=='EXCLUIR MINHA CONTA'} onClick={remove}>Excluir permanentemente</Button></details>
      </section>
      {mode === 'reset' && <section className={box}><h2 className="mb-3 text-lg font-semibold">Recuperação de senha</h2><form onSubmit={submit}><label className="block text-sm">E-mail<input required type="email" className={field} value={email} onChange={e=>setEmail(e.target.value)}/></label><Button type="submit" loading={busy} className="mt-4">Enviar recuperação</Button></form></section>}
    </> : <section className="grid gap-6 md:grid-cols-[1fr_1fr]"><div className={`${box} space-y-4`}><h2 className="text-xl font-semibold">{mode==='signup'?'Criar conta':mode==='reset'?'Recuperar acesso':mode==='password'?'Definir nova senha':'Entrar na sua conta'}</h2>{mode!=='password'&&<><Button variant="outline" className="w-full" disabled={busy} onClick={()=>google(next).catch(e=>setMessage(e.message))}>Continuar com Google</Button><p className="text-center text-sm text-gray-400">ou use seu e-mail</p></>}
      <form onSubmit={submit} className="space-y-4">{mode==='signup'&&<label className="block text-sm font-medium">Nome<input required className={field} value={name} maxLength={100} autoComplete="name" onChange={e=>setName(e.target.value)}/></label>}{mode!=='password'&&<label className="block text-sm font-medium">E-mail<input required type="email" className={field} autoComplete="email" maxLength={120} value={email} onChange={e=>setEmail(e.target.value)}/></label>}{mode!=='reset'&&<label className="block text-sm font-medium">{mode==='password'?'Nova senha':'Senha'}<input required type="password" className={field} minLength={mode==='login'?1:12} maxLength={128} autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)}/>{mode!=='login'&&<span className="mt-2 block text-sm text-gray-500">Use pelo menos 12 caracteres.</span>}</label>}<Button type="submit" loading={busy} className="w-full">{mode==='signup'?'Criar conta gratuita':mode==='reset'?'Enviar recuperação':mode==='password'?'Atualizar senha':'Entrar'}</Button></form>
      {mode==='login'&&<button onClick={()=>setMode('reset')} className="text-sm text-gray-600 underline">Esqueci minha senha</button>}{mode!=='password'&&<p className="border-t border-gray-100 pt-4 text-sm text-gray-600">{mode==='signup'?'Já tem conta?':'Ainda não tem conta?'} <button onClick={()=>{setMode(mode==='signup'?'login':'signup');setMessage('');}} className="font-semibold text-orange-700">{mode==='signup'?'Entrar':'Criar conta'}</button></p>}
      </div><aside className="space-y-4 px-1 py-4 md:p-8"><h2 className="text-2xl font-semibold">Suas criações, sempre por perto.</h2><p className="text-base leading-relaxed opacity-65">Salve modelos favoritos, organize sua biblioteca e reabra suas personalizações. Os downloads públicos continuam gratuitos e disponíveis sem cadastro.</p><Link href="/modelos-3d" className="inline-block rounded-lg border border-current/20 px-4 py-3 text-sm font-semibold">Continuar explorando</Link></aside></section>}
    {message&&<p role="status" className="rounded-xl border border-current/20 p-4 text-sm">{message}</p>}
  </div></StoreLayout>;
}
export default function AccountPage(){return <Suspense fallback={<p role="status">Carregando sua conta…</p>}><Account/></Suspense>;}
