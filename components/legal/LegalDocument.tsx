import type { ReactNode } from 'react';
import Link from 'next/link';
import StoreLayout from '@/components/store/StoreLayout';

export type LegalSection = { id: string; title: string; content: ReactNode };

export default function LegalDocument({ title, introduction, sections, related }: {
  title: string;
  introduction: string;
  sections: LegalSection[];
  related: { href: string; label: string };
}) {
  return (
    <StoreLayout>
      <article className="mx-auto max-w-6xl px-1 pb-8 pt-5 md:px-8 md:py-14">
        <header className="max-w-3xl border-b border-white/10 pb-8 md:border-gray-200">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[#ffad47] md:text-orange-700">AM3DBR · Informações</p>
          <h1 className="font-heading text-3xl font-semibold leading-tight tracking-tight md:text-5xl">{title}</h1>
          <p className="mt-4 text-base leading-7 text-white/70 md:text-gray-600">{introduction}</p>
          <p className="mt-5 text-xs text-white/50 md:text-gray-500">Última atualização: <time dateTime="2026-12-05">5 de dezembro de 2026</time></p>
        </header>
        <div className="mt-8 grid gap-9 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
          <nav aria-label="Nesta página" className="self-start rounded-2xl border border-white/10 p-5 md:border-gray-200 md:bg-gray-50 lg:sticky lg:top-24">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/55 md:text-gray-500">Nesta página</p>
            <ol className="grid gap-x-5 sm:grid-cols-2 lg:grid-cols-1">
              {sections.map((section, index) => <li key={section.id}><a href={`#${section.id}`} className="flex min-h-11 items-center gap-2 rounded-sm py-2 text-sm text-white/75 hover:text-[#ffad47] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary md:text-gray-600 md:hover:text-orange-700"><span className="text-xs opacity-50" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{section.title}</a></li>)}
            </ol>
          </nav>
          <div className="min-w-0 max-w-3xl space-y-9">
            {sections.map(section => <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-28">
              <h2 id={`${section.id}-title`} className="mb-3 font-heading text-xl font-semibold leading-7 md:text-2xl">{section.title}</h2>
              <div className="space-y-4 break-words text-[15px] leading-7 text-white/75 md:text-gray-600 [&_a]:underline [&_a]:decoration-orange-400/50 [&_a]:underline-offset-4 [&_a:hover]:decoration-orange-400 [&_li]:mt-2 [&_strong]:font-semibold [&_strong]:text-white md:[&_strong]:text-gray-900 [&_ul]:list-disc [&_ul]:pl-5">
                {section.content}
              </div>
            </section>)}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 md:border-gray-200">
              <Link href={related.href} className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-[#ffad47] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary md:text-orange-700">{related.label} →</Link>
              <Link href="/" className="inline-flex min-h-11 items-center text-sm text-white/60 hover:underline md:text-gray-500">Voltar ao início</Link>
            </div>
          </div>
        </div>
      </article>
    </StoreLayout>
  );
}
