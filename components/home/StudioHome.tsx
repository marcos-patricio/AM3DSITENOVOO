'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Search, Box, Instagram } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { useViewport } from '@/hooks/use-viewport';
import DigitalModelCard from '@/components/studio/DigitalModelCard';
import type { DigitalModel, DigitalCategory } from '@/lib/types';

export default function StudioHome({ mobilePreview = false }: { mobilePreview?: boolean } = {}) {
  const { user } = useAuth(); const { isMobile } = useViewport();
  const { data, isPending, error, refetch } = useQuery<{ models: DigitalModel[]; categories: DigitalCategory[] }>({
    queryKey: ['studio-home', user?.id], queryFn: async ({ signal }) => { const r = await fetch('/api/studio/models', { signal, cache: 'no-store' }); if (!r.ok) throw Error('Não foi possível carregar os modelos.'); return r.json(); },
  });
  const models = data?.models || [];
  const sections = [
    { title: 'Em destaque', rows: models.filter(m => m.featured).slice(0, 4) },
    { title: 'Novidades para imprimir', rows: [...models].sort((a,b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || '')).slice(0, 8) },
    { title: 'Mais baixados', rows: [...models].filter(m => m.downloads_count > 0).sort((a,b) => b.downloads_count-a.downloads_count).slice(0, 4) },
  ];
  return <div className="mx-auto max-w-7xl space-y-10 px-0 py-8 md:px-6 md:py-14">
    <section className="mx-auto max-w-3xl space-y-6 md:py-8"><p className="text-sm font-semibold uppercase tracking-widest text-orange-600 max-md:text-orange-300">AM3D Studio</p><h1 className={`max-w-2xl text-4xl font-semibold leading-tight tracking-tight ${mobilePreview ? '' : 'md:text-6xl'}`}>Sua próxima criação começa aqui.</h1><p className="max-w-xl text-base leading-relaxed opacity-70 md:text-lg">Explore, personalize e baixe modelos 3D gratuitamente. Da primeira ideia ao arquivo pronto para imprimir.</p>
      <form action="/modelos-3d" className="flex rounded-xl border border-gray-300 bg-white text-gray-900 focus-within:ring-2 focus-within:ring-primary"><input name="q" aria-label="Pesquisar modelos 3D" placeholder="Qual será sua próxima impressão?" className="h-14 min-w-0 flex-1 rounded-xl bg-transparent px-4 text-base outline-none"/><button aria-label="Pesquisar modelos" className="px-5"><Search className="h-5 w-5"/></button></form>
      <div className="flex flex-wrap gap-3"><Link href="/modelos-3d" className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white">Explorar modelos 3D</Link><Link href="/modelos-3d/personalizar" className="rounded-lg border border-current/20 px-5 py-3 text-sm font-semibold">Criar uma peça</Link></div>
    </section>
    {!!data?.categories.length && <nav aria-label="Categorias digitais" className="flex flex-wrap gap-2">{data.categories.map(c => <Link key={c.id} href={`/modelos-3d?categoria=${encodeURIComponent(c.slug)}`} className="rounded-full border border-current/15 px-4 py-2 text-sm hover:border-primary">{c.name}</Link>)}</nav>}
    {isPending && <p role="status" className="py-10 text-center opacity-70">Carregando modelos publicados…</p>}
    {error && <div role="alert" className="rounded-xl border border-current/15 p-6"><p>O catálogo está temporariamente indisponível.</p><button onClick={() => refetch()} className="mt-3 rounded-lg border px-4 py-2 text-sm">Tentar novamente</button></div>}
    {!isPending && !error && !models.length && <section className="rounded-2xl border border-current/15 px-6 py-14 text-center"><Box className="mx-auto mb-4 h-10 w-10 opacity-40"/><h2 className="text-xl font-semibold">Novas criações a caminho</h2><p className="mx-auto mt-3 max-w-md text-base opacity-65">Ainda não há modelos publicados. Você já pode conhecer os geradores e criar sua própria peça.</p><Link href="/modelos-3d/personalizar" className="mt-5 inline-flex rounded-lg border border-current/20 px-4 py-3 text-sm font-medium">Conhecer os geradores</Link></section>}
    {sections.filter(s => s.rows.length).map(s => <section key={s.title} className="space-y-5"><h2 className="text-2xl font-semibold tracking-tight">{s.title}</h2><div className={`grid grid-cols-2 gap-3 ${mobilePreview ? '' : 'md:grid-cols-3 md:gap-5 lg:grid-cols-4'}`}>{s.rows.map(model => <DigitalModelCard key={model.id} model={model} dark={mobilePreview || isMobile}/>)}</div></section>)}
    <a href="https://www.instagram.com/am3dbr/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium"><Instagram className="h-5 w-5"/>Acompanhe as criações da AM3DBR</a>
  </div>;
}
