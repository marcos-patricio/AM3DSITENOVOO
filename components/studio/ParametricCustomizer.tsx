'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BookmarkCheck,
  ChevronDown,
  Download,
  FileCode2,
  Loader2,
  Printer,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import LazyModel3DViewer from './LazyModel3DViewer';
import { generateCadInWorker } from '@/lib/studio/cad/workerClient';
import { exportPartsTo3mf, exportPartsToBinaryStl } from '@/lib/studio/cad/exporters';
import { GENERATOR_REGISTRY } from '@/lib/studio/cad/generators/registry';
import type { CadGenerationResult, GeneratorSlug } from '@/lib/studio/cad/types';
import { FILAMENT_PRESETS, STUDIO_FONT_OPTIONS } from '@/lib/studio/constants';

interface ParametricCustomizerProps {
  generatorSlug: GeneratorSlug;
  modelId?: string;
  modelTitle?: string;
  dark?: boolean;
  initialParams?: Record<string, unknown>;
  isLoggedIn?: boolean;
}

function downloadUint8(bytes: Uint8Array, fileName: string, mime: string) {
  const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ParametricCustomizer({
  generatorSlug,
  modelId,
  modelTitle,
  dark = false,
  initialParams,
  isLoggedIn = false,
}: ParametricCustomizerProps) {
  const schema = GENERATOR_REGISTRY[generatorSlug];
  const [params, setParams] = useState<Record<string, unknown>>({
    ...schema.defaultParams,
    ...(initialParams || {}),
  });
  const [cadResult, setCadResult] = useState<CadGenerationResult | null>(null);
  const [generating, setGenerating] = useState(true);
  const [exporting, setExporting] = useState<'stl' | '3mf' | null>(null);
  const [saving, setSaving] = useState(false);
  const [openSection, setOpenSection] = useState<'main' | 'dimensions' | 'colors'>('main');
  const [generationError,setGenerationError]=useState('');
  useEffect(()=>{
    try{const pending=sessionStorage.getItem('am3d-generator-pending');if(pending){const state=JSON.parse(pending);if(state.generatorSlug===generatorSlug){setParams({...schema.defaultParams,...state.params});sessionStorage.removeItem('am3d-generator-pending');}}}catch{/* Storage is optional. */}
  },[generatorSlug,schema.defaultParams]);
  useEffect(()=>{if(typeof params.svgAssetId!=='string'||params.svgContent)return;let active=true;fetch(`/api/studio/assets?id=${params.svgAssetId}`).then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error);const svg=await fetch(data.signedUrl);if(!svg.ok)throw new Error('SVG privado indisponível.');const text=await svg.text();if(text.length>256*1024)throw new Error('SVG acima do limite.');if(active)setParams(old=>({...old,svgContent:text}));}).catch(e=>{if(active)setGenerationError(e.message);});return()=>{active=false;};},[params.svgAssetId,params.svgContent]);

  const updateField = (key: string, value: unknown) => {
    setGenerating(true);setGenerationError('');
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    let active = true;
    const controller=new AbortController();
    const timer = setTimeout(async () => {
      setGenerating(true);
      try {
        if(params.svgAssetId&&!params.svgContent)throw new Error('Carregando SVG privado…');
        const res = await generateCadInWorker(generatorSlug, params,controller.signal);
        if (active){setCadResult(res);setGenerationError('');}
      } catch (err) {
        if (active) {
          setGenerationError(err instanceof Error?err.message:'Falha na geometria.');
          setCadResult(null);
          toast.error(err instanceof Error ? err.message : 'Erro ao atualizar geometria 3D.');
        }
      } finally {
        if (active) setGenerating(false);
      }
    }, 240);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [generatorSlug, params]);

  const handleSvgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if(file.size>256*1024){toast.error('O SVG deve ter até 256 KB.');return;}
    if (!file.name.toLowerCase().endsWith('.svg')) {
      toast.error('Envie um arquivo vetorial .svg válido.');
      return;
    }
    const text = await file.text();
    setParams(old=>({...old,svgContent:text,svgAssetId:undefined}));setGenerating(true);
    toast.success(`SVG "${file.name}" carregado no gerador 3D.`);
  };

  const handleExport = async (format: 'stl' | '3mf') => {
    if (!cadResult || cadResult.parts.length === 0 || generating || generationError) return;
    setExporting(format);
    try {
      const slugName = `${generatorSlug}-am3d`;
      if (format === 'stl') {
        const bytes = exportPartsToBinaryStl(cadResult.parts, modelTitle || schema.title);
        downloadUint8(bytes, `${slugName}.stl`, 'model/stl');
      } else {
        const bytes = await exportPartsTo3mf(cadResult.parts, modelTitle || schema.title);
        downloadUint8(bytes, `${slugName}.3mf`, 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml');
      }
      toast.success(`Arquivo ${format.toUpperCase()} exportado em milímetros reais.`);
    } catch {
      toast.error(`Erro ao exportar ${format.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  };

  const handleSaveConfiguration = async () => {
    if (!isLoggedIn) {
      try{sessionStorage.setItem('am3d-generator-pending',JSON.stringify({generatorSlug,params}));window.location.assign(`/conta?next=${encodeURIComponent(window.location.pathname)}`);}catch{toast.error('Exporte a peça antes de entrar: o navegador não conseguiu guardar o rascunho.');}
      return;
    }
    setSaving(true);
    try {
      const stored={...params};
      if(typeof stored.svgContent==='string'&&stored.svgContent){
        if(!stored.svgAssetId){const form=new FormData();form.set('file',new File([stored.svgContent],'logo.svg',{type:'image/svg+xml'}));const response=await fetch('/api/studio/assets',{method:'POST',body:form}),data=await response.json();if(!response.ok)throw new Error(data.error);stored.svgAssetId=data.asset.id;setParams(old=>({...old,svgAssetId:data.asset.id}));}
        delete stored.svgContent;
      }
      const titleLabel =
        String(params.text || params.label || schema.title).slice(0, 60) || schema.title;
      const res = await fetch('/api/studio/configurations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          generatorSlug,
          modelId,
          title: `${schema.title} (${titleLabel})`,
          params:stored,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Erro ao salvar configuração.');
        return;
      }
      toast.success('Configuração salva na sua Biblioteca Pessoal!');
    } catch {
      toast.error('Falha de conexão ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  };

  const summaryText = `Gerador: ${schema.title} | Texto: ${
    params.text || params.label || 'N/A'
  } | Medidas: ${cadResult ? `${cadResult.metrics.widthMm}x${cadResult.metrics.depthMm}x${cadResult.metrics.heightMm}mm` : 'Padrão'}`;

  const cardCls = dark
    ? 'rounded-2xl border border-white/10 bg-[#1a1a1f] p-4'
    : 'rounded-2xl border border-gray-200 bg-white p-5 shadow-xs';
  const inputCls = dark
    ? 'w-full rounded-xl border border-white/10 bg-[#111114] px-3 py-2 text-xs text-white focus:border-[#ffad47] focus:outline-none'
    : 'w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-900 focus:border-primary focus:outline-none';
  const labelCls = dark
    ? 'mb-1 block text-[10.5px] font-semibold uppercase tracking-wider text-white/55'
    : 'mb-1 block text-[11px] font-bold uppercase tracking-wider text-gray-500';

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: 3D Preview + Metrics */}
      <div className="space-y-3 lg:col-span-7">
        {generationError&&<p role="alert" className="rounded-xl border border-red-400/30 p-3 text-sm text-red-500">{generationError}</p>}
        <div className="relative">
          <LazyModel3DViewer
            parts={cadResult?.parts}
            dark={dark}
            heightClassName="h-[330px] sm:h-[400px] lg:h-[500px]"
            showColorPicker={false}
            boundsLabel={
              cadResult
                ? `${cadResult.metrics.widthMm} × ${cadResult.metrics.depthMm} × ${cadResult.metrics.heightMm} mm`
                : undefined
            }
          />
          {generating && (
            <div className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-black/75 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-md">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ffad47]" />
              <span>Calculando malha...</span>
            </div>
          )}
        </div>

        {/* Live telemetry & warnings */}
        {cadResult && (
          <div className={`grid grid-cols-3 gap-2 ${cardCls}`}>
            <div>
              <span className={`block text-[10px] uppercase ${dark ? 'text-white/45' : 'text-gray-400'}`}>
                Peso Est. (PLA)
              </span>
              <span className={`text-sm font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                {cadResult.metrics.estimatedWeightG} g
              </span>
            </div>
            <div>
              <span className={`block text-[10px] uppercase ${dark ? 'text-white/45' : 'text-gray-400'}`}>
                Tempo Impressão
              </span>
              <span className={`text-sm font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                ~{cadResult.metrics.estimatedPrintMinutes} min
              </span>
            </div>
            <div>
              <span className={`block text-[10px] uppercase ${dark ? 'text-white/45' : 'text-gray-400'}`}>
                Triângulos
              </span>
              <span className={`text-sm font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                {cadResult.metrics.triangleCount.toLocaleString('pt-BR')}
              </span>
            </div>
          </div>
        )}

        {cadResult?.warnings.map((warn, i) => (
          <div
            key={i}
            className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              dark
                ? 'border-amber-500/30 bg-amber-950/40 text-amber-200'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <span>{warn}</span>
          </div>
        ))}
      </div>

      {/* Right: Parameters + Actions */}
      <div className="space-y-3 lg:col-span-5">
        <div className={cardCls}>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-current/10">
            <div>
              <h2 className={`text-sm font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                {schema.title}
              </h2>
              <p className={`text-[11px] ${dark ? 'text-white/55' : 'text-gray-500'}`}>
                {schema.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setParams({ ...schema.defaultParams })}
              title="Restaurar padrões"
              className={`rounded-lg p-1.5 ${
                dark ? 'text-white/60 hover:bg-white/10' : 'text-gray-500 hover:bg-gray-100'
              }`}
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          {/* Section 1: Content & Typography */}
          <div className="border-b border-current/10 py-3">
            <button
              type="button"
              onClick={() => setOpenSection((s) => (s === 'main' ? 'dimensions' : 'main'))}
              className={`flex w-full items-center justify-between text-xs font-bold ${
                dark ? 'text-white' : 'text-gray-900'
              }`}
            >
              <span>1. Texto, Vetor & Estilo</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${openSection === 'main' ? 'rotate-180' : ''}`} />
            </button>

            {openSection === 'main' && (
              <div className="mt-3 space-y-3">
                {generatorSlug === 'chaveiro-logotipo' && (
                  <div>
                    <span className={labelCls}>Logotipo SVG</span>
                    <label
                      className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-xs font-medium ${
                        dark
                          ? 'border-white/20 bg-[#111114] text-white/80 hover:border-[#ffad47]'
                          : 'border-gray-300 bg-gray-50 text-gray-700 hover:border-primary'
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5 text-primary" />
                      <span>
                        {String(params.svgContent || '').trim()
                          ? 'SVG carregado — clique para trocar'
                          : 'Enviar arquivo .SVG'}
                      </span>
                      <input type="file" accept=".svg" onChange={handleSvgUpload} className="sr-only" />
                    </label>
                  </div>
                )}

                <div>
                  <label className={labelCls}>
                    {generatorSlug === 'chaveiro-nfc' ? 'Rótulo (opcional)' : 'Texto na Peça'}
                  </label>
                  <input
                    value={String(
                      generatorSlug === 'chaveiro-nfc' ? params.label ?? '' : params.text ?? ''
                    )}
                    maxLength={24}
                    onChange={(e) =>
                      updateField(generatorSlug === 'chaveiro-nfc' ? 'label' : 'text', e.target.value)
                    }
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Fonte TTF Vetorial</label>
                  <select
                    value={String(params.font || 'DejaVuSans-Bold')}
                    onChange={(e) => updateField('font', e.target.value)}
                    className={inputCls}
                  >
                    {STUDIO_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                {generatorSlug === 'chaveiro-retangular' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Tipo de Relevo</label>
                      <select
                        value={String(params.reliefMode || 'raised')}
                        onChange={(e) => updateField('reliefMode', e.target.value)}
                        className={inputCls}
                      >
                        <option value="raised">Alto-Relevo</option>
                        <option value="debossed">Baixo-Relevo</option>
                      </select>
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(params.borderEnabled)}
                          onChange={(e) => updateField('borderEnabled', e.target.checked)}
                          className="accent-orange-500"
                        />
                        <span className={dark ? 'text-white/80' : 'text-gray-700'}>Borda em relevo</span>
                      </label>
                    </div>
                  </div>
                )}

                {generatorSlug === 'chaveiro-logotipo' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Disposição</label>
                      <select
                        value={String(params.layout || 'side-by-side')}
                        onChange={(e) => updateField('layout', e.target.value)}
                        className={inputCls}
                      >
                        <option value="side-by-side">Logo + Texto</option>
                        <option value="stacked">Empilhado</option>
                        <option value="logo-only">Somente Logo</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Escala Logo ({Number(params.svgScale || 1).toFixed(1)}x)</label>
                      <input
                        type="range"
                        min={0.5}
                        max={1.4}
                        step={0.1}
                        value={Number(params.svgScale || 1)}
                        onChange={(e) => updateField('svgScale', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                  </div>
                )}

                {generatorSlug === 'chaveiro-nfc' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Formato</label>
                      <select
                        value={String(params.shape || 'rounded-square')}
                        onChange={(e) => updateField('shape', e.target.value)}
                        className={inputCls}
                      >
                        <option value="rounded-square">Quadrado Arredondado</option>
                        <option value="round">Redondo</option>
                      </select>
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(params.includeLid)}
                          onChange={(e) => updateField('includeLid', e.target.checked)}
                          className="accent-orange-500"
                        />
                        <span className={dark ? 'text-white/80' : 'text-gray-700'}>Incluir tampa press-fit</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Dimensions & Tolerance */}
          <div className="border-b border-current/10 py-3">
            <button
              type="button"
              onClick={() => setOpenSection((s) => (s === 'dimensions' ? 'colors' : 'dimensions'))}
              className={`flex w-full items-center justify-between text-xs font-bold ${
                dark ? 'text-white' : 'text-gray-900'
              }`}
            >
              <span>2. Medidas em Milímetros (mm)</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${openSection === 'dimensions' ? 'rotate-180' : ''}`}
              />
            </button>

            {openSection === 'dimensions' && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                {generatorSlug === 'chaveiro-nfc' ? (
                  <>
                    <div>
                      <label className={labelCls}>Largura Externa ({Number(params.outerDiameterMm)}mm)</label>
                      <input
                        type="range"
                        min={30}
                        max={60}
                        step={1}
                        value={Number(params.outerDiameterMm || 38)}
                        onChange={(e) => updateField('outerDiameterMm', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Cavidade Tag ({Number(params.cavityDiameterMm)}mm)</label>
                      <input
                        type="range"
                        min={20}
                        max={34}
                        step={0.2}
                        value={Number(params.cavityDiameterMm || 25.6)}
                        onChange={(e) => updateField('cavityDiameterMm', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Espessura ({Number(params.totalThicknessMm)}mm)</label>
                      <input
                        type="range"
                        min={3.4}
                        max={8}
                        step={0.2}
                        value={Number(params.totalThicknessMm || 4.6)}
                        onChange={(e) => updateField('totalThicknessMm', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Folga Tampa ({Number(params.lidToleranceMm)}mm)</label>
                      <input
                        type="range"
                        min={0.05}
                        max={0.4}
                        step={0.02}
                        value={Number(params.lidToleranceMm || 0.18)}
                        onChange={(e) => updateField('lidToleranceMm', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className={labelCls}>Comprimento ({Number(params.widthMm)}mm)</label>
                      <input
                        type="range"
                        min={40}
                        max={120}
                        step={1}
                        value={Number(params.widthMm || 68)}
                        onChange={(e) => updateField('widthMm', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Altura ({Number(params.heightMm)}mm)</label>
                      <input
                        type="range"
                        min={18}
                        max={60}
                        step={1}
                        value={Number(params.heightMm || 24)}
                        onChange={(e) => updateField('heightMm', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Base ({Number(params.baseThicknessMm)}mm)</label>
                      <input
                        type="range"
                        min={2}
                        max={6}
                        step={0.2}
                        value={Number(params.baseThicknessMm || 3.2)}
                        onChange={(e) => updateField('baseThicknessMm', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Relevo ({Number(params.reliefHeightMm)}mm)</label>
                      <input
                        type="range"
                        min={0.6}
                        max={2.6}
                        step={0.2}
                        value={Number(params.reliefHeightMm || 1.2)}
                        onChange={(e) => updateField('reliefHeightMm', Number(e.target.value))}
                        className="w-full accent-orange-500"
                      />
                    </div>
                  </>
                )}

                <div className="col-span-2 flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(params.holeEnabled)}
                      onChange={(e) => updateField('holeEnabled', e.target.checked)}
                      className="accent-orange-500"
                    />
                    <span className={dark ? 'text-white/80' : 'text-gray-700'}>Furo para argola</span>
                  </label>
                  {Boolean(params.holeEnabled) && (
                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] ${dark ? 'text-white/55' : 'text-gray-500'}`}>
                        Ø {Number(params.holeDiameterMm || 4.2)}mm
                      </span>
                      <input
                        type="range"
                        min={2.6}
                        max={7}
                        step={0.2}
                        value={Number(params.holeDiameterMm || 4.2)}
                        onChange={(e) => updateField('holeDiameterMm', Number(e.target.value))}
                        className="w-24 accent-orange-500"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Filament Colors */}
          <div className="py-3">
            <button
              type="button"
              onClick={() => setOpenSection((s) => (s === 'colors' ? 'main' : 'colors'))}
              className={`flex w-full items-center justify-between text-xs font-bold ${
                dark ? 'text-white' : 'text-gray-900'
              }`}
            >
              <span>3. Cores de Filamento (3MF Bicolor)</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${openSection === 'colors' ? 'rotate-180' : ''}`}
              />
            </button>

            {openSection === 'colors' && (
              <div className="mt-3 space-y-3">
                <div>
                  <span className={labelCls}>Cor da Base</span>
                  <div className="flex flex-wrap gap-2">
                    {FILAMENT_PRESETS.map((p) => (
                      <button
                        key={p.hex}
                        type="button"
                        title={p.name}
                        onClick={() => updateField('baseColor', p.hex)}
                        className={`h-6 w-6 rounded-full border ${
                          params.baseColor === p.hex ? 'ring-2 ring-orange-500 scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <span className={labelCls}>Cor do Relevo / Logo</span>
                  <div className="flex flex-wrap gap-2">
                    {FILAMENT_PRESETS.map((p) => (
                      <button
                        key={p.hex}
                        type="button"
                        title={p.name}
                        onClick={() => updateField('accentColor', p.hex)}
                        className={`h-6 w-6 rounded-full border ${
                          params.accentColor === p.hex ? 'ring-2 ring-orange-500 scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Export Actions */}
          <div className="mt-2 space-y-2 pt-3 border-t border-current/10">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!cadResult || generating || Boolean(generationError) || exporting !== null}
                onClick={() => handleExport('stl')}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                  dark
                    ? 'bg-white/10 text-white hover:bg-white/15'
                    : 'bg-gray-900 text-white hover:bg-gray-800'
                }`}
              >
                {exporting === 'stl' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Exportar STL</span>
              </button>

              <button
                type="button"
                disabled={!cadResult || generating || Boolean(generationError) || exporting !== null}
                onClick={() => handleExport('3mf')}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                  dark
                    ? 'bg-[#ffad47] text-[#111114] hover:bg-[#ffba61]'
                    : 'bg-primary text-white hover:bg-primary/90'
                }`}
              >
                {exporting === '3mf' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileCode2 className="h-3.5 w-3.5" />
                )}
                <span>Exportar 3MF</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSaveConfiguration}
                disabled={saving}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  dark
                    ? 'border-white/10 text-white/85 hover:bg-white/5'
                    : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BookmarkCheck className="h-3.5 w-3.5" />
                )}
                <span>Salvar na Conta</span>
              </button>

              <Link
                href={`/orcamento?studioModel=${encodeURIComponent(
                  modelTitle || schema.title
                )}&customConfig=${encodeURIComponent(summaryText)}`}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  dark
                    ? 'border-[#ffad47]/40 text-[#ffad47] hover:bg-[#ffad47]/10'
                    : 'border-orange-200 text-primary hover:bg-orange-50'
                }`}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Imprimir na AM3D</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
