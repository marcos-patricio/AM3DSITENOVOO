import ModelMarkdown from '@/components/studio/ModelMarkdown';

export default function ModelMarkdownPreview({ text }: { text: string | null | undefined }) {
  return <details className="mt-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-gray-700">
    <summary className="cursor-pointer text-xs font-semibold">Pré-visualizar formatação</summary>
    <p className="my-2 text-xs text-gray-500">Markdown: **negrito**, *itálico*, títulos, listas e links. HTML não é executado.</p>
    {text ? <ModelMarkdown>{text}</ModelMarkdown> : <p className="text-xs text-gray-500">Digite o texto para visualizar.</p>}
  </details>;
}
