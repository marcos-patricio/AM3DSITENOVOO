import type { Metadata } from 'next';
import Link from 'next/link';
import BrandLogo from '@/components/brand/BrandLogo';
import { emailConfirmationInput, emailRedirectNext } from '@/lib/auth-email';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Confirmar acesso | AM3DBR', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** GET never consumes a token: scanners and prefetchers see only this form. */
export default async function ConfirmEmail({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
  const query = await searchParams;
  const input = emailConfirmationInput(query.token_hash, query.type, query.next ?? emailRedirectNext(query.redirect_to, process.env.SITE_URL || ''));
  const recovery = input?.type === 'recovery';
  return <main className="mx-auto flex min-h-[75vh] max-w-lg flex-col justify-center px-5 py-12">
    <section className="rounded-2xl border border-current/15 p-6 sm:p-8">
      <BrandLogo size="footer" className="mx-auto mb-6" />
      <h1 className="text-center text-2xl font-semibold">{input ? recovery ? 'Recuperar sua senha' : 'Confirmar seu e-mail' : 'Link de acesso inválido'}</h1>
      {input ? <>
        <p className="mt-4 text-sm leading-relaxed opacity-75">{recovery ? 'Continue para validar este link e definir uma nova senha.' : 'Continue para confirmar seu cadastro e acessar a conta associada a este link.'} Se você não solicitou este e-mail, feche esta página.</p>
        <form action="/auth/confirm/complete" method="post" className="mt-6">
          <input type="hidden" name="token_hash" value={input.token_hash} />
          <input type="hidden" name="type" value={input.type} />
          <input type="hidden" name="next" value={input.next} />
          <button type="submit" className="min-h-12 w-full rounded-lg bg-orange-600 px-5 py-3 font-semibold text-white hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-600">{recovery ? 'Continuar para nova senha' : 'Confirmar e acessar'}</button>
        </form>
        <p className="mt-4 text-xs leading-relaxed opacity-65">O link é pessoal e só pode ser utilizado uma vez. Não o compartilhe.</p>
      </> : <p className="mt-4 text-sm leading-relaxed">Abra o link completo do e-mail mais recente. Para recuperar o acesso, solicite um novo link na sua conta.</p>}
      <Link href="/conta" className="mt-5 inline-flex min-h-11 items-center text-sm underline">Voltar para minha conta</Link>
    </section>
  </main>;
}
