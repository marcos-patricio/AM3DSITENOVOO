import JsonLd from './JsonLd';
import { PRINTING_FAQS } from '@/lib/seo';

export default function PrintingFaq() {
  return <section aria-labelledby="printing-faq" className="mx-auto max-w-5xl px-4 py-8 max-md:text-white">
    <h2 id="printing-faq" className="mb-4 text-xl font-bold">Perguntas frequentes</h2>
    <div className="space-y-3">{PRINTING_FAQS.map(faq => <details key={faq.question} className="rounded-xl border border-current/15 p-4"><summary className="cursor-pointer font-semibold">{faq.question}</summary><p className="mt-3 text-sm leading-relaxed">{faq.answer}</p></details>)}</div>
    <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: PRINTING_FAQS.map(faq => ({ '@type': 'Question', name: faq.question, acceptedAnswer: { '@type': 'Answer', text: faq.answer } })) }} />
  </section>;
}
