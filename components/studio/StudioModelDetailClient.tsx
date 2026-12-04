'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Heart,
  Layers,
  Lock,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Share2,
  Instagram,
  Thermometer,
  Box,
  ChevronLeft,
  ChevronRight,
  Weight,
} from 'lucide-react';
import { toast } from 'sonner';
import StoreLayout from '@/components/store/StoreLayout';
import { useViewport } from '@/hooks/use-viewport';
import LazyModel3DViewer from './LazyModel3DViewer';
import ParametricCustomizer from './ParametricCustomizer';
import SaveModelButton from './SaveModelButton';
import DigitalModelCard from './DigitalModelCard';
import { isSupportedGenerator } from '@/lib/studio/cad/generators/registry';
import type {
  DigitalModel,
  DigitalModelFile,
  DigitalModelVersion,
} from '@/lib/types';

interface StudioModelDetailClientProps {
  adminPreview?: boolean;
  related?: DigitalModel[];
  model: DigitalModel;
  files: DigitalModelFile[];
  versions: DigitalModelVersion[];
  user: { id: string; email: string } | null;
}

export default function StudioModelDetailClient({
  model,
  adminPreview = false,
  related = [],
  files,
  versions,
  user,
}: StudioModelDetailClientProps) {
  const { isMobile } = useViewport();
  const dark = isMobile;

  const isFree = model.is_free && Number(model.price || 0) === 0;
  const entitled = Boolean(model.user_has_entitlement || isFree);
  const supportsCustomizer =
    Boolean(model.is_customizable && model.generator_slug) &&
    isSupportedGenerator(String(model.generator_slug));

  const [tab, setTab] = useState<'preview' | 'customizer'>('preview');
  const [favorited, setFavorited] = useState(Boolean(model.user_is_favorite));
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFormat, setPreviewFormat] = useState<'stl' | '3mf'>('stl');
  const [filamentColor, setFilamentColor] = useState('#f97316');
  const images=[...new Set([model.cover_image_url,...model.gallery_images].filter(Boolean))];
  const [selectedImage, setSelectedImage] = useState(images[0]||'');
  const touch=useRef<[number,number]|null>(null);
  const navigateImage=(delta:number)=>{if(!images.length)return;setSelectedImage(images[(Math.max(0,images.indexOf(selectedImage))+delta+images.length)%images.length]);setPreviewUrl(null);};
  const originalAllowed=model.original_download_allowed!==false;
  const [requestingAccess, setRequestingAccess] = useState(false);

  const handleToggleFavorite = async () => {
    if (!user) {
      toast.error('Entre com sua conta Google para favoritar este modelo.');
      return;
    }
    const res = await fetch('/api/studio/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelId: model.id }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Erro ao salvar favorito.');
      return;
    }
    setFavorited(json.favorited);
    toast.success(json.favorited ? 'Adicionado aos Favoritos!' : 'Removido dos Favoritos.');
  };

  const handleDownloadFile = async (fileId?: string, mode: 'single' | 'bundle' = 'single') => {
    setDownloadingId(mode === 'bundle' ? 'bundle' : fileId || 'primary');
    try {
      const res = await fetch('/api/studio/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId: model.id, fileId, mode }),
      });

      const json = await res.json();
      if (!res.ok || !json.signedUrl) {
        toast.error(json.error || 'Arquivo ainda não disponível para download direto.');
        return;
      }
      window.location.assign(json.signedUrl);
      toast.success(`Iniciando download de ${json.fileName}`);
    } catch {
      toast.error('Erro de conexão ao baixar arquivo.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleLoad3DPreview = async (file: DigitalModelFile) => {
    if (!entitled) {
      toast.error('Liberação necessária para inspecionar o arquivo pago em 3D.');
      return;
    }
    if (file.format === 'zip') return;
    try {
      const res = await fetch('/api/studio/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId: model.id, fileId: file.id, previewOnly: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.signedUrl) {
        toast.error(json.error || 'Preview 3D indisponível.');
        return;
      }
      setPreviewFormat(file.format === '3mf' ? '3mf' : 'stl');
      setPreviewUrl(json.signedUrl);
      setTab('preview');
    } catch {
      toast.error('Falha ao abrir preview 3D.');
    }
  };

  const handleRequestEntitlement = async () => {
    if (!user) {
      toast.error('Entre com sua conta Google acima para solicitar liberação deste modelo.');
      return;
    }
    setRequestingAccess(true);
    try {
      const res = await fetch('/api/studio/entitlements/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId: model.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Não foi possível solicitar acesso.');
        return;
      }
      toast.success(
        json.alreadyActive
          ? 'Você já possui acesso liberado a este modelo!'
          : 'Solicitação registrada! Conclua a liberação pelo WhatsApp da AM3D ou aguarde confirmação.'
      );
    } catch {
      toast.error('Erro de conexão.');
    } finally {
      setRequestingAccess(false);
    }
  };

  const surfaceCls = dark
    ? 'rounded-2xl border border-white/10 bg-[#1a1a1f] p-4'
    : 'rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs';

  return (
    <StoreLayout>
      <div className={dark ? 'space-y-4 pb-8' : 'min-h-screen bg-gray-50/60 py-8 pb-20'}>
        <div className={dark ? 'space-y-4' : 'mx-auto max-w-7xl px-4 sm:px-6 space-y-6'}>
          {/* Breadcrumb + Account */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/modelos-3d"
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                dark ? 'text-white/75 hover:text-[#ffad47]' : 'text-gray-600 hover:text-primary'
              }`}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar para Modelos 3D</span>
            </Link>
          </div>

          {!adminPreview && isMobile && entitled && originalAllowed && !model.prepared_template_id && files.length > 0 && <div className="rounded-2xl border border-white/10 bg-[#1a1a1f] p-4">
            <h2 className="text-base font-bold text-white">{model.title}</h2>
            <p className="mt-1 text-xs text-white/60">{isFree ? 'Download gratuito, sem cadastro' : 'Arquivos liberados para sua conta'}</p>
            <button type="button" disabled={adminPreview || downloadingId !== null} onClick={() => handleDownloadFile(files.find(file => file.is_primary)?.id || files[0].id)} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#ffad47] px-4 py-3 text-sm font-bold text-[#111114] disabled:opacity-50"><Download className="h-4 w-4" />{downloadingId ? 'Preparando arquivo...' : 'Baixar modelo'}</button>
          </div>}

          {adminPreview && <aside className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Prévia administrativa. Publique o modelo para liberar os downloads aos visitantes. <Link href="/admin/studio" className="ml-2 font-bold underline">Voltar ao painel</Link></aside>}
          {/* Mode Tabs if customizable */}
          {supportsCustomizer && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab('customizer')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  tab === 'customizer'
                    ? dark
                      ? 'bg-[#ffad47] text-[#111114]'
                      : 'bg-primary text-white'
                    : dark
                    ? 'border border-white/10 bg-[#1a1a1f] text-white/75'
                    : 'border border-gray-200 bg-white text-gray-700'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Personalizador 3D Paramétrico</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  tab === 'preview'
                    ? dark
                      ? 'bg-[#ffad47] text-[#111114]'
                      : 'bg-primary text-white'
                    : dark
                    ? 'border border-white/10 bg-[#1a1a1f] text-white/75'
                    : 'border border-gray-200 bg-white text-gray-700'
                }`}
              >
                <span>Ficha Técnica & Arquivos</span>
              </button>
            </div>
          )}

          {/* Customizer Mode */}
          {tab === 'customizer' && supportsCustomizer && model.generator_slug ? (
            <ParametricCustomizer
              generatorSlug={
                model.generator_slug as
                  | 'chaveiro-retangular'
                  | 'chaveiro-logotipo'
                  | 'chaveiro-nfc'
              }
              modelId={model.id}
              modelTitle={model.title}
              dark={dark}
              isLoggedIn={Boolean(user)}
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Gallery / 3D Viewer */}
              <div className="space-y-4 lg:col-span-7">
                {previewUrl ? (
                  <LazyModel3DViewer
                    modelUrl={previewUrl}
                    modelFormat={previewFormat}
                    dark={dark}
                    activeColor={filamentColor}
                    onColorChange={setFilamentColor}
                    boundsLabel={model.dimensions_mm}
                  />
                ) : (
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-current/10 bg-zinc-900" onTouchStart={e=>{touch.current=[e.touches[0].clientX,e.touches[0].clientY];}} onTouchEnd={e=>{const start=touch.current;touch.current=null;if(start){const dx=e.changedTouches[0].clientX-start[0],dy=e.changedTouches[0].clientY-start[1];if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)navigateImage(dx<0?1:-1);}}}>
                    {selectedImage ? <Image
                      src={selectedImage}
                      unoptimized={selectedImage.startsWith('/api/')}
                      alt={model.title}
                      fill
                      className="object-cover"
                      referrerPolicy="no-referrer"
                    /> : <div className="flex h-full items-center justify-center text-zinc-500"><Box className="h-16 w-16" aria-label="Modelo sem foto publicada"/></div>}
                    {images.length>1&&<><button type="button" aria-label="Foto anterior" onClick={()=>navigateImage(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-3 text-white focus-visible:ring-2 focus-visible:ring-primary"><ChevronLeft className="h-5 w-5"/></button><button type="button" aria-label="Próxima foto" onClick={()=>navigateImage(1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-3 text-white focus-visible:ring-2 focus-visible:ring-primary"><ChevronRight className="h-5 w-5"/></button></>}
                  </div>
                )}


                {images.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Galeria do modelo">
                  {images.map((url, index) => <button key={url} type="button" onClick={() => { setSelectedImage(url); setPreviewUrl(null); }} aria-label={`Ver foto ${index + 1}`} aria-pressed={selectedImage === url} className={`relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border-2 ${selectedImage === url ? 'border-primary' : 'border-transparent'}`}><Image src={url} alt={`${model.title} — foto ${index + 1}`} fill sizes="96px" unoptimized={url.startsWith('/api/')} className="object-cover" /></button>)}
                </div>}

                {/* Technical print guide */}
                <div className={surfaceCls}>
                  <h2 className={`text-sm font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                    Descrição & Orientações de Impressão
                  </h2>
                  <p className={`mt-2 text-xs leading-relaxed ${dark ? 'text-white/75' : 'text-gray-600'}`}>
                    {model.description}
                  </p>
                  {model.print_instructions && (
                    <div
                      className={`mt-3 rounded-xl border p-3 text-xs ${
                        dark
                          ? 'border-[#ffad47]/20 bg-[#121215] text-white/80'
                          : 'border-orange-100 bg-orange-50/70 text-gray-700'
                      }`}
                    >
                      <strong className={dark ? 'text-[#ffad47]' : 'text-primary'}>
                        Perfil sugerido:
                      </strong>{' '}
                      {model.print_instructions}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Details + Download / Access */}
              <div className="space-y-4 lg:col-span-5">
                <div className={surfaceCls}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          isFree
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-[#ffad47]/20 text-amber-500'
                        }`}
                      >
                        {isFree
                          ? 'Download Gratuito'
                          : 'Modelo da biblioteca'}
                      </span>
                      <h1 className={`mt-2 text-lg font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                        {model.title}
                      </h1>
                      {model.subtitle && (
                        <p className={`mt-1 text-xs ${dark ? 'text-white/60' : 'text-gray-500'}`}>
                          {model.subtitle}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={adminPreview}
                      onClick={handleToggleFavorite}
                      className={`rounded-xl border p-2.5 ${
                        favorited
                          ? 'border-red-500/40 bg-red-500/10 text-red-500'
                          : dark
                          ? 'border-white/10 text-white/70 hover:text-white'
                          : 'border-gray-200 text-gray-500 hover:text-red-500'
                      }`}
                      title="Favoritar"
                    >
                      <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <p className="mt-3 text-xs opacity-70">{Number(model.downloads_count || 0).toLocaleString('pt-BR')} downloads · Camada: {model.layer_height_text || `${model.layer_height_mm || 0.2} mm`}</p>
                  {model.prepared_template_id&&!adminPreview&&<Link href={`/modelos-3d/${model.slug}/personalizar`} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white focus-visible:ring-2 focus-visible:ring-primary"><SlidersHorizontal className="h-4 w-4"/>Personalizar este modelo</Link>}
                  {supportsCustomizer&&<button type="button" onClick={()=>setTab('customizer')} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white"><SlidersHorizontal className="h-4 w-4"/>Personalizar este modelo</button>}
                  {model.author&&<p className="mt-3 text-sm opacity-70">Por {model.author}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {isFree&&!adminPreview&&<SaveModelButton modelId={model.id}/>}
                    <button type="button" onClick={async () => { try { const url = new URL(`/modelos-3d/${model.slug}`, window.location.origin).href; if (navigator.share) await navigator.share({ title: model.title, url }); else { await navigator.clipboard.writeText(url); toast.success('Link copiado!'); } } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error('Não foi possível compartilhar. Copie o endereço do navegador.'); } }} className="inline-flex items-center gap-2 rounded-xl border border-current/20 px-3 py-2 text-xs"><Share2 className="h-4 w-4" /> Compartilhar</button>
                    <a href="https://www.instagram.com/am3dbr/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-current/20 px-3 py-2 text-xs"><Instagram className="h-4 w-4" /> Seguir @am3dbr</a>
                  </div>
                  {/* Specs Grid */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                    <div className={`rounded-xl p-2.5 ${dark ? 'bg-[#121215]' : 'bg-gray-50'}`}>
                      <span className="flex items-center gap-1 text-[10px] uppercase opacity-60">
                        <Layers className="h-3 w-3" /> Dimensões
                      </span>
                      <strong className={`mt-0.5 block ${dark ? 'text-white' : 'text-gray-900'}`}>
                        {model.dimensions_mm || 'Escala 1:1 mm'}
                      </strong>
                    </div>
                    <div className={`rounded-xl p-2.5 ${dark ? 'bg-[#121215]' : 'bg-gray-50'}`}>
                      <span className="flex items-center gap-1 text-[10px] uppercase opacity-60">
                        <Weight className="h-3 w-3" /> Peso / Infill
                      </span>
                      <strong className={`mt-0.5 block ${dark ? 'text-white' : 'text-gray-900'}`}>
                        {model.estimated_weight_g ? `${model.estimated_weight_g}g` : '—'} •{' '}
                        {model.infill_percent ?? 20}%
                      </strong>
                    </div>
                    <div className={`rounded-xl p-2.5 ${dark ? 'bg-[#121215]' : 'bg-gray-50'}`}>
                      <span className="flex items-center gap-1 text-[10px] uppercase opacity-60">
                        <Clock className="h-3 w-3" /> Tempo / Bico
                      </span>
                      <strong className={`mt-0.5 block ${dark ? 'text-white' : 'text-gray-900'}`}>
                        {model.estimated_print_minutes ? `${model.estimated_print_minutes} min` : '—'} •{' '}
                        {model.nozzle_text || `${model.nozzle_diameter_mm || 0.4}mm`}
                      </strong>
                    </div>
                    <div className={`rounded-xl p-2.5 ${dark ? 'bg-[#121215]' : 'bg-gray-50'}`}>
                      <span className="flex items-center gap-1 text-[10px] uppercase opacity-60">
                        <Thermometer className="h-3 w-3" /> Material / Suportes
                      </span>
                      <strong className={`mt-0.5 block ${dark ? 'text-white' : 'text-gray-900'}`}>
                        {model.recommended_material || 'PLA'} •{' '}
                        {model.supports_text || (model.supports_required ? 'Com suporte' : 'Sem suporte')}
                      </strong>
                    </div>
                  </div>

                  {/* Files / Entitlement Actions */}
                  <div className="mt-5 space-y-2.5">
                    {!originalAllowed ? <p className="rounded-xl border border-current/15 p-4 text-sm opacity-70">O arquivo original não está disponível para download. Use a personalização publicada para gerar seu projeto.</p> : entitled ? (
                      <>
                        {files.length > 0 ? (
                          files.map((f) => (
                            <div
                              key={f.id}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                                dark ? 'border-white/10 bg-[#121215]' : 'border-gray-200 bg-gray-50'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className={`truncate text-xs font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                                  {f.file_name}
                                </p>
                                <span className={`text-[10px] uppercase ${dark ? 'text-white/50' : 'text-gray-500'}`}>
                                  {f.format} • {f.version_label}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {f.is_previewable && (
                                  <button
                                    type="button"
                                    disabled={adminPreview}
                                    onClick={() => handleLoad3DPreview(f)}
                                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                                      dark
                                        ? 'border-white/15 text-white hover:bg-white/10'
                                        : 'border-gray-300 text-gray-700 hover:bg-white'
                                    }`}
                                  >
                                    Ver 3D
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDownloadFile(f.id, 'single')}
                                  disabled={adminPreview || downloadingId !== null}
                                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                                    dark
                                      ? 'bg-[#ffad47] text-[#111114]'
                                      : 'bg-primary text-white hover:bg-primary/90'
                                  }`}
                                >
                                  <Download className="h-3 w-3" />
                                  <span>Baixar</span>
                                </button>
                              </div>
                            </div>
                          ))
                        ) : supportsCustomizer ? (
                          <button
                            type="button"
                            onClick={() => setTab('customizer')}
                            className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold ${
                              dark ? 'bg-[#ffad47] text-[#111114]' : 'bg-primary text-white'
                            }`}
                          >
                            <SlidersHorizontal className="h-4 w-4" />
                            <span>Abrir Customizador e Gerar STL / 3MF</span>
                          </button>
                        ) : (
                          <div className={`rounded-xl border p-3 text-xs ${dark ? 'border-white/10 text-white/60' : 'border-gray-200 text-gray-500'}`}>
                            Nenhum arquivo estático anexado pelo admin ainda.
                          </div>
                        )}

                        {files.some(f => f.format === 'zip') && (
                          <button
                            type="button"
                            onClick={() => handleDownloadFile(undefined, 'bundle')}
                            disabled={adminPreview || downloadingId !== null}
                            className={`flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold ${
                              dark
                                ? 'border-white/15 text-white hover:bg-white/5'
                                : 'border-gray-300 text-gray-800 hover:bg-gray-50'
                            }`}
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>Baixar Todos os Arquivos (.ZIP)</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <div className={`rounded-xl border p-4 space-y-3 ${dark ? 'border-[#ffad47]/30 bg-[#121215]' : 'border-orange-200 bg-orange-50/70'}`}>
                        <div className="flex items-start gap-2">
                          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                          <div className="text-xs">
                            <p className={`font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                              Modelo Digital Premium
                            </p>
                            <p className={dark ? 'text-white/65' : 'text-gray-600'}>
                              Solicite a liberação na sua biblioteca AM3D para liberar os downloads STL/3MF ilimitados.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleRequestEntitlement}
                          disabled={requestingAccess}
                          className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold ${
                            dark ? 'bg-[#ffad47] text-[#111114]' : 'bg-primary text-white'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{requestingAccess ? 'Registrando...' : 'Solicitar Liberação na Minha Conta'}</span>
                        </button>
                      </div>
                    )}

                    {/* Bridge to Physical 3D Printing Quote */}
                    <Link
                      href={`/orcamento?studioModel=${encodeURIComponent(model.title)}`}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold ${
                        dark
                          ? 'border-[#ffad47]/40 text-[#ffad47] hover:bg-[#ffad47]/10'
                          : 'border-orange-200 text-primary hover:bg-orange-50'
                      }`}
                    >
                      <Printer className="h-4 w-4" />
                      <span>Solicitar Peça Impressa pela AM3D</span>
                    </Link>
                  </div>
                </div>

                {(model.author || model.credits || model.license_text || model.license_url) && <div className={surfaceCls}>
                  <h3 className="text-xs font-bold">Autoria e créditos</h3>
                  {model.author && <p className="mt-2 text-xs">Autor: {model.author}</p>}
                  {model.credits && <p className="mt-2 whitespace-pre-line text-xs opacity-70">{model.credits}</p>}
                  {model.license_text && <p className="mt-2 text-xs">Licença: {model.license_text}</p>}
                  {model.license_url && /^https?:\/\//i.test(model.license_url) && <a href={model.license_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-primary underline">Consultar licença</a>}
                </div>}
                {/* License Box */}
                {model.digital_licenses && (
                  <div className={surfaceCls}>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className={`h-4 w-4 ${dark ? 'text-[#ffad47]' : 'text-primary'}`} />
                      <h3 className={`text-xs font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                        Licença: {model.digital_licenses.name}
                      </h3>
                    </div>
                    <p className={`mt-1.5 text-[11.5px] leading-relaxed ${dark ? 'text-white/60' : 'text-gray-500'}`}>
                      {model.digital_licenses.summary}
                    </p>
                  </div>
                )}

                {versions.length > 0 && (
                  <div className={surfaceCls}>
                    <h3 className={`text-xs font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                      Histórico de Versões
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-[11px]">
                      {versions.map((v) => (
                        <li key={v.id} className={dark ? 'text-white/70' : 'text-gray-600'}>
                          <strong className={dark ? 'text-[#ffad47]' : 'text-primary'}>
                            {v.version_label}
                          </strong>{' '}
                          — {v.changelog || 'Atualização do modelo.'}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
          {related.length > 0 && <section className="space-y-4 pt-6"><h2 className="text-lg font-bold">Outros modelos disponíveis</h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{related.map(item => <DigitalModelCard key={item.id} model={item} dark={dark} />)}</div></section>}
        </div>
      </div>
    </StoreLayout>
  );
}
