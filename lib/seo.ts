import type { Metadata } from 'next';

export function siteOrigin(): string {
  const site = new URL(process.env.SITE_URL || 'https://am3dimpressoes.com.br');
  if (site.username || site.password || !['https:', 'http:'].includes(site.protocol)) throw new Error('SITE_URL inválida.');
  return site.origin;
}

export function pageMetadata(title: string, description: string, path: string): Metadata {
  const url = `${siteOrigin()}${path}`;
  return {
    title, description, alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: { title, description, url, type: 'website', locale: 'pt_BR', siteName: 'AM3DBR Impressões' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function breadcrumbSchema(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, item: `${siteOrigin()}${item.path}` })),
  };
}

export const PUBLIC_PAGES = [
  { path: '/', title: 'Impressão 3D personalizada', description: 'Conheça a AM3DBR: peças impressas em 3D, chaveiros personalizados, decoração e modelos digitais. Explore o catálogo ou solicite seu orçamento.' },
  { path: '/produtos', title: 'Catálogo de produtos em impressão 3D', description: 'Explore as peças disponíveis na AM3DBR: chaveiros, decoração e articulados. Consulte materiais, cores, disponibilidade e opções de personalização.' },
  { path: '/categorias', title: 'Categorias de peças 3D', description: 'Encontre peças impressas em 3D por categoria no catálogo AM3DBR. Navegue por chaveiros, decoração, articulados e outros produtos disponíveis.' },
  { path: '/projetos', title: 'Projetos de impressão 3D', description: 'Veja projetos reais de impressão 3D da AM3DBR: peças sob encomenda, protótipos e personalizações. Envie sua ideia para consultar a produção.' },
  { path: '/orcamento', title: 'Orçamento de impressão 3D', description: 'Solicite um orçamento à AM3DBR para sua peça personalizada. Envie medidas, referência ou arquivo 3D e informe quantidade e prazo desejados.' },
  { path: '/como-funciona', title: 'Como funciona a impressão 3D sob encomenda', description: 'Entenda como pedir uma peça na AM3DBR: escolha do modelo, materiais, personalização, produção e entrega. Tire suas dúvidas antes do orçamento.' },
  { path: '/contato', title: 'Contato e atendimento AM3DBR', description: 'Consulte os canais oficiais de atendimento da AM3DBR para dúvidas sobre peças, encomendas, modelos digitais e suporte aos seus pedidos.' },
  { path: '/modelos-3d', title: 'Modelos 3D para download e AM3D Studio', description: 'Descubra arquivos STL, 3MF e ZIP para impressão 3D no AM3D Studio. Baixe modelos gratuitos sem cadastro e personalize peças com nossos geradores.' },
  { path: '/modelos-3d/personalizar', title: 'Crie uma peça 3D personalizada', description: 'Use os geradores paramétricos do AM3D Studio para criar chaveiros, conferir a prévia 3D e exportar arquivos STL ou 3MF para impressão.' },
  { path: '/politica-de-privacidade', title: 'Política de Privacidade', description: 'Entenda como a AM3DBR trata dados de conta, login com Google, downloads, projetos personalizados, cookies e solicitações de privacidade.' },
  { path: '/termos-de-uso', title: 'Termos de Uso', description: 'Conheça as condições de acesso à AM3DBR, licenças dos modelos 3D, projetos personalizados, contas, downloads e atendimento.' },
] as const;

export const PRINTING_FAQS = [
  { question: 'Preciso criar conta para baixar um modelo gratuito?', answer: 'Não. Os modelos identificados como gratuitos podem ser baixados sem cadastro. Modelos pagos ou com liberação exigem uma conta autorizada.' },
  { question: 'Quais formatos de arquivos estão disponíveis?', answer: 'Cada página informa seus arquivos disponíveis. O catálogo de modelos aceita STL, 3MF e ZIP; os geradores do AM3D Studio exportam STL e 3MF.' },
  { question: 'Posso solicitar uma peça personalizada?', answer: 'Sim. No formulário de orçamento, envie uma descrição da peça, medidas ou referências e, se tiver, um arquivo para análise. O atendimento confirma a viabilidade e as condições de produção.' },
];
