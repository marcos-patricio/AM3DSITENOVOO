export default function StudioLoading() {
  return <div role="status" aria-label="Carregando modelos" className="mx-auto grid max-w-7xl animate-pulse grid-cols-2 gap-4 p-6 md:grid-cols-3">{[1,2,3,4,5,6].map(i => <div key={i} className="aspect-square rounded-2xl bg-zinc-500/15" />)}<span className="sr-only">Carregando modelos...</span></div>;
}
