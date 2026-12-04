'use client';

import ModelMarkdownPreview from '@/components/admin/ModelMarkdownPreview';

import React, { useCallback, useEffect, useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import StudioAssetsManager, { type StudioImage } from '@/components/admin/StudioAssetsManager';
import StudioModelFields from '@/components/admin/StudioModelFields';
import PreparedDesignerPublisher from '@/components/admin/PreparedDesignerPublisher';
import StudioTaxonomiesManager from '@/components/admin/StudioTaxonomiesManager';
import StudioStatistics, { defaultStudioPeriod, type StudioStats } from '@/components/admin/StudioStatistics';
import type {
  DigitalCategory,
  DigitalCollection,
  DigitalDownload,
  DigitalEntitlement,
  DigitalLicense,
  DigitalModel,
  DigitalModelFile,
  ModelGeneratorRecord,
  StudioSettings,
} from '@/lib/types';

export default function AdminStudioPage() {
  const [loading, setLoading] = useState(true);
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [activeTab, setActiveTab] = useState<'modelos' | 'taxonomias' | 'liberacoes' | 'geradores'>(
    'modelos'
  );

  const [models, setModels] = useState<DigitalModel[]>([]);
  const [categories, setCategories] = useState<DigitalCategory[]>([]);
  const [collections, setCollections] = useState<DigitalCollection[]>([]);
  const [licenses, setLicenses] = useState<DigitalLicense[]>([]);
  const [files, setFiles] = useState<DigitalModelFile[]>([]);
  const [entitlements, setEntitlements] = useState<DigitalEntitlement[]>([]);
  const [downloads, setDownloads] = useState<DigitalDownload[]>([]);
  const [generators, setGenerators] = useState<ModelGeneratorRecord[]>([]);
  const [settings, setSettings] = useState<StudioSettings | null>(null);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [images, setImages] = useState<StudioImage[]>([]);
  const [stats, setStats] = useState<StudioStats | null>(null);
  const [period, setPeriod] = useState<{ from: string; to: string }>(defaultStudioPeriod);
  const [editingModel, setEditingModel] = useState<Partial<DigitalModel> | null>(null);
  const beginEdit = (model: Partial<DigitalModel>) => {
    setActiveTab('modelos');
    setEditingModel(model);
    window.setTimeout(() => document.getElementById('studio-model-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  const fetchOverview = useCallback(async (range?: { from: string; to: string }) => {
    try {
      const query = range ? `?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}` : '';
      const res = await fetch(`/api/admin/studio/overview${query}`, { cache: 'no-store' });
      const json = await res.json();
      setMigrationNeeded(Boolean(json.migrationNeeded));
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar AM3D Studio.');
      setLoadError('');
      setImages(json.images || []);
      setStats(json.stats || null);
      setModels(json.models || []);
      setEditingModel((current) => {
        if (!current?.id) return current;
        const fresh = (json.models as DigitalModel[] | undefined)?.find((model) => model.id === current.id);
        return fresh ? { ...current, cover_image_url: fresh.cover_image_url, gallery_images: fresh.gallery_images } : current;
      });
      setCategories(json.categories || []);
      setCollections(json.collections || []);
      setLicenses(json.licenses || []);
      setFiles(json.files || []);
      setEntitlements(json.entitlements || []);
      setDownloads(json.downloads || []);
      setGenerators(json.generators || []);
      setSettings(json.settings || null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Erro de conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOverview(defaultStudioPeriod());
  }, [fetchOverview]);

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingModel?.title || uploading) return;
    if (editingModel.active && (!editingModel.id || !files.some((file) => file.model_id === editingModel.id) || !editingModel.cover_image_url)) {
      toast.error('Salve como rascunho e adicione uma capa e pelo menos um arquivo antes de publicar.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/studio/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingModel),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Erro ao salvar modelo.');
        return;
      }
      toast.success('Modelo digital salvo com sucesso!');
      setEditingModel(json.model);
      await fetchOverview(period);
    } catch {
      toast.error('Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteModel = async (model: DigitalModel) => {
    if (!window.confirm(`Excluir “${model.title}” e seus arquivos? Esta ação não pode ser desfeita.`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/studio/models?id=${encodeURIComponent(model.id)}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao excluir modelo.');
      if (editingModel?.id === model.id) setEditingModel(null);
      toast.success('Modelo excluído.');
      await fetchOverview(period);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erro de conexão.'); }
    finally { setSaving(false); }
  };

  const handlePublish = async (model: DigitalModel) => {
    if (!model.active && (!model.cover_image_url || !files.some((file) => file.model_id === model.id))) {
      toast.error('Adicione uma capa e pelo menos um arquivo antes de publicar.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/studio/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...model, active: !model.active }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao publicar modelo.');
      if (editingModel?.id === model.id) setEditingModel(json.model);
      toast.success(model.active ? 'Modelo despublicado.' : 'Modelo publicado.');
      await fetchOverview(period);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erro de conexão.'); }
    finally { setSaving(false); }
  };

  const handleCopyLink = async (model: DigitalModel) => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/modelos-3d/${encodeURIComponent(model.slug)}`); toast.success('Link individual copiado.'); }
    catch { toast.error('Abra a página pública e copie o endereço do navegador.'); }
  };

  const updateStudio = async (url: string, body: unknown, message: string) => {
    setSaving(true);
    try {
      const res = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Não foi possível salvar as alterações.');
      toast.success(message);
      await fetchOverview(period);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erro de conexão.'); }
    finally { setSaving(false); }
  };

  const handleEntitlementStatus = (id: string, status: 'active' | 'revoked') => updateStudio('/api/admin/studio/entitlements', { id, status }, `Acesso atualizado para ${status}.`);
  const handleToggleGenerator = (gen: ModelGeneratorRecord) => updateStudio('/api/admin/studio/generators', { id: gen.id, active: !gen.active }, 'Status do gerador atualizado.');

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    await updateStudio('/api/admin/studio/generators', { kind: 'settings', ...settings }, 'Configurações do AM3D Studio salvas!');
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-heading font-bold text-gray-900">
              <Sparkles className="h-6 w-6 text-primary" />
              <span>AM3D Studio — Modelos Digitais & CAD</span>
            </h1>
            <p className="text-sm text-gray-500">
              Publique modelos gratuitos, organize arquivos e prepare experiências de personalização.
            </p>
          </div>
          <button
            type="button"
            disabled={uploading || saving || migrationNeeded}
            onClick={() =>
              beginEdit({
                title: '',
                description: '',
                is_free: true,
                price: 0,
                is_customizable: false,
                recommended_material: 'PLA / PETG',
                nozzle_diameter_mm: 0.4,
                layer_height_mm: 0.2,
                infill_percent: 20,
                supports_required: false,
                active: false,
                cover_image_url: '',
                gallery_images: [],
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Modelo Digital</span>
          </button>
        </div>

        {migrationNeeded && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <strong>Migração SQL Pendente:</strong> Execute o arquivo{' '}
              <code>202612030002_integracao_novo_site.sql</code> no SQL Editor do Supabase para ativar a persistência completa do catálogo, storage privado e liberações. Nenhum modelo demonstrativo será exibido.
            </div>
          </div>
        )}

        {loadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><span>{loadError}</span><button type="button" onClick={() => void fetchOverview(period)} className="rounded-xl border border-red-200 px-3 py-2 text-xs font-bold">Tentar novamente</button></div>}
        {stats && <StudioStatistics stats={stats} onPeriodChange={async (range) => { setPeriod(range); await fetchOverview(range); }} />}
        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
          {[
            { id: 'modelos', label: `Modelos (${models.length})` },
            { id: 'taxonomias', label: `Categorias & Coleções (${categories.length + collections.length})` },
            { id: 'liberacoes', label: `Liberações & Downloads (${entitlements.length})` },
            { id: 'geradores', label: `Geradores CAD & Ajustes (${generators.length})` },
          ].filter(t=>t.id!=='liberacoes'||settings?.digital_commerce_enabled).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                activeTab === t.id
                  ? 'bg-primary text-white'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        ) : (
          <>
            {activeTab === 'modelos' && (
              <div className="space-y-4">
                {editingModel && (
                  <form
                    id="studio-model-editor"
                    onSubmit={handleSaveModel}
                    className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-gray-900">
                        {editingModel.id ? 'Editar Modelo Digital' : 'Cadastrar Novo Modelo Digital'}
                      </h2>
                      <button
                        type="button"
                        disabled={saving || uploading}
                        onClick={() => setEditingModel(null)}
                        className="text-xs text-gray-500 hover:text-gray-900"
                      >
                        Cancelar
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-gray-600">Título *</label>
                        <input
                          required
                          value={editingModel.title || ''}
                          onChange={(e) =>
                            setEditingModel((p) => ({ ...(p || {}), title: e.target.value }))
                          }
                          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-gray-600">Subtítulo</label>
                        <input
                          value={editingModel.subtitle || ''}
                          onChange={(e) =>
                            setEditingModel((p) => ({ ...(p || {}), subtitle: e.target.value }))
                          }
                          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-gray-600">Categoria</label>
                        <select
                          value={editingModel.category_id || ''}
                          onChange={(e) =>
                            setEditingModel((p) => ({ ...(p || {}), category_id: e.target.value }))
                          }
                          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        >
                          <option value="">Selecione...</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-gray-600">Licença</label>
                        <select
                          value={editingModel.license_id || ''}
                          onChange={(e) =>
                            setEditingModel((p) => ({ ...(p || {}), license_id: e.target.value }))
                          }
                          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        >
                          <option value="">Selecione...</option>
                          {licenses.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      {settings?.digital_commerce_enabled && <div>
                        <label className="mb-1 block text-xs font-bold text-gray-600">Preço (R$ — 0 = Grátis)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={editingModel.price ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setEditingModel((p) => ({
                              ...(p || {}),
                              price: val,
                              is_free: val === 0,
                            }));
                          }}
                          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        />
                      </div>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-gray-600">Descrição</label>
                      <textarea
                        rows={3}
                        value={editingModel.description || ''}
                        onChange={(e) =>
                          setEditingModel((p) => ({ ...(p || {}), description: e.target.value }))
                        }
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                      />
                    </div>

                    <ModelMarkdownPreview text={editingModel.description} />
                    <StudioModelFields model={editingModel} collections={collections} generators={generators} onChange={(patch) => setEditingModel((current) => ({ ...current, ...patch }))} />
                    {editingModel.id ? <StudioAssetsManager key={editingModel.id} modelId={editingModel.id} coverUrl={editingModel.cover_image_url} images={images.filter((image) => image.model_id === editingModel.id)} files={files.filter((file) => file.model_id === editingModel.id)} onRefresh={() => fetchOverview(period)} onCoverChanged={(url) => setEditingModel((current) => ({ ...current, cover_image_url: url }))} onBusyChange={setUploading} onPrintMetadata={patch=>setEditingModel(current=>({...current,...patch}))} /> : <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600">Salve o rascunho para enviar fotos e arquivos. Depois, revise e publique.</p>}
                    {editingModel.id&&<PreparedDesignerPublisher key={`designer-${editingModel.id}`} modelId={editingModel.id} title={editingModel.title||''} files={files.filter(f=>f.model_id===editingModel.id)} onBusyChange={setUploading} onPublished={()=>setEditingModel(current=>({...current,is_customizable:true}))}/>}
                    <label className="block text-xs font-bold text-gray-600">Visibilidade<select disabled={!editingModel.id || uploading} value={editingModel.active ? 'published' : 'draft'} onChange={(event) => setEditingModel((current) => ({ ...current, active: event.target.value === 'published' }))} className="mt-1 block w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"><option value="draft">Rascunho — privado</option><option value="published">Publicado — visível no catálogo</option></select></label>
                    <button
                      type="submit"
                      disabled={saving || uploading || migrationNeeded}
                      className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white"
                    >
                      {saving ? 'Salvando...' : editingModel.active ? 'Salvar e publicar' : 'Salvar rascunho'}
                    </button>
                  </form>
                )}

                {!models.length && !loadError && <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-500">Nenhum modelo cadastrado. Crie um rascunho, envie fotos e arquivos e publique para compartilhar o link.</div>}
                <div className="grid grid-cols-1 gap-3">
                  {models.map((m) => {
                    const modelFiles = files.filter((f) => f.model_id === m.id);
                    return (
                      <div
                        key={m.id}
                        className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="break-words text-sm text-gray-900">{m.title}</strong>
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                                m.is_free
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {m.is_free ? 'Grátis' : settings?.digital_commerce_enabled ? `R$ ${Number(m.price).toFixed(2)}` : 'Comercial arquivado'}
                            </span>
                            <span className="rounded-lg bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-600">{m.active ? 'Publicado' : 'Rascunho'}</span>
                            {m.is_customizable && (
                              <span className="rounded-lg bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-primary">
                                {m.generator_slug?`Paramétrico (${m.generator_slug})`:'Personalizável · template'}
                              </span>
                            )}
                          </div>
                          <p className="break-all text-xs text-gray-500">
                            Slug: <code>/modelos-3d/{m.slug}</code> • Arquivos anexados: {modelFiles.length} • Downloads: {m.downloads_count}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button type="button" disabled={saving || uploading} onClick={() => void handlePublish(m)} className="rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40">{m.active ? 'Despublicar' : 'Publicar'}</button>
                          <button type="button" onClick={() => void handleCopyLink(m)} className="rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">Copiar link</button>
                          <a href={m.active ? `/modelos-3d/${encodeURIComponent(m.slug)}` : `/admin/studio/${m.id}/preview`} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">{m.active ? 'Visualizar' : 'Prévia privada'}</a>
                          <button
                            type="button"
                            disabled={saving || uploading}
                            onClick={() => beginEdit(m)}
                            className="rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={saving || uploading}
                            onClick={() => void handleDeleteModel(m)}
                            className="rounded-xl p-1.5 text-red-500 hover:bg-red-50"
                            title="Excluir"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'taxonomias' && <StudioTaxonomiesManager categories={categories} collections={collections} licenses={licenses} onRefresh={() => fetchOverview(period)} />}

            {activeTab === 'liberacoes' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
                  <h3 className="text-sm font-bold text-gray-900">Solicitações & Acessos</h3>
                  {entitlements.map((ent) => (
                    <div
                      key={ent.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 p-3 text-xs"
                    >
                      <div>
                        <p className="break-all font-bold text-gray-900">{ent.user_email || ent.user_id}</p>
                        <p className="text-gray-500">
                          {ent.digital_models?.title || ent.model_id} • <strong>{ent.status}</strong>
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleEntitlementStatus(ent.id, 'active')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Liberar
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleEntitlementStatus(ent.id, 'revoked')}
                          className="rounded-lg border border-gray-200 px-2.5 py-1 text-[11px] font-semibold text-gray-600"
                        >
                          Revogar
                        </button>
                      </div>
                    </div>
                  ))}
                  {entitlements.length === 0 && (
                    <p className="text-xs text-gray-500">Nenhuma solicitação de acesso registrada.</p>
                  )}
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-2">
                  <h3 className="text-sm font-bold text-gray-900">Últimos Downloads</h3>
                  {downloads.map((dl) => (
                    <div key={dl.id} className="flex justify-between text-xs py-1.5 border-b border-gray-100">
                      <span className="font-medium text-gray-800">
                        {dl.digital_models?.title || dl.model_id}
                      </span>
                      <span className="uppercase text-gray-400">{dl.format}</span>
                    </div>
                  ))}
                  {downloads.length === 0 && (
                    <p className="text-xs text-gray-500">Nenhum download registrado ainda.</p>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'geradores' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
                  <h3 className="text-sm font-bold text-gray-900">Geradores Paramétricos (CAD Browser)</h3>
                  {generators.map((g) => (
                    <div
                      key={g.id}
                      className="flex items-center justify-between rounded-xl border border-gray-100 p-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-gray-900">{g.name}</p>
                        <p className="text-gray-500">{g.description}</p>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleToggleGenerator(g)}
                        className={`rounded-xl px-3 py-1.5 font-bold ${
                          g.active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {g.active ? 'Ativo' : 'Pausado'}
                      </button>
                    </div>
                  ))}
                </div>

                {settings && (
                  <form
                    onSubmit={handleSaveSettings}
                    className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3"
                  >
                    <h3 className="text-sm font-bold text-gray-900">Configurações Gerais do Studio</h3>
                    <label className="block text-xs font-bold text-gray-600">Nome do Studio<input value={settings.studio_name} onChange={(event) => setSettings({ ...settings, studio_name: event.target.value })} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" /></label>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-gray-600">Título da Home Studio</label>
                      <input
                        value={settings.hero_title}
                        onChange={(e) => setSettings({ ...settings, hero_title: e.target.value })}
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-gray-600">Subtítulo</label>
                      <textarea
                        rows={2}
                        value={settings.hero_subtitle}
                        onChange={(e) => setSettings({ ...settings, hero_subtitle: e.target.value })}
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                      />
                    </div>
                    {settings.digital_commerce_enabled && <label className="block text-xs font-bold text-gray-600">Mensagem para solicitações comerciais<textarea rows={2} value={settings.whatsapp_commercial_text || ''} onChange={(event) => setSettings({ ...settings, whatsapp_commercial_text: event.target.value })} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" /></label>}
                    <div className="flex flex-wrap gap-4 text-xs text-gray-600">
                      <label className="flex items-center gap-2"><input type="checkbox" checked={settings.enable_customizer} onChange={(event) => setSettings({ ...settings, enable_customizer: event.target.checked })} className="accent-primary" />Personalizador ativo</label>
                      <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(settings.digital_commerce_enabled)} onChange={(event) => setSettings({ ...settings, digital_commerce_enabled: event.target.checked })} className="accent-primary" />Ativar recursos comerciais digitais</label>
                      {settings.digital_commerce_enabled && <label className="flex items-center gap-2"><input type="checkbox" checked={settings.enable_paid_requests} onChange={(event) => setSettings({ ...settings, enable_paid_requests: event.target.checked })} className="accent-primary" />Permitir solicitações comerciais</label>}
                    </div>
                    <fieldset disabled className="rounded-xl border border-gray-200 p-4"><legend className="px-1 text-sm font-semibold">Sistema de créditos</legend><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={false} readOnly/>Desativado — ativação indisponível</label><p className="mt-2 text-xs text-gray-500">Independente da loja física. Exige entrega controlada pelo servidor, cobrança atômica e auditoria antes da ativação. Não há pagamentos ou desconto de saldo nesta versão.</p></fieldset>
                    <button type="submit" disabled={saving} className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-40">Salvar Configurações</button>
                  </form>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}
