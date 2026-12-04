'use client';
import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal, Box, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import StoreLayout from '@/components/store/StoreLayout';
import { useViewport } from '@/hooks/use-viewport';
import { Button } from '@/components/ui/button';
import DigitalModelCard from './DigitalModelCard';
import { useAuth } from '@/components/auth/AuthProvider';
import type { DigitalCategory, DigitalCollection, DigitalLicense, DigitalModel, ModelGeneratorRecord, StudioSettings } from '@/lib/types';

interface Props { initialModels:DigitalModel[];categories:DigitalCategory[];collections:DigitalCollection[];licenses:DigitalLicense[];generators:ModelGeneratorRecord[];settings:StudioSettings;user:{id:string;email:string}|null }
type Filters={q:string;category:string;collection:string;sort:string;custom:boolean;preview:boolean;mine:boolean;page:number};
const fold=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const defaults:Filters={q:'',category:'',collection:'',sort:'recentes',custom:false,preview:false,mine:false,page:1};
export default function StudioCatalogClient({initialModels,categories,collections,generators}:Props){
  const {user}=useAuth();
  const {isMobile:dark}=useViewport();const search=useSearchParams();const [models,setModels]=useState(initialModels);
  const [filters,setFilters]=useState<Filters>(()=>({q:search.get('q')||'',category:search.get('categoria')||'',collection:search.get('colecao')||'',sort:search.get('ordem')||'recentes',custom:search.get('personalizaveis')==='1',preview:search.get('previa')==='1',mine:search.get('favoritos')==='1',page:Math.max(1,Math.min(1000,Number(search.get('pagina'))||1))}));
  const [showFilters,setShowFilters]=useState(false);
  const update=(change:Partial<Filters>)=>{
    const next={...filters,page:1,...change};setFilters(next);const query=new URLSearchParams();
    if(next.q)query.set('q',next.q);if(next.category)query.set('categoria',next.category);if(next.collection)query.set('colecao',next.collection);if(next.sort!=='recentes')query.set('ordem',next.sort);
    if(next.custom)query.set('personalizaveis','1');if(next.preview)query.set('previa','1');if(next.mine)query.set('favoritos','1');if(next.page>1)query.set('pagina',String(next.page));
    window.history.replaceState(window.history.state,'',`/modelos-3d${query.size?'?'+query.toString():''}`);
  };
  const filtered=useMemo(()=>{
    const q=fold(filters.q.trim());const list=models.filter(m=>(!filters.category||m.digital_categories?.slug===filters.category)&&(!filters.collection||m.digital_collections?.slug===filters.collection)&&(!filters.custom||m.is_customizable)&&(!filters.preview||m.digital_model_files?.some(f=>f.format!=='zip'))&&(!filters.mine||m.user_is_favorite)&&(!q||fold(`${m.title} ${m.description} ${m.tags.join(' ')}`).includes(q)));
    return list.sort((a,b)=>filters.sort==='downloads'?b.downloads_count-a.downloads_count:filters.sort==='favoritos'?b.favorites_count-a.favorites_count:filters.sort==='populares'?(b.downloads_count+b.favorites_count)-(a.downloads_count+a.favorites_count):Date.parse(b.created_at||'')-Date.parse(a.created_at||''));
  },[models,filters]);
  const pages=Math.max(1,Math.ceil(filtered.length/24)),page=Math.min(filters.page,pages),shown=filtered.slice((page-1)*24,page*24);
  const favorite=async(modelId:string)=>{
    if(!user){toast.info('Entre para guardar favoritos. Os downloads são livres.');return;}
    try{const r=await fetch('/api/studio/favorites',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({modelId})});const data=await r.json();if(!r.ok)throw new Error(data.error||'Não foi possível favoritar.');setModels(previous=>previous.map(m=>m.id===modelId?{...m,user_is_favorite:data.favorited,...(typeof data.favoritesCount==='number'?{favorites_count:data.favoritesCount}:{})}:m));}catch(error){toast.error(error instanceof Error?error.message:'Falha de conexão.');}
  };
  const panel=dark?'border-white/10 bg-[var(--am3d-card,#1f1f1f)] text-white':'border-gray-200 bg-white text-gray-900';
  const field=`h-11 w-full rounded-lg border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary ${dark?'border-white/15 bg-[#181818] text-white':'border-gray-200 bg-white text-gray-900'}`;
  return <StoreLayout><div className="mx-auto max-w-[1600px] space-y-4 px-0 py-4 md:px-6 md:py-7">
    <header className="flex items-center justify-between gap-3"><h1 className="text-2xl font-bold tracking-tight">Modelos 3D</h1><button type="button" aria-pressed={filters.custom} onClick={()=>update({custom:!filters.custom})} className={`rounded-lg border px-3 py-2 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-primary ${filters.custom?'border-primary bg-orange-100 text-orange-900':'border-current/20'}`}>Personalizáveis</button></header>
    <div className="flex items-center gap-2"><div className="relative min-w-0 flex-1"><Search aria-hidden="true" className="absolute left-3 top-3 h-5 w-5 opacity-50"/><input className={`${field} pl-10`} aria-label="Pesquisar modelos por nome, descrição ou tags" placeholder="Pesquisar modelos" value={filters.q} onChange={e=>update({q:e.target.value})}/></div>
      <Dialog.Root open={showFilters} onOpenChange={setShowFilters}><Dialog.Trigger asChild><button type="button" className={`flex h-11 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-primary ${dark?'border-white/20 bg-[#242424] text-white hover:bg-[#303030]':'border-gray-300 bg-white text-gray-900 hover:bg-gray-100'}`}><SlidersHorizontal className="h-4 w-4"/><span>Filtros</span></button></Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[80] bg-black/50"/><Dialog.Content className={`fixed inset-x-0 bottom-0 z-[90] max-h-[85dvh] space-y-5 overflow-y-auto rounded-t-2xl border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[420px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl ${panel}`}>
        <div className="flex items-center justify-between"><Dialog.Title className="text-lg font-semibold">Filtros</Dialog.Title><Dialog.Close aria-label="Fechar filtros" className="rounded-lg p-3"><X className="h-5 w-5"/></Dialog.Close></div><Dialog.Description className="text-sm opacity-65">Refine os modelos publicados.</Dialog.Description>
        <label className="block space-y-2 text-sm"><span>Categoria</span><select value={filters.category} onChange={e=>update({category:e.target.value})} className={field}><option value="">Todas</option>{categories.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
        <label className="block space-y-2 text-sm"><span>Coleção</span><select value={filters.collection} onChange={e=>update({collection:e.target.value})} className={field}><option value="">Todas</option>{collections.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
        {([{key:'custom',text:'Personalizáveis'},{key:'preview',text:'Com visualização 3D'},...(user?[{key:'mine',text:'Meus favoritos'}]:[])]).map(item=><label key={item.key} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-primary" checked={Boolean(filters[item.key as keyof Filters])} onChange={e=>update({[item.key]:e.target.checked})}/>{item.text}</label>)}
        <div className="flex gap-3"><Button variant="ghost" onClick={()=>update(defaults)}>Limpar</Button><Dialog.Close asChild><Button className="flex-1">Ver {filtered.length} modelos</Button></Dialog.Close></div>
      </Dialog.Content></Dialog.Portal></Dialog.Root>
    </div>
    {!!categories.length&&<nav aria-label="Categorias digitais" className="flex gap-2 overflow-x-auto pb-1">{[{id:'all',slug:'',name:'Todas'},...categories].map(c=><button type="button" key={c.id} aria-pressed={filters.category===c.slug} onClick={()=>update({category:c.slug})} className={`min-h-10 shrink-0 rounded-full border px-4 text-xs font-medium focus-visible:ring-2 focus-visible:ring-primary ${filters.category===c.slug?'border-primary bg-orange-100 text-orange-900':'border-current/15'}`}>{c.name}</button>)}</nav>}
    <div className="flex items-center justify-between gap-3"><p className="text-xs opacity-65" role="status">{filtered.length} {filtered.length===1?'modelo':'modelos'}</p><select aria-label="Ordenar modelos" value={filters.sort} onChange={e=>update({sort:e.target.value})} className={`h-10 max-w-[180px] rounded-lg border px-3 text-xs ${dark?'border-white/15 bg-[#181818] text-white':'border-gray-200 bg-white text-gray-900'}`}><option value="recentes">Mais recentes</option><option value="downloads">Mais baixados</option><option value="populares">Populares</option><option value="favoritos">Mais favoritados</option></select></div>
    {shown.length?<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">{shown.map(m=><DigitalModelCard key={m.id} model={m} dark={dark} onToggleFavorite={favorite}/>)}</div>:<div className={`rounded-xl border px-6 py-14 text-center ${panel}`}><Box className="mx-auto mb-4 h-9 w-9 opacity-40"/><h2 className="text-lg font-semibold">Nenhum modelo encontrado</h2><p className="mt-2 text-sm opacity-65">Experimente outra pesquisa ou veja todos os modelos publicados.</p><Button variant="ghost" className="mt-5" onClick={()=>update(defaults)}>Ver todos os modelos</Button></div>}
    {pages>1&&<nav aria-label="Paginação de modelos" className="flex items-center justify-center gap-4"><Button variant="ghost" disabled={page<=1} onClick={()=>update({page:page-1})} aria-label="Página anterior"><ChevronLeft/></Button><span className="text-sm">{page} de {pages}</span><Button variant="ghost" disabled={page>=pages} onClick={()=>update({page:page+1})} aria-label="Próxima página"><ChevronRight/></Button></nav>}
    {filters.custom&&!!generators.length&&<details className="rounded-xl border border-current/15 p-4"><summary className="cursor-pointer text-sm font-medium">Geradores disponíveis</summary><div className="mt-3 flex flex-wrap gap-2">{generators.map(g=><Link key={g.id} href={`/modelos-3d/personalizar/${encodeURIComponent(g.slug)}`} className="rounded-lg border border-current/15 px-4 py-3 text-sm">{g.name}</Link>)}</div></details>}
  </div></StoreLayout>;
}
