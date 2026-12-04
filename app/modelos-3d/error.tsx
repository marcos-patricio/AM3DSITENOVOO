'use client';

import StoreLayout from '@/components/store/StoreLayout';
export default function StudioError({ reset }: { reset: () => void }) {
  return <StoreLayout><div className="mx-auto max-w-xl px-5 py-20 text-center"><h1 className="text-xl font-bold">Não foi possível carregar os modelos</h1><p className="my-4 text-sm opacity-70">O catálogo está temporariamente indisponível. Tente novamente em instantes.</p><button onClick={reset} className="rounded-xl bg-primary px-5 py-3 font-bold text-white">Tentar novamente</button></div></StoreLayout>;
}
