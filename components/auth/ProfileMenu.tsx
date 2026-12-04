'use client';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { UserRound, ChevronDown, X, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { accountHref } from '@/lib/auth-redirect';
import { toast } from 'sonner';

export default function ProfileMenu() {
  const { user, status, profile, google, signOut, refreshProfile, refresh } = useAuth();
  const path = usePathname();
  const [open, setOpen] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => { setFailed(false); }, [profile?.avatarUrl]);
  const name = String(profile?.displayName || user?.user_metadata.full_name || user?.user_metadata.display_name || '').slice(0,100);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((v: string) => v[0]).join('').toUpperCase();
  const links = [['Minha conta','/conta'],['Minha biblioteca','/modelos-3d/biblioteca'],['Favoritos','/modelos-3d/favoritos'],['Meus projetos','/modelos-3d/biblioteca?aba=projetos'],['Histórico de downloads','/modelos-3d/biblioteca?aba=downloads'],['Configurações da conta','/conta#seguranca']];
  return <Dialog.Root open={open} onOpenChange={value => { setOpen(value); if (value && user) void refreshProfile(); }}>
    <Dialog.Trigger asChild><button type="button" aria-label={user ? 'Abrir menu do perfil' : 'Entrar ou criar conta'} className="inline-flex min-h-11 items-center gap-1.5 rounded-full p-1 text-inherit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><span className="flex h-10 w-10 overflow-hidden items-center justify-center rounded-full border border-current/15 bg-gray-100 text-gray-700 text-sm font-semibold">
      {profile?.avatarUrl && !failed ?  <Image unoptimized width={40} height={40} src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setFailed(true)} /> : initials || <UserRound aria-hidden="true" className="h-5 w-5" />}
    </span><ChevronDown aria-hidden="true" className="h-3.5 w-3.5" /></button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[80] bg-black/30 md:bg-black/10" /><Dialog.Content className="fixed inset-x-0 bottom-0 z-[90] max-h-[85dvh] overflow-y-auto rounded-t-2xl border border-gray-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-gray-900 shadow-xl md:inset-x-auto md:bottom-auto md:right-5 md:top-24 md:w-80 md:rounded-xl">
      <div className="mb-4 flex items-start justify-between gap-3"><div className="min-w-0"><Dialog.Title className="truncate text-lg font-semibold">{user ? name || 'Sua conta' : 'Sua conta AM3DBR'}</Dialog.Title><Dialog.Description className="mt-1 break-all text-sm text-gray-500">{user?.email || 'Guarde modelos e continue suas criações.'}</Dialog.Description></div><Dialog.Close className="rounded-lg p-2 focus-visible:ring-2 focus-visible:ring-primary" aria-label="Fechar menu do perfil"><X className="h-5 w-5" /></Dialog.Close></div>
      {status === 'loading' ? <p role="status" className="py-4 text-sm">Carregando sua conta…</p> : status === 'error' ? <div><p className="text-sm">Não foi possível confirmar a sessão.</p><button onClick={refresh} className="mt-3 rounded-lg border px-4 py-3 text-sm">Tentar novamente</button></div> : user ? <><nav aria-label="Sua conta" className="grid gap-1">{links.map(([title, href]) => <Link key={title} href={href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-sm hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-primary">{title}</Link>)}{profile?.isAdmin && <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-3 text-sm hover:bg-gray-100"><ShieldCheck className="h-4 w-4" />Painel administrativo</Link>}</nav><button type="button" onClick={async () => { try { await signOut(); setOpen(false); } catch (e) { toast.error((e as Error).message); } }} className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-lg border-t border-gray-100 px-3 text-sm text-red-700 hover:bg-red-50"><LogOut className="h-4 w-4" />Sair</button></> : <div className="grid gap-3"><Link href={accountHref(path)} onClick={() => setOpen(false)} className="rounded-lg bg-primary px-4 py-3 text-center text-sm font-semibold text-white">Entrar</Link><Link href={accountHref(path,'signup')} onClick={() => setOpen(false)} className="rounded-lg border border-gray-200 px-4 py-3 text-center text-sm font-semibold">Criar conta</Link><button type="button" className="rounded-lg border border-gray-200 px-4 py-3 text-sm" onClick={() => google().catch(e => toast.error(e.message))}>Continuar com Google</button></div>}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
