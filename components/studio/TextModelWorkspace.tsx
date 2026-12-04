'use client';
import {useState} from 'react';
import Link from 'next/link';
import Image from 'next/image';
import * as Dialog from '@radix-ui/react-dialog';
import {ArrowLeft,Download,Save,RotateCcw,SlidersHorizontal,X,Box,Loader2} from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import ProfileMenu from '@/components/auth/ProfileMenu';
import {Button} from '@/components/ui/button';
import LazyModel3DViewer from './LazyModel3DViewer';
import type {EditableRegion,PrintProject,ProjectEdit,ProjectPart} from '@/lib/studio/project/types';

export default function TextModelWorkspace({title,modelHref,coverImage,project,parts,region,edit,processing,busy,failure,warnings,saved,formats,onText,onReset,onSave,onExport,exportFile}:{
 title:string;modelHref:string;coverImage?:string;project:PrintProject;parts:ProjectPart[];region:EditableRegion;edit:ProjectEdit;processing:boolean;busy:boolean;failure:string;warnings:string[];saved:boolean;formats:Array<'stl'|'3mf'|'zip'>;
 onText:(text:string)=>void;onReset:()=>void;onSave:()=>void;onExport:(format:'3mf'|'stl'|'zip')=>void;exportFile:{url:string;name:string}|null;
}){
 const [expanded,setExpanded]=useState(false),[exportOpen,setExportOpen]=useState(false),[format,setFormat]=useState<'3mf'|'stl'|'zip'>(formats.includes('3mf')?'3mf':formats[0]);
 return <div className="flex min-h-dvh min-w-0 flex-col bg-[#111318] text-white">
  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#191c22] px-3 py-2 md:px-5"><div className="flex min-w-0 items-center gap-3"><Link href={modelHref} aria-label="Voltar ao modelo" className="rounded-lg p-3 hover:bg-white/10"><ArrowLeft className="h-5 w-5"/></Link><BrandLogo size="compact"/><div className="min-w-0"><p className="text-xs font-semibold text-orange-300">AM3D Studio</p><h1 className="max-w-[38vw] truncate text-sm font-semibold md:max-w-md">{title}</h1></div></div><div className="flex items-center gap-2"><Button variant="ghost" disabled={busy||processing||!!failure} onClick={onSave}><Save/><span className="max-sm:sr-only">Salvar projeto</span></Button><Button disabled={busy||processing||!!failure} onClick={()=>setExportOpen(true)}><Download/>Exportar</Button><ProfileMenu/></div></header>
  <div className="flex min-w-0 flex-1 flex-col md:flex-row">
   <aside className="order-2 border-t border-white/10 bg-[#191c22] md:order-1 md:w-72 md:shrink-0 md:border-r md:border-t-0 lg:w-80"><button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)} className="flex min-h-14 w-full items-center justify-center gap-2 px-4 text-sm font-semibold md:hidden"><SlidersHorizontal className="h-4 w-4"/>{expanded?'Voltar à visualização':'Editar texto'}</button><div className={`${expanded?'':'hidden'} max-h-[45dvh] space-y-5 overflow-y-auto p-5 md:block md:max-h-none`}>
    <div className="flex items-center gap-3">{coverImage?<Image unoptimized src={coverImage} alt={title} width={64} height={64} className="h-16 w-16 rounded-lg object-cover"/>:<Box className="h-10 w-10 text-white/40"/>}<p className="text-sm font-medium">{title}</p></div>
    <h2 className="text-base font-semibold">Personalização</h2><label className="block text-sm">Seu texto<textarea rows={3} maxLength={80} value={edit.text} onChange={e=>onText(e.target.value)} className="mt-3 w-full resize-y rounded-lg border border-white/20 bg-[#101217] px-3 py-3 text-base text-white outline-none focus-visible:ring-2 focus-visible:ring-primary"/></label>
    <p className="text-xs leading-relaxed text-white/60">O texto é centralizado e ajustado proporcionalmente em até {region.maxWidthMm.toFixed(2)} × {region.maxHeightMm.toFixed(2)} mm. Frases muito longas podem ficar finas demais para imprimir.</p>
    <p className="text-xs text-white/50">Fonte, cor, relevo, encaixes e posição das peças são preservados.</p><Button variant="ghost" onClick={onReset} disabled={busy}><RotateCcw/>Restaurar padrão</Button><p className="text-xs text-white/50">{saved?'Salvo na biblioteca':'Exporte gratuitamente; entre para salvar na biblioteca.'}</p>
   </div></aside>
   <main className="order-1 min-w-0 flex-1 p-2 md:order-2 md:p-4"><LazyModel3DViewer project={{...project,parts}} parts={parts} dark showColorPicker={false} heightClassName={expanded?'h-[35dvh] min-h-[220px] md:h-[calc(100dvh-245px)]':'h-[calc(100dvh-300px)] min-h-[300px] md:h-[calc(100dvh-245px)]'}/>
    {processing&&<p role="status" className="mt-3 flex items-center gap-2 text-xs text-orange-200"><Loader2 className="h-4 w-4 animate-spin"/>Gerando a geometria do texto…</p>}{failure&&<p role="alert" className="mt-3 rounded-lg border border-red-400/30 bg-red-950/40 p-3 text-sm">{failure} Diminua ou ajuste a frase.</p>}{!!warnings.length&&<details className="mt-3 text-xs text-white/65"><summary className="cursor-pointer">Orientações de impressão</summary>{warnings.map((w,i)=><p key={i} className="mt-2">{w}</p>)}</details>}
   </main>
  </div>
  <Dialog.Root open={exportOpen} onOpenChange={setExportOpen}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[80] bg-black/70"/><Dialog.Content className="fixed inset-x-3 top-1/2 z-[90] max-h-[85dvh] -translate-y-1/2 space-y-5 overflow-y-auto rounded-2xl border border-white/15 bg-[#1b1e25] p-6 text-white md:inset-x-auto md:left-1/2 md:w-[460px] md:-translate-x-1/2"><div className="flex items-center justify-between gap-3"><Dialog.Title className="text-lg font-semibold">Exportar projeto</Dialog.Title><Dialog.Close aria-label="Fechar exportação" disabled={busy} className="rounded-lg p-2"><X className="h-5 w-5"/></Dialog.Close></div><Dialog.Description className="text-sm text-white/65">{title} · download gratuito, sem cadastro.</Dialog.Description>
    <fieldset className="grid gap-2"><legend className="mb-3 text-sm">Formato do arquivo</legend>{formats.map(value=><label key={value} className={`flex min-h-12 items-center gap-3 rounded-lg border p-3 text-sm ${format===value?'border-primary':'border-white/15'}`}><input type="radio" name="export-format" checked={format===value} onChange={()=>setFormat(value)}/>{value==='3mf'?'3MF — recomendado para Bambu Studio':value==='zip'?'ZIP com componentes STL':'STL — geometria da placa'}</label>)}</fieldset>
    <p className="text-xs leading-relaxed text-white/65">{format==='3mf'?'Mantém o projeto, cores, extrusores, modificadores e pausas. Os dados de fatiamento antigos são invalidados quando há alteração: abra no Bambu Studio e fatie novamente.':'STL não preserva configurações Bambu, cores, modificadores ou pausas. Importe os componentes como conjunto e confira antes de imprimir.'}</p>
    <p className="text-sm">Arquivo: <strong>{format==='zip'?'Componentes separados e LEIA-ME.txt':`${title}.${format}`}</strong></p><Button className="w-full" loading={busy} disabled={processing||!!failure} onClick={()=>onExport(format)}><Download/>{busy?'Preparando arquivo…':'Baixar arquivo'}</Button>
    {exportFile&&<a href={exportFile.url} download={exportFile.name} className="block text-sm text-orange-300 underline">Baixar novamente: {exportFile.name}</a>}
   </Dialog.Content></Dialog.Portal></Dialog.Root>
 </div>;
}
