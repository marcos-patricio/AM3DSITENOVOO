import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function PersonalizarIndexPage() {
  redirect('/modelos-3d?personalizaveis=1');
}
