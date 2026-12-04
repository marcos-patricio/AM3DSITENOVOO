'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { formatStudioBytes } from './StudioAssetsManager';

export interface StudioStats {
  total_models: number;
  published_models: number;
  draft_models: number;
  total_downloads: number;
  period_downloads: number;
  storage_bytes: number | null;
  ranking: Array<{ id: string; title: string; downloads: number }>;
  daily: Array<{ day: string; downloads: number }>;
}

export function defaultStudioPeriod() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 29);
  const day = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { from: day(start), to: day(end) };
}

export default function StudioStatistics({ stats, onPeriodChange }: { stats: StudioStats; onPeriodChange: (period: { from: string; to: string }) => Promise<void> }) {
  const [period, setPeriod] = useState(defaultStudioPeriod);
  const [busy, setBusy] = useState(false);
  const indicators: Array<[string, string | number]> = [
    ['Modelos cadastrados', Number(stats.total_models)],
    ['Publicados', Number(stats.published_models)],
    ['Rascunhos', Number(stats.draft_models)],
    ['Total de downloads', Number(stats.total_downloads)],
    ['Downloads no período', Number(stats.period_downloads)],
    ['Armazenamento', stats.storage_bytes === null ? 'Indisponível' : formatStudioBytes(Number(stats.storage_bytes))],
  ];
  return <section aria-label="Estatísticas reais dos modelos" className="space-y-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">{indicators.map(([label, value]) => <div key={label} className="rounded-2xl border border-gray-200 bg-white p-4"><p className="text-[11px] font-semibold text-gray-500">{label}</p><p className="mt-2 text-xl font-bold text-gray-900">{typeof value === 'number' ? value.toLocaleString('pt-BR') : value}</p></div>)}</div>
    <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-4" onSubmit={async (event) => {
      event.preventDefault();
      if (!period.from || !period.to || period.from > period.to || new Date(period.to).getTime() - new Date(period.from).getTime() > 365 * 86400000) { toast.error('Selecione um período válido de até 366 dias.'); return; }
      setBusy(true);
      try { await onPeriodChange(period); } finally { setBusy(false); }
    }}>
      <label className="text-xs font-bold text-gray-600">Período inicial<input type="date" required value={period.from} max={period.to} onChange={(event) => setPeriod((current) => ({ ...current, from: event.target.value }))} className="mt-1 block rounded-xl border border-gray-200 px-3 py-2 text-sm" /></label>
      <label className="text-xs font-bold text-gray-600">Período final<input type="date" required value={period.to} min={period.from} onChange={(event) => setPeriod((current) => ({ ...current, to: event.target.value }))} className="mt-1 block rounded-xl border border-gray-200 px-3 py-2 text-sm" /></label>
      <button type="submit" disabled={busy} className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 disabled:opacity-40">{busy ? 'Atualizando...' : 'Atualizar estatísticas'}</button>
    </form>
    <div className="grid gap-3 md:grid-cols-2">
      <details className="rounded-2xl border border-gray-200 bg-white p-4"><summary className="cursor-pointer text-sm font-bold text-gray-900">Modelos mais baixados no período</summary><div className="mt-3 space-y-2">{stats.ranking?.length ? stats.ranking.map((item, index) => <div key={item.id} className="flex justify-between gap-3 text-xs"><span>{index + 1}. {item.title}</span><strong>{Number(item.downloads).toLocaleString('pt-BR')}</strong></div>) : <p className="text-xs text-gray-500">Nenhum download no período selecionado.</p>}</div></details>
      <details className="rounded-2xl border border-gray-200 bg-white p-4"><summary className="cursor-pointer text-sm font-bold text-gray-900">Downloads por dia</summary><div className="mt-3 max-h-48 space-y-2 overflow-y-auto">{stats.daily?.length ? stats.daily.map((item) => <div key={item.day} className="flex justify-between gap-3 text-xs"><span>{new Date(`${item.day.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR')}</span><strong>{Number(item.downloads).toLocaleString('pt-BR')}</strong></div>) : <p className="text-xs text-gray-500">Sem registros neste período.</p>}</div></details>
    </div>
  </section>;
}
