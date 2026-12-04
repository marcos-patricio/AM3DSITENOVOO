'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import type { StoreSettings } from '@/lib/types';
import { buildWhatsAppLink } from '@/lib/whatsapp';

export default function QuickQuoteContact({ settings, initialDescription = '' }: { settings: StoreSettings; initialDescription?: string }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState(initialDescription);
  const whatsappUrl = buildWhatsAppLink(settings.whatsapp, [
    'Olá! Gostaria de conversar sobre uma ideia de impressão 3D.',
    name.trim() ? `Meu nome é ${name.trim()}.` : '', description.trim(),
  ].filter(Boolean).join('\n\n'));
  const field = 'mt-2 w-full rounded-xl border border-white/15 bg-[#161616] px-4 py-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-primary md:border-gray-200 md:bg-gray-50 md:text-gray-900';

  return <section className="mx-auto max-w-3xl space-y-6 py-6 md:px-6 md:py-12">
    <header className="space-y-2"><h1 className="text-2xl font-bold md:text-4xl">Orçamento Rápido</h1><p className="text-sm opacity-70">Conte sua ideia e converse com a AM3DBR pelo WhatsApp. Referências e arquivos podem ser enviados durante a conversa.</p></header>
    <div className="space-y-5 rounded-2xl border border-white/10 bg-[#1f1f1f] p-5 md:border-gray-200 md:bg-white md:p-8">
      <label className="block text-sm font-medium">Seu nome<input autoComplete="name" maxLength={120} value={name} onChange={e => setName(e.target.value)} className={field}/></label>
      <label className="block text-sm font-medium">Sua ideia<textarea rows={5} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} placeholder="Descreva o que você gostaria de criar." className={field}/></label>
      {whatsappUrl ? <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-center text-sm font-semibold text-white focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><MessageCircle className="h-5 w-5"/>Conversar no WhatsApp</a> : <Link href="/contato" className="flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white">Ver canais de contato</Link>}
    </div>
  </section>;
}
