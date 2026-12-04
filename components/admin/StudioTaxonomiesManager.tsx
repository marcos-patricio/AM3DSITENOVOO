'use client';

import { useState, type FormEvent } from 'react';
import { FolderPlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { DigitalCategory, DigitalCollection, DigitalLicense } from '@/lib/types';

type TaxonomyType = 'category' | 'collection' | 'license';
interface TaxonomyDraft {
  id?: string;
  type: TaxonomyType;
  name: string;
  slug: string;
  code: string;
  description: string;
  summary: string;
  license_type: 'personal' | 'commercial';
  attribution_required: boolean;
  active: boolean;
}
const empty = (): TaxonomyDraft => ({ type: 'category', name: '', slug: '', code: '', description: '', summary: '', license_type: 'personal', attribution_required: false, active: true });
const inputClass = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm';
const buttonClass = 'rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40';

export default function StudioTaxonomiesManager({ categories, collections, licenses, onRefresh }: { categories: DigitalCategory[]; collections: DigitalCollection[]; licenses: DigitalLicense[]; onRefresh: () => Promise<void> }) {
  const [draft, setDraft] = useState<TaxonomyDraft>(empty);
  const [busy, setBusy] = useState(false);

  const request = async (method: string, body?: unknown, query = '') => {
    const response = await fetch(`/api/admin/studio/taxonomies${query}`, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || 'Não foi possível atualizar o registro.');
  };

  const edit = (type: TaxonomyType, item: DigitalCategory | DigitalCollection | DigitalLicense) => {
    setDraft({ ...empty(), ...item, type, slug: 'slug' in item ? item.slug : '', code: 'code' in item ? item.code : '', description: 'description' in item ? item.description || '' : '', summary: 'summary' in item ? item.summary : '', license_type: 'license_type' in item ? item.license_type : 'personal', attribution_required: 'attribution_required' in item ? Boolean(item.attribution_required) : false });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim()) return;
    setBusy(true);
    try { await request('POST', draft); setDraft(empty()); await onRefresh(); toast.success('Registro salvo.'); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Erro de conexão.'); }
    finally { setBusy(false); }
  };

  const remove = async (type: TaxonomyType, item: { id: string; name: string }) => {
    if (!window.confirm(`Excluir “${item.name}”? Os modelos serão preservados.`)) return;
    setBusy(true);
    try { await request('DELETE', undefined, `?id=${encodeURIComponent(item.id)}&type=${type}`); if (draft.id === item.id) setDraft(empty()); await onRefresh(); toast.success('Registro excluído.'); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Erro de conexão.'); }
    finally { setBusy(false); }
  };

  return <div className="space-y-5">
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-bold text-gray-900">{draft.id ? 'Editar registro' : 'Adicionar categoria, coleção ou licença'}</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-xs font-bold text-gray-600">Tipo<select disabled={Boolean(draft.id) || busy} value={draft.type} onChange={(event) => setDraft((current) => ({ ...current, type: event.target.value as TaxonomyType }))} className={`mt-1 ${inputClass}`}><option value="category">Categoria</option><option value="collection">Coleção</option><option value="license">Licença</option></select></label>
        <label className="text-xs font-bold text-gray-600">Nome<input required maxLength={120} value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} className={`mt-1 ${inputClass}`} /></label>
        <label className="text-xs font-bold text-gray-600">{draft.type === 'license' ? 'Código' : 'Endereço personalizado'}<input value={draft.type === 'license' ? draft.code : draft.slug} onChange={(event) => setDraft((current) => ({ ...current, [draft.type === 'license' ? 'code' : 'slug']: event.target.value }))} className={`mt-1 ${inputClass}`} /></label>
      </div>
      <label className="block text-xs font-bold text-gray-600">{draft.type === 'license' ? 'Condições da licença' : 'Descrição'}<textarea rows={2} maxLength={5000} value={draft.type === 'license' ? draft.summary : draft.description} onChange={(event) => setDraft((current) => ({ ...current, [draft.type === 'license' ? 'summary' : 'description']: event.target.value }))} className={`mt-1 ${inputClass}`} /></label>
      {draft.type === 'license' && <div className="flex flex-wrap items-center gap-4"><label className="text-xs font-bold text-gray-600">Permissão de uso<select value={draft.license_type} onChange={(event) => setDraft((current) => ({ ...current, license_type: event.target.value as 'personal' | 'commercial' }))} className={`mt-1 ${inputClass}`}><option value="personal">Pessoal</option><option value="commercial">Comercial</option></select></label><label className="flex items-center gap-2 text-xs text-gray-600"><input type="checkbox" checked={draft.attribution_required} onChange={(event) => setDraft((current) => ({ ...current, attribution_required: event.target.checked }))} />Exige atribuição</label></div>}
      <div className="flex flex-wrap items-center gap-3"><label className="mr-auto flex items-center gap-2 text-xs text-gray-600"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft((current) => ({ ...current, active: event.target.checked }))} />Ativo</label>{draft.id && <button type="button" disabled={busy} className={buttonClass} onClick={() => setDraft(empty())}>Cancelar edição</button>}<button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-40"><FolderPlus className="h-4 w-4" />{busy ? 'Salvando...' : 'Salvar registro'}</button></div>
    </form>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">{([{ type: 'category', label: 'Categorias digitais', items: categories }, { type: 'collection', label: 'Coleções', items: collections }, { type: 'license', label: 'Licenças', items: licenses }] as const).map((group) => <div key={group.type} className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4"><h3 className="text-sm font-bold text-gray-900">{group.label}</h3>{group.items.map((item) => <div key={item.id} className="flex items-center justify-between gap-2 border-b border-gray-100 py-2"><div className="min-w-0"><p className="truncate text-xs font-semibold text-gray-800">{item.name}</p><p className="text-[11px] text-gray-400">{item.active ? 'Ativo' : 'Inativo'}</p></div><div className="flex gap-1"><button type="button" className={buttonClass} disabled={busy} onClick={() => edit(group.type, item)}>Editar</button><button type="button" className="rounded-lg p-2 text-red-500" disabled={busy} aria-label={`Excluir ${item.name}`} onClick={() => void remove(group.type, item)}><Trash2 className="h-3.5 w-3.5" /></button></div></div>)}{!group.items.length && <p className="text-xs text-gray-500">Nenhum registro cadastrado.</p>}</div>)}</div>
  </div>;
}
