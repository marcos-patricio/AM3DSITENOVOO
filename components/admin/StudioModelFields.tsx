'use client';

import type { ReactNode } from 'react';
import ModelMarkdownPreview from './ModelMarkdownPreview';
import type { DigitalCollection, DigitalModel, ModelGeneratorRecord } from '@/lib/types';

type Draft = Partial<DigitalModel>;
const inputClass = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm';
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs font-bold text-gray-600">{label}</span>{children}</label>;
}

export default function StudioModelFields({ model, collections, generators, onChange }: {
  model: Draft;
  collections: DigitalCollection[];
  generators: ModelGeneratorRecord[];
  onChange: (patch: Draft) => void;
}) {
  return <div className="space-y-4">
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field label="Endereço personalizado"><input value={model.slug || ''} maxLength={80} placeholder="suporte-celular" onChange={(event) => onChange({ slug: event.target.value })} className={inputClass} /><span className="mt-1 block text-[11px] text-gray-400">/modelos-3d/{model.slug || 'nome-do-modelo'} · preserve os endereços já compartilhados.</span></Field>
      <Field label="Coleção"><select value={model.collection_id || ''} onChange={(event) => onChange({ collection_id: event.target.value || null })} className={inputClass}><option value="">Sem coleção</option>{collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select></Field>
      <Field label="Autor"><input maxLength={160} value={model.author || ''} onChange={(event) => onChange({ author: event.target.value })} className={inputClass} /></Field>
      <Field label="Link da licença / autoria"><input type="url" placeholder="https://..." value={model.license_url || ''} onChange={(event) => onChange({ license_url: event.target.value })} className={inputClass} /></Field>
    </div>
    <Field label="Créditos e condições de uso"><textarea rows={2} maxLength={2000} value={model.credits || ''} onChange={(event) => onChange({ credits: event.target.value })} className={inputClass} /></Field><ModelMarkdownPreview text={model.credits} />
    <Field label="Licença (texto)"><textarea rows={2} maxLength={2000} value={model.license_text || ''} onChange={(event) => onChange({ license_text: event.target.value })} className={inputClass} /></Field><ModelMarkdownPreview text={model.license_text} />
    <Field label="Tags (separadas por vírgulas)"><input value={(model.tags || []).join(', ')} onChange={(event) => onChange({ tags: event.target.value.split(',').map((tag) => tag.trimStart()) })} className={inputClass} /></Field>
    <fieldset className="space-y-4 rounded-2xl border border-gray-200 p-4">
      <legend className="px-2 text-sm font-bold text-gray-900">Configurações recomendadas de impressão</legend>
      {(model.nozzle_text || model.layer_height_text || model.supports_text) && <p className="text-xs text-gray-500">Orientações importadas: bico {model.nozzle_text || '—'}, camada {model.layer_height_text || '—'}, suportes {model.supports_text || '—'}. Ao editar um campo abaixo, o novo valor passa a ser usado.</p>}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Field label="Material"><input maxLength={120} value={model.recommended_material || ''} onChange={(event) => onChange({ recommended_material: event.target.value })} className={inputClass} /></Field>
        <Field label="Bico (mm)"><input type="number" min="0.1" max="5" step="0.05" value={model.nozzle_diameter_mm ?? 0.4} onChange={(event) => onChange({ nozzle_diameter_mm: Number(event.target.value), nozzle_text: '' })} className={inputClass} /></Field>
        <Field label="Camada (mm)"><input type="number" min="0.01" max="5" step="0.01" value={model.layer_height_mm ?? 0.2} onChange={(event) => onChange({ layer_height_mm: Number(event.target.value), layer_height_text: '' })} className={inputClass} /></Field>
        <Field label="Preenchimento (%)"><input type="number" min="0" max="100" value={model.infill_percent ?? 20} onChange={(event) => onChange({ infill_percent: Number(event.target.value) })} className={inputClass} /></Field>
        <Field label="Dimensões (mm)"><input maxLength={160} value={model.dimensions_mm || ''} onChange={(event) => onChange({ dimensions_mm: event.target.value })} className={inputClass} /></Field>
        <Field label="Peso estimado (g)"><input type="number" min="0" step="0.1" value={model.estimated_weight_g ?? ''} onChange={(event) => onChange({ estimated_weight_g: event.target.value === '' ? undefined : Number(event.target.value) })} className={inputClass} /></Field>
        <Field label="Tempo estimado (min)"><input type="number" min="0" value={model.estimated_print_minutes ?? ''} onChange={(event) => onChange({ estimated_print_minutes: event.target.value === '' ? undefined : Number(event.target.value) })} className={inputClass} /></Field>
        <label className="flex items-center gap-2 text-xs font-semibold text-gray-700"><input type="checkbox" checked={Boolean(model.supports_required)} onChange={(event) => onChange({ supports_required: event.target.checked, supports_text: '' })} className="accent-primary" />Precisa de suportes</label>
      </div>
      <Field label="Instruções e observações"><textarea rows={3} maxLength={10000} value={model.print_instructions || ''} onChange={(event) => onChange({ print_instructions: event.target.value })} className={inputClass} /></Field><ModelMarkdownPreview text={model.print_instructions} />
    </fieldset>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field label="Gerador paramétrico"><select value={model.generator_slug || ''} onChange={(event) => onChange({ generator_slug: event.target.value || null, is_customizable: Boolean(event.target.value) })} className={inputClass}><option value="">Sem gerador paramétrico (pode usar template)</option>{generators.map((generator) => <option key={generator.id} value={generator.slug}>{generator.name}</option>)}</select></Field>
      <Field label="Ordem no catálogo"><input type="number" value={model.sort_order ?? 0} onChange={(event) => onChange({ sort_order: Number(event.target.value) })} className={inputClass} /></Field>
    </div>
    <div className="flex flex-wrap gap-5 text-xs font-semibold text-gray-700">
      <label className="flex items-center gap-2"><input type="checkbox" checked={model.original_download_allowed!==false} onChange={e=>onChange({original_download_allowed:e.target.checked})} className="accent-primary"/>Download original permitido</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(model.is_customizable)} onChange={e=>onChange({is_customizable:e.target.checked})} className="accent-primary"/>Personalização ativa (exige template publicado ou gerador)</label>
      <a href="/admin/studio/templates" className="text-primary underline">Preparar ou associar template deste modelo</a>
      <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(model.featured)} onChange={(event) => onChange({ featured: event.target.checked })} className="accent-primary" />Em destaque</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(model.is_new)} onChange={(event) => onChange({ is_new: event.target.checked })} className="accent-primary" />Novidade</label>
    </div>
  </div>;
}
