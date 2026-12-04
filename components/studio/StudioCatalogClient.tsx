'use client';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal, Box, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import StoreLayout from '@/components/store/StoreLayout';
import { useViewport } from '@/hooks/use-viewport';
import { Button, buttonVariants } from '@/components/ui/button';
import DigitalModelCard from './DigitalModelCard';
import StudioAccountBar from './StudioAccountBar';
import type { DigitalCategory, DigitalCollection, DigitalLicense, DigitalModel, ModelGeneratorRecord, StudioSettings } from '@/lib/types';

interface Props { initialModels:DigitalModel[];categories:DigitalCategory[];collections:DigitalCollection[];licenses:DigitalLicense[];generators:ModelGeneratorRecord[];settings:StudioSettings;user:{id:string;email:string}|null }
type Filters={q:string;category:string;collection:string;sort:string;custom:boolean;preview:boolean;mine:boolean;page:number};
const fold=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const defaults:Filters={q:'',category:'',collection:'',sort:'recentes',custom:false,preview:false,mine:false,page:1};
export default function StudioCatalogClient({initialModels,categories,collections,settings,user}:Props){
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
  return <StoreLayout><div className={dark?'space-y-5 pb-6':'mx-auto max-w-7xl space-y-7 px-4 py-9 sm:px-6'}>
    <header className="space-y-4"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className={`mb-2 text-sm font-semibold ${dark?'text-[var(--am3d-primary)]':'text-primary'}`}>{settings.studio_name}</p><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Modelos 3D para criar e imprimir</h1><p className={`mt-2 max-w-2xl text-sm leading-relaxed ${dark?'text-white/65':'text-gray-600'}`}>Encontre seu próximo projeto. Baixe arquivos gratuitos ou personalize os modelos preparados pela AM3DBR, direto no navegador.</p></div><Link href="/modelos-3d/personalizar" className={buttonVariants({variant:'primary'})}><SlidersHorizontal/>Criar uma peça</Link></div><StudioAccountBar user={user} dark={dark}/></header>
    <section aria-label="Pesquisa e filtros" className={`rounded-xl border p-4 ${panel}`}>
      <div className="flex gap-3"><div className="relative flex-1"><Search aria-hidden="true" className="absolute left-3 top-3 h-5 w-5 opacity-50"/><input className={`${field} pl-10`} aria-label="Pesquisar modelos por nome, descrição ou tags" placeholder="O que você quer imprimir?" value={filters.q} onChange={e=>update({q:e.target.value})}/></div><Button variant="outline" aria-expanded={showFilters} onClick={()=>setShowFilters(!showFilters)}><SlidersHorizontal/><span className="max-sm:sr-only">Filtros</span></Button></div>
      <div className={`mt-4 grid gap-3 sm:grid-cols-3 ${showFilters?'':'max-sm:hidden'}`}>
        <label className="space-y-1 text-sm"><span>Categoria</span><select value={filters.category} onChange={e=>update({category:e.target.value})} className={field}><option value="">Todas as categorias</option>{categories.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
        <label className="space-y-1 text-sm"><span>Coleção</span><select value={filters.collection} onChange={e=>update({collection:e.target.value})} className={field}><option value="">Todas as coleções</option>{collections.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
        <label className="space-y-1 text-sm"><span>Ordenar</span><select value={filters.sort} onChange={e=>update({sort:e.target.value})} className={field}><option value="recentes">Mais recentes</option><option value="downloads">Mais baixados</option><option value="populares">Populares</option><option value="favoritos">Mais favoritados</option></select></label>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm">{([{key:'custom',text:'Personalizáveis'},{key:'preview',text:'Com visualização 3D'},...(user?[{key:'mine',text:'Meus favoritos'}]:[])]).map(item=><label key={item.key} className="flex min-h-10 cursor-pointer items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-primary" checked={Boolean(filters[item.key as keyof Filters])} onChange={e=>update({[item.key]:e.target.checked})}/>{item.text}</label>)}<button type="button" onClick={()=>update(defaults)} className="inline-flex min-h-10 items-center gap-1 text-sm opacity-70 hover:opacity-100"><X className="h-4 w-4"/>Limpar</button></div>
    </section>
    <div className="flex items-center justify-between gap-3"><p className="text-sm opacity-70" role="status">{filtered.length} {filtered.length===1?'modelo encontrado':'modelos encontrados'}</p><span className="text-xs opacity-60">Download gratuito, sem cadastro</span></div>
    {shown.length?<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">{shown.map(m=><DigitalModelCard key={m.id} model={m} dark={dark} onToggleFavorite={favorite}/>)}</div>:<div className={`rounded-xl border px-6 py-14 text-center ${panel}`}><Box className="mx-auto mb-4 h-9 w-9 opacity-40"/><h2 className="text-lg font-semibold">Nenhum modelo encontrado</h2><p className="mt-2 text-sm opacity-65">Experimente outra pesquisa ou veja todas as peças publicadas.</p><Button variant="outline" className="mt-5" onClick={()=>update(defaults)}>Ver todos os modelos</Button></div>}
    {pages>1&&<nav aria-label="Paginação de modelos" className="flex items-center justify-center gap-4"><Button variant="outline" disabled={page<=1} onClick={()=>update({page:page-1})} aria-label="Página anterior"><ChevronLeft/></Button><span className="text-sm">{page} de {pages}</span><Button variant="outline" disabled={page>=pages} onClick={()=>update({page:page+1})} aria-label="Próxima página"><ChevronRight/></Button></nav>}
  </div></StoreLayout>;
}
