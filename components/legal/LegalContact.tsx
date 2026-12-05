import Link from 'next/link';
import { getPublicSettings } from '@/lib/public-data';
import { buildWhatsAppLink } from '@/lib/whatsapp';

export default async function LegalContact() {
  const settings = await getPublicSettings();
  const whatsapp = buildWhatsAppLink(settings.whatsapp, 'Olá! Quero tratar de uma solicitação de privacidade ou dos termos do site AM3DBR.');
  const email = settings.contact_email?.trim();
  return <div className="space-y-3">
    <p>Use os canais oficiais publicados em <Link href="/contato">Atendimento AM3DBR</Link>. Informe que sua solicitação é sobre privacidade ou sobre o uso da plataforma.</p>
    {(whatsapp || email) && <ul>
      {whatsapp && <li><a href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp: {settings.whatsapp}</a></li>}
      {email && <li><a href={`mailto:${email}`}>E-mail: {email}</a></li>}
    </ul>}
    <p>Não envie senhas, códigos de autenticação ou links de recuperação. Para proteger sua conta, podemos solicitar informações proporcionais à confirmação da sua identidade antes de atender um pedido que envolva dados pessoais.</p>
  </div>;
}
