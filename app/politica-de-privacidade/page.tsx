import Link from 'next/link';
import LegalDocument, { type LegalSection } from '@/components/legal/LegalDocument';
import LegalContact from '@/components/legal/LegalContact';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Política de Privacidade', 'Entenda como a AM3DBR trata dados de conta, login com Google, downloads, projetos personalizados, cookies e solicitações de privacidade.', '/politica-de-privacidade');

const sections: LegalSection[] = [
  { id: 'responsavel', title: 'Quem é responsável', content: <>
    <p>Esta política explica o tratamento de dados pessoais na plataforma AM3DBR, apresentada no site como AM3D Impressões, em <strong>am3dimpressoes.com.br</strong>. A operação da AM3DBR é responsável pelas decisões sobre os dados utilizados para oferecer seus serviços.</p>
    <p>O documento abrange navegação, autenticação, catálogo, downloads, personalização de modelos e, quando disponíveis, pedidos e orçamentos. Para falar com a operação responsável ou exercer seus direitos, utilize os <a href="#contato">canais de atendimento indicados ao final</a>.</p>
  </> },
  { id: 'dados', title: 'Dados e finalidades', content: <>
    <ul>
      <li><strong>Conta e perfil:</strong> e-mail, identificador de usuário, nome de exibição, imagem de perfil quando fornecida, provedor de login e informações de confirmação e sessão. Servem para autenticação, recuperação de acesso e identificação da sua conta.</li>
      <li><strong>Projetos e arquivos:</strong> nomes de projetos, textos de personalização, parâmetros, artes, imagens, arquivos enviados, versões utilizadas e vínculos com modelos. São usados para editar, salvar, recuperar e exportar o trabalho solicitado por você.</li>
      <li><strong>Uso dos modelos:</strong> arquivo ou modelo acessado, data, eventos de prévia, personalização e exportação, histórico quando vinculado à conta e identificadores derivados para limites e estatísticas. A aplicação usa um identificador calculado a partir do IP e do dia para controles de downloads e uso; ele não deve ser considerado anonimização irreversível.</li>
      <li><strong>Atendimento e operações comerciais, quando habilitados:</strong> nome, WhatsApp, e-mail informado, conteúdo da solicitação, anexos, itens, personalizações e dados de entrega solicitados no fluxo. São usados para responder, preparar orçamento, registrar e acompanhar o pedido.</li>
      <li><strong>Dados técnicos:</strong> IP, horários, informações de navegador, registros de requisições, erros e eventos de autenticação podem ser tratados pela infraestrutura e pelos serviços de segurança para entregar o site, manter sessões e investigar falhas ou abuso.</li>
    </ul>
    <p>Modelos gratuitos disponibilizados para download não exigem cadastro. Salvar projetos na conta, manter favoritos ou utilizar recursos restritos pode exigir autenticação. Parte da edição e da geração de arquivos acontece no navegador; buscar arquivos de origem, salvar na conta e registrar eventos de uso envolve comunicação com os serviços da plataforma.</p>
  </> },
  { id: 'google', title: 'Login com Google', content: <>
    <p>Se você escolher entrar com Google, o Google realiza a autenticação e compartilha com o Supabase Auth os dados básicos autorizados, como identificador, e-mail, nome e foto de perfil. A AM3DBR os utiliza para acesso à conta e apresentação do perfil. A senha da sua conta Google não é fornecida à AM3DBR.</p>
    <p>A integração implementada é de identificação e login: não há funções nesta integração que leiam sua caixa de e-mail, seus arquivos do Google Drive ou sua agenda de contatos.</p>
    <p>Você pode revisar ou revogar a conexão nas <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">configurações da sua conta Google</a>. Revogar essa conexão não equivale a excluir a conta AM3DBR; excluir a conta AM3DBR também não exclui sua conta Google.</p>
  </> },
  { id: 'fundamentos', title: 'Fundamentos do tratamento', content: <>
    <p>Conforme a finalidade e os requisitos da Lei Geral de Proteção de Dados — LGPD, o tratamento pode se apoiar na execução de serviços ou de procedimentos solicitados por você, no cumprimento de obrigações legais, no exercício regular de direitos e no legítimo interesse para gestão e proteção da plataforma, observados os limites legais e os direitos dos titulares.</p>
    <p>Quando uma finalidade depender de consentimento, ele deve ser específico e poderá ser revogado pelos canais de atendimento. A leitura desta política ou a simples navegação não representa consentimento genérico para qualquer utilização dos seus dados.</p>
  </> },
  { id: 'cookies', title: 'Cookies e armazenamento local', content: <>
    <p>O site utiliza cookies e armazenamento do navegador para funções de autenticação, continuidade da sessão e funcionamento dos recursos. O Supabase mantém informações necessárias à sessão; quando o carrinho comercial está disponível, o cookie <strong>am3d_cart_sid</strong> identifica o carrinho no servidor e tem duração configurada de até 30 dias, sujeita à renovação pelo uso.</p>
    <p>O armazenamento local pode guardar itens do carrinho e rascunhos do Designer. O armazenamento da sessão pode guardar personalizações temporárias durante o login, controle de exibição de avisos e informações para recuperação de falhas de carregamento.</p>
    <p>Você pode apagar ou bloquear esses dados nas configurações do navegador. Isso pode encerrar sessões e remover carrinhos e rascunhos locais. A exclusão da conta não garante a limpeza de todos os navegadores ou dispositivos que você utilizou; arquivos já baixados também permanecem sob seu controle.</p>
  </> },
  { id: 'prestadores', title: 'Serviços e compartilhamento', content: <>
    <p>Os dados necessários ao funcionamento das respectivas funções são tratados com os seguintes serviços:</p>
    <ul>
      <li><strong>Supabase:</strong> autenticação, banco de dados, armazenamento de arquivos, permissões e registros relacionados à plataforma.</li>
      <li><strong>Hostinger:</strong> hospedagem e execução do site, entrega de páginas e tratamento técnico das requisições.</li>
      <li><strong>Resend:</strong> envio de e-mails transacionais de autenticação, como confirmação e recuperação de acesso, por meio do SMTP configurado no Supabase.</li>
      <li><strong>Google:</strong> login escolhido pelo usuário, imagens de perfil relacionadas e fontes Google Fonts carregadas pela interface. O carregamento das fontes envolve requisições do navegador aos servidores do Google.</li>
    </ul>
    <p>Pessoas autorizadas na operação e prestadores podem tratar informações na medida necessária ao atendimento, manutenção, segurança e cumprimento de obrigações. Links para WhatsApp, Instagram e outros sites levam a serviços sujeitos às próprias políticas; mensagens e dados que você enviar nesses canais serão tratados também por seus respectivos provedores.</p>
    <p>Esses serviços podem utilizar infraestrutura fora do Brasil. Transferências internacionais devem observar a LGPD e as normas aplicáveis. Informações específicas sobre localização, compartilhamento e salvaguardas aplicáveis podem ser solicitadas pelos canais de atendimento.</p>
  </> },
  { id: 'armazenamento', title: 'Armazenamento e proteção', content: <>
    <p>Projetos salvos e arquivos associados à conta são tratados como recursos pessoais da plataforma e não se tornam publicações do catálogo apenas porque foram salvos. Arquivos de modelos publicados no catálogo e imagens de apresentação têm finalidade de acesso público, conforme as condições de cada modelo.</p>
    <p>A plataforma utiliza autenticação, verificação de permissões, validação de arquivos e links temporários para acesso a arquivos protegidos. Um link temporário pode permitir o acesso a quem o receber até seu vencimento; evite compartilhá-lo se o conteúdo for privado. Nenhuma medida técnica elimina integralmente os riscos de acesso indevido, perda ou indisponibilidade.</p>
    <p>Antes de enviar nomes, fotos, logotipos ou dados de outras pessoas, certifique-se de que pode utilizá-los para a finalidade desejada. Não inclua informações sensíveis ou confidenciais que não sejam necessárias ao seu projeto.</p>
  </> },
  { id: 'retencao', title: 'Conservação dos dados', content: <>
    <p>Os dados são conservados conforme a necessidade da função, a manutenção da conta, o atendimento solicitado e eventuais obrigações legais ou exercício de direitos. Não há um único prazo de exclusão automática para todas as informações do site.</p>
    <p>Registros comerciais e de atendimento podem precisar ser mantidos independentemente da conta de acesso. Logs técnicos e cópias de segurança seguem os ciclos operacionais dos serviços e dos backups; uma remoção do banco ativo não implica eliminação instantânea de todas as cópias de segurança. Arquivos encaminhados à limpeza podem permanecer até o processamento da fila correspondente.</p>
  </> },
  { id: 'exclusao', title: 'Excluir sua conta', content: <>
    <p>A área <Link href="/conta">Minha conta</Link> oferece a exclusão para usuários autenticados, com confirmação e possibilidade de exigir um novo login recente. Exporte os projetos que deseja conservar antes de solicitar a remoção.</p>
    <p>O fluxo remove a conta de autenticação, perfil e dados pessoais vinculados aos recursos da conta, incluindo projetos, favoritos e histórico pessoal, e solicita a limpeza dos arquivos associados. Contadores agregados e eventos desvinculados do usuário podem permanecer. A exclusão não apaga automaticamente registros independentes de pedidos ou atendimentos nem cópias já baixadas por você.</p>
    <p>Se não conseguir acessar a conta ou precisar tratar de outros registros, solicite atendimento pelos <a href="#contato">canais oficiais</a>. Não é necessário criar uma conta para apresentar uma solicitação de privacidade.</p>
  </> },
  { id: 'direitos', title: 'Seus direitos', content: <>
    <p>Nos termos e limites da LGPD, você pode solicitar confirmação do tratamento, acesso e correção de dados; informações sobre compartilhamento; anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados irregularmente; portabilidade, conforme regulamentação; e eliminação dos dados tratados com consentimento, ressalvadas as hipóteses legais de conservação.</p>
    <p>Também pode revogar consentimento, receber informações sobre as consequências da recusa e se opor a tratamento realizado em descumprimento da lei. A solicitação é gratuita e pode exigir confirmação proporcional de identidade. Se houver fundamento para conservar algum dado ou impedimento de atendimento imediato, a resposta deverá explicar a situação nos termos aplicáveis.</p>
    <p>Você também pode recorrer à <a href="https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados" target="_blank" rel="noopener noreferrer">Autoridade Nacional de Proteção de Dados — ANPD</a> e aos demais órgãos competentes.</p>
  </> },
  { id: 'contato', title: 'Solicitações e contato', content: <LegalContact /> },
  { id: 'atualizacoes', title: 'Atualizações desta política', content: <p>Esta política pode ser atualizada para refletir alterações efetivas na plataforma e nas regras aplicáveis. Consulte a data no início da página. Uma atualização não substitui a obtenção de consentimento quando ele for legalmente necessário para uma nova finalidade.</p> },
];

export default function PrivacyPage() {
  return <LegalDocument title="Política de Privacidade" introduction="Informações claras sobre os dados utilizados na AM3DBR e sobre como exercer seus direitos." sections={sections} related={{href:'/termos-de-uso',label:'Ler os Termos de Uso'}} />;
}
