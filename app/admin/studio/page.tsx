'use client';

import React, { useEffect, useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import {
  AlertTriangle,
  CheckCircle2,
  FolderPlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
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
  const [editingModel, setEditingModel] = useState<Partial<DigitalModel> | null>(null);
  const [newTaxName, setNewTaxName] = useState('');
  const [newTaxType, setNewTaxType] = useState<'category' | 'collection'>('category');

  const fetchOverview = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/studio/overview');
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Erro ao carregar AM3D Studio.');
        return;
      }
      setMigrationNeeded(Boolean(json.migrationNeeded));
      setModels(json.models || []);
      setCategories(json.categories || []);
      setCollections(json.collections || []);
      setLicenses(json.licenses || []);
      setFiles(json.files || []);
      setEntitlements(json.entitlements || []);
      setDownloads(json.downloads || []);
      setGenerators(json.generators || []);
      setSettings(json.settings || null);
    } catch {
      toast.error('Erro de conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingModel?.title) return;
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
      setEditingModel(null);
      fetchOverview();
    } catch {
      toast.error('Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadCover = async (file: File) => {
    const fd = new FormData();
    fd.append('kind', 'cover_image');
    fd.append('file', file);
    const res = await fetch('/api/admin/studio/files', { method: 'POST', body: fd });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Erro ao subir imagem.');
      return;
    }
    setEditingModel((prev) => ({ ...(prev || {}), cover_image_url: json.url }));
    toast.success('Capa enviada para o bucket público studio-images!');
  };

  const handleUploadDigitalFile = async (modelId: string, file: File) => {
    const fd = new FormData();
    fd.append('kind', 'digital_file');
    fd.append('modelId', modelId);
    fd.append('isPrimary', 'true');
    fd.append('file', file);
    const res = await fetch('/api/admin/studio/files', { method: 'POST', body: fd });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Erro ao anexar STL/3MF/ZIP.');
      return;
    }
    toast.success(`Arquivo ${file.name} salvo no bucket privado digital-files!`);
    fetchOverview();
  };

  const handleDeleteModel = async (id: string) => {
    const res = await fetch(`/api/admin/studio/models?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      toast.success('Modelo removido.');
      fetchOverview();
    }
  };

  const handleCreateTaxonomy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaxName.trim()) return;
    const res = await fetch('/api/admin/studio/taxonomies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: newTaxType, name: newTaxName.trim() }),
    });
    if (res.ok) {
      toast.success('Registro salvo!');
      setNewTaxName('');
      fetchOverview();
    }
  };

  const handleEntitlementStatus = async (id: string, status: 'active' | 'revoked') => {
    const res = await fetch('/api/admin/studio/entitlements', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      toast.success(`Acesso atualizado para ${status}.`);
      fetchOverview();
    }
  };

  const handleToggleGenerator = async (gen: ModelGeneratorRecord) => {
    const res = await fetch('/api/admin/studio/generators', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: gen.id, active: !gen.active }),
    });
    if (res.ok) {
      toast.success('Status do gerador atualizado.');
      fetchOverview();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await fetch('/api/admin/studio/generators', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'settings', ...settings }),
    });
    if (res.ok) toast.success('Configurações do AM3D Studio salvas!');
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
              Gerencie arquivos STL/3MF privados, categorias digitais, liberações premium e geradores paramétricos.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditingModel({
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
                active: true,
                cover_image_url: '/images/studio/model-desk-organizer.svg',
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
              <code>supabase_migration_am3d_studio.sql</code> no SQL Editor do Supabase para ativar a persistência completa do catálogo, storage privado e liberações. Enquanto isso, dados demonstrativos estão sendo exibidos.
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
          {[
            { id: 'modelos', label: `Modelos (${models.length})` },
            { id: 'taxonomias', label: `Categorias & Coleções (${categories.length + collections.length})` },
            { id: 'liberacoes', label: `Liberações & Downloads (${entitlements.length})` },
            { id: 'geradores', label: `Geradores CAD & Ajustes (${generators.length})` },
          ].map((t) => (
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
                    onSubmit={handleSaveModel}
                    className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-gray-900">
                        {editingModel.id ? 'Editar Modelo Digital' : 'Cadastrar Novo Modelo Digital'}
                      </h2>
                      <button
                        type="button"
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
                      <div>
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
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-gray-600">
                          Capa (URL ou Upload)
                        </label>
                        <div className="flex gap-2">
                          <input
                            value={editingModel.cover_image_url || ''}
                            onChange={(e) =>
                              setEditingModel((p) => ({
                                ...(p || {}),
                                cover_image_url: e.target.value,
                              }))
                            }
                            className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm"
                          />
                          <label className="cursor-pointer rounded-xl border border-gray-200 px-3 py-2 text-xs font-bold hover:bg-gray-50">
                            <Upload className="h-4 w-4" />
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadCover(f);
                              }}
                            />
                          </label>
                        </div>
                      </div>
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

                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white"
                    >
                      {saving ? 'Salvando...' : 'Salvar Modelo'}
                    </button>
                  </form>
                )}

                <div className="grid grid-cols-1 gap-3">
                  {models.map((m) => {
                    const modelFiles = files.filter((f) => f.model_id === m.id);
                    return (
                      <div
                        key={m.id}
                        className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-sm text-gray-900">{m.title}</strong>
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                                m.is_free
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {m.is_free ? 'Grátis' : `R$ ${Number(m.price).toFixed(2)}`}
                            </span>
                            {m.is_customizable && (
                              <span className="rounded-lg bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-primary">
                                Paramétrico ({m.generator_slug})
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500">
                            Slug: <code>/modelos-3d/{m.slug}</code> • Arquivos anexados: {modelFiles.length} • Downloads: {m.downloads_count}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100">
                            <Upload className="h-3.5 w-3.5 text-primary" />
                            <span>Subir STL / 3MF / ZIP</span>
                            <input
                              type="file"
                              accept=".stl,.3mf,.zip"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadDigitalFile(m.id, f);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setEditingModel(m)}
                            className="rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteModel(m.id)}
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

            {activeTab === 'taxonomias' && (
              <div className="space-y-5">
                <form
                  onSubmit={handleCreateTaxonomy}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4"
                >
                  <select
                    value={newTaxType}
                    onChange={(e) => setNewTaxType(e.target.value as 'category' | 'collection')}
                    className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
                  >
                    <option value="category">Nova Categoria Digital</option>
                    <option value="collection">Nova Coleção</option>
                  </select>
                  <input
                    value={newTaxName}
                    onChange={(e) => setNewTaxName(e.target.value)}
                    placeholder="Nome da categoria ou coleção"
                    className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white"
                  >
                    <FolderPlus className="h-4 w-4" />
                    <span>Adicionar</span>
                  </button>
                </form>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-2">
                    <h3 className="text-sm font-bold text-gray-900">Categorias Digitais</h3>
                    {categories.map((c) => (
                      <div key={c.id} className="flex justify-between text-xs py-1 border-b border-gray-100">
                        <span className="font-semibold text-gray-800">{c.name}</span>
                        <code className="text-gray-400">{c.slug}</code>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-2">
                    <h3 className="text-sm font-bold text-gray-900">Coleções</h3>
                    {collections.map((c) => (
                      <div key={c.id} className="flex justify-between text-xs py-1 border-b border-gray-100">
                        <span className="font-semibold text-gray-800">{c.name}</span>
                        <code className="text-gray-400">{c.slug}</code>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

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
                        <p className="font-bold text-gray-900">{ent.user_email || ent.user_id}</p>
                        <p className="text-gray-500">
                          {ent.digital_models?.title || ent.model_id} • <strong>{ent.status}</strong>
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEntitlementStatus(ent.id, 'active')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Liberar
                        </button>
                        <button
                          type="button"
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
                    <button
                      type="submit"
                      className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white"
                    >
                      Salvar Configurações
                    </button>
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
