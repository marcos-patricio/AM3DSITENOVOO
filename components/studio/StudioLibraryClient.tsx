'use client';
import {useEffect,useState,useRef,useCallback} from 'react';
import {useSearchParams} from 'next/navigation';
import {useAuth} from '@/components/auth/AuthProvider';
import Link from 'next/link';
import {toast} from 'sonner';
import StoreLayout from '@/components/store/StoreLayout';
import {useViewport} from '@/hooks/use-viewport';
import {Button,buttonVariants} from '@/components/ui/button';

import DigitalModelCard from './DigitalModelCard';
import type {DigitalModel,ModelConfiguration} from '@/lib/types';
type Item={model_id:string;created_at:string;digital_models:{slug:string;title:string}};
type Download={id:string;format:string;created_at:string;digital_models?:{slug:string;title:string}};
type Asset={id:string;file_name:string;kind:string;size_bytes:number;created_at:string};
export default function StudioLibraryClient({initialTab}:{initialTab:'biblioteca'|'favoritos';initialUser:{id:string;email:string}|null}){
 const {user,status}=useAuth();const search=useSearchParams();const generation=useRef(0),owner=useRef(user?.id);owner.current=user?.id;
 const [loadedOwner,setLoadedOwner]=useState<string|null>(null);
 const{isMobile:dark}=useViewport(),[tab,setTab]=useState(initialTab==='favoritos'?'favoritos':'salvos'),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const[favorites,setFavorites]=useState<Array<{id:string;digital_models:DigitalModel}>>([]),[items,setItems]=useState<Item[]>([]),[projects,setProjects]=useState<ModelConfiguration[]>([]),[downloads,setDownloads]=useState<Download[]>([]),[assets,setAssets]=useState<Asset[]>([]),[usage,setUsage]=useState({usedBytes:0,quotaBytes:0}),[order,setOrder]=useState('recentes'),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{
  const version=++generation.current;
  if(owner.current!==user?.id)return;
  setLoading(true);setError('');
  if(!user){setFavorites([]);setItems([]);setProjects([]);setDownloads([]);setAssets([]);setLoadedOwner(null);setLoading(false);return;}
  try{
   const r=await fetch('/api/studio/library',{cache:'no-store'}),data=await r.json();
   if(!r.ok||data.user?.id!==user.id)throw Error(data.error||'Não foi possível confirmar sua biblioteca.');
   const responses=await Promise.all([fetch('/api/studio/saved',{cache:'no-store'}),fetch('/api/studio/projects',{cache:'no-store'}),fetch('/api/studio/assets',{cache:'no-store'})]);
   const values=await Promise.all(responses.map(r=>r.json()));
   if(responses.some(r=>!r.ok))throw Error(values.find(v=>v.error)?.error||'Biblioteca temporariamente indisponível.');
   if(version!==generation.current||owner.current!==user.id)return;
   setFavorites(data.favorites||[]);setDownloads(data.downloads||[]);setItems(values[0].items||[]);setProjects(values[1].projects||[]);setAssets(values[2].assets||[]);setUsage(values[2]);setLoadedOwner(user.id);
  }catch(e){if(version===generation.current)setError((e as Error).message);}finally{if(version===generation.current)setLoading(false);}
 },[user]);
 useEffect(()=>{const cancel=()=>{++generation.current;};if(status!=='loading')void load();return()=>cancel();},[load,status]);
 useEffect(()=>{const requested=search.get('aba');if(requested&&['salvos','favoritos','projetos','downloads','arquivos'].includes(requested))setTab(requested);},[search]);
 async function action(url:string,method:string,body?:unknown){setBusy(true);try{const response=await fetch(url,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined}),data=await response.json();if(!response.ok)throw new Error(data.error);await load();toast.success('Biblioteca atualizada.');}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 const box=`rounded-xl border p-4 ${dark?'border-white/10 bg-[#1b1b1b]':'border-gray-200 bg-white'}`;
 const ordered=[...projects].sort((a,b)=>order==='nome'?a.title.localeCompare(b.title,'pt-BR'):Date.parse(b.updated_at||b.created_at)-Date.parse(a.updated_at||a.created_at));
 return <StoreLayout><div className={`mx-auto max-w-6xl space-y-5 py-6 ${dark?'':'px-4 sm:px-6'}`}>
  <header><h1 className="text-2xl font-bold">{initialTab==='favoritos'?'Meus favoritos':'Minha biblioteca'}</h1><p className="mt-2 text-sm opacity-65">Modelos guardados, projetos editáveis e seus arquivos privados em um só lugar.</p></header>
  {error&&<div role="alert" className={`${box} text-red-500`}>{error}<Button variant="ghost" onClick={load}>Tentar novamente</Button></div>}
  {(loading||status==='loading'||(!!user&&loadedOwner!==user.id&&!error))?<p role="status">Carregando sua biblioteca…</p>:!user?<div className={box}><p className="mb-4 text-sm">Entre para sincronizar sua biblioteca. Você pode baixar e personalizar modelos públicos sem cadastro.</p><Link className={buttonVariants()} href="/conta?next=/modelos-3d/biblioteca">Entrar / Criar conta</Link></div>:loadedOwner!==user.id?<p className="text-sm opacity-65">A biblioteca não pôde ser carregada. Tente novamente acima.</p>:<>
  <nav aria-label="Seções da biblioteca" className="flex flex-wrap gap-1">{[['salvos',`Salvos (${items.length})`],['favoritos',`Favoritos (${favorites.length})`],['projetos',`Projetos (${projects.length})`],['downloads','Histórico'],['arquivos','Meus arquivos']].map(([id,label])=><Button key={id} variant={tab===id?'tertiary':'ghost'} selected={tab===id} onClick={()=>setTab(id)}>{label}</Button>)}</nav>
  {tab==='salvos'&&<div className="grid gap-3 sm:grid-cols-2">{items.length?items.map(item=><article key={item.model_id} className={box}><h2 className="font-semibold">{item.digital_models.title}</h2><div className="mt-3 flex flex-wrap gap-2"><Link className={buttonVariants({variant:'outline'})} href={`/modelos-3d/${item.digital_models.slug}`}>Abrir modelo</Link><Button variant="ghost" disabled={busy} onClick={()=>action('/api/studio/saved','POST',{modelId:item.model_id,remove:true})}>Remover da biblioteca</Button></div></article>):<p className="text-sm opacity-60">Abra um modelo e toque em “Salvar na biblioteca”.</p>}</div>}
  {tab==='favoritos'&&<div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{favorites.map(item=><DigitalModelCard key={item.id} model={{...item.digital_models,user_is_favorite:true}} dark={dark}/>)}{!favorites.length&&<p className="col-span-full text-sm opacity-60">Seus favoritos aparecerão aqui.</p>}</div>}
  {tab==='projetos'&&<><label className="block text-sm">Ordenar <select className={`ml-2 rounded-lg border p-2 ${dark?'border-white/20 bg-[#191919]':'bg-white'}`} value={order} onChange={e=>setOrder(e.target.value)}><option value="recentes">Alterados recentemente</option><option value="nome">Nome</option></select></label><div className="grid gap-3 sm:grid-cols-2">{ordered.map(project=><article key={project.id} className={box}><h2 className="font-semibold">{project.title}</h2><p className="mt-1 text-xs opacity-60">{project.template_version_id?'Template com revisão preservada':'Gerador paramétrico'} · {new Date(project.updated_at||project.created_at).toLocaleDateString('pt-BR')}</p><div className="mt-3 flex flex-wrap gap-1"><Link className={buttonVariants({variant:'outline'})} href={`/modelos-3d/projetos/${project.id}`}>Continuar editando</Link><Button variant="ghost" disabled={busy} onClick={()=>{const title=window.prompt('Nome do projeto',project.title);if(title?.trim())action('/api/studio/projects','PATCH',{id:project.id,title});}}>Renomear</Button><Button variant="ghost" disabled={busy} onClick={()=>action('/api/studio/projects','PATCH',{id:project.id,duplicate:true})}>Duplicar</Button><Button variant="ghost" disabled={busy} onClick={()=>{if(window.confirm(`Excluir o projeto “${project.title}”?`))action(`/api/studio/projects?id=${project.id}`,'DELETE');}}>Excluir</Button></div></article>)}{!projects.length&&<p className="text-sm opacity-60">Suas personalizações salvas aparecerão aqui.</p>}</div></>}
  {tab==='downloads'&&<section className="space-y-3"><p className="text-xs opacity-60">Solicitações de download; o navegador não confirma a conclusão da transferência.</p>{downloads.map(item=><article key={item.id} className={`${box} flex flex-wrap items-center justify-between gap-2`}><Link href={`/modelos-3d/${item.digital_models?.slug}`} className="font-semibold">{item.digital_models?.title||'Modelo'}</Link><span className="text-xs opacity-60">{item.format.toUpperCase()} · {new Date(item.created_at).toLocaleDateString('pt-BR')}</span></article>)}{!downloads.length&&<p className="text-sm opacity-60">Nenhuma solicitação registrada na sua conta.</p>}</section>}
  {tab==='arquivos'&&<section className="space-y-3"><p className="text-sm">{(usage.usedBytes/1048576).toFixed(2)} MB de {(usage.quotaBytes/1048576).toFixed(0)} MB usados</p><p className="text-xs opacity-60">Somente você pode acessar seus SVGs e avatares. Arquivos utilizados por um projeto não podem ser excluídos.</p>{assets.map(asset=><article key={asset.id} className={`${box} flex flex-wrap items-center justify-between gap-2`}><div className="min-w-0"><h2 className="break-all text-sm font-semibold">{asset.file_name}</h2><p className="text-xs opacity-60">{asset.kind} · {(asset.size_bytes/1024).toFixed(1)} KB</p></div><Button variant="ghost" disabled={busy} onClick={()=>{if(window.confirm('Excluir este arquivo privado?'))action(`/api/studio/assets?id=${asset.id}`,'DELETE');}}>Excluir</Button></article>)}{!assets.length&&<p className="text-sm opacity-60">Nenhum arquivo pessoal armazenado.</p>}</section>}
  </>}
 </div></StoreLayout>;
}
