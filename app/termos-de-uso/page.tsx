import Link from 'next/link';
import LegalDocument, { type LegalSection } from '@/components/legal/LegalDocument';
import LegalContact from '@/components/legal/LegalContact';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Termos de Uso', 'Conheça as condições de acesso à AM3DBR, licenças dos modelos 3D, projetos personalizados, contas, downloads e atendimento.', '/termos-de-uso');

const sections: LegalSection[] = [
  { id:'plataforma',title:'A plataforma AM3DBR',content:<>
    <p>Estes termos apresentam as condições de uso de <strong>am3dimpressoes.com.br</strong>, plataforma AM3DBR / AM3D Impressões. O site oferece catálogo de modelos 3D, arquivos para download e recursos de personalização e exportação no AM3D Studio e Designer. Produtos físicos, pedidos e orçamentos dependem da disponibilidade desses recursos no site.</p>
    <p>Utilize a plataforma de acordo com a legislação aplicável, estes termos e as condições específicas de cada modelo ou serviço. As informações sobre dados pessoais estão na <Link href="/politica-de-privacidade">Política de Privacidade</Link>.</p>
  </>},
  { id:'conta',title:'Conta e acesso',content:<>
    <p>Downloads identificados como gratuitos podem ser realizados sem criar conta. Recursos como salvar projetos, favoritos, histórico pessoal ou acesso restrito podem exigir cadastro e autenticação por e-mail ou Google.</p>
    <p>Mantenha seus dados corretos, proteja a senha e os códigos de acesso e utilize apenas contas que possa legitimamente administrar. Não compartilhe links de recuperação. Se suspeitar de uso indevido, altere a senha e procure atendimento. O login com Google está sujeito também às condições do respectivo serviço.</p>
    <p>Se precisar de representação ou assistência para assumir obrigações, utilize os serviços com a participação do responsável legal, conforme a legislação aplicável.</p>
  </>},
  { id:'licencas',title:'Modelos, autoria e licenças',content:<>
    <p><strong>A licença indicada na página de cada modelo rege o uso dos seus arquivos.</strong> Consulte autoria, créditos, versão e condições antes de baixar, modificar, compartilhar ou produzir peças.</p>
    <p>O download gratuito não significa autorização automática para redistribuir arquivos, vender peças ou explorar comercialmente o trabalho. Essas permissões dependem da licença do modelo. Quando uma licença autorizar determinada utilização, estes termos não a restringem de forma incompatível com essa autorização.</p>
    <p>Respeite créditos, marcas e direitos de terceiros. Não apresente como sua uma criação cuja autoria pertença a outra pessoa. As condições da licença acompanham a utilização autorizada mesmo quando você acessa o modelo por um link compartilhado.</p>
  </>},
  { id:'personalizacao',title:'Projetos e personalizações',content:<>
    <p>Você é responsável pelo conteúdo inserido em textos, artes, logotipos e arquivos e por ter os direitos necessários para utilizá-los. Não envie conteúdo ilícito, dados de terceiros sem autorização ou arquivos destinados a comprometer o serviço.</p>
    <p>Parte do trabalho pode permanecer apenas no navegador. Para recuperar um projeto em outra ocasião, utilize a opção de salvamento disponível na conta ou exporte sua cópia. Rascunhos locais podem ser perdidos ao limpar os dados do navegador, trocar de dispositivo ou encerrar determinadas sessões.</p>
    <p>Salvar um projeto pessoal não o publica automaticamente no catálogo e não transfere, por si só, sua autoria à AM3DBR. O conteúdo é tratado para executar as funções solicitadas, conforme a Política de Privacidade e os direitos aplicáveis ao arquivo de origem.</p>
  </>},
  { id:'impressao',title:'Downloads e impressão 3D',content:<>
    <p>Os formatos e versões disponíveis são informados em cada modelo. Confira o arquivo baixado, sua escala, orientação, geometria e compatibilidade com o fatiador e a impressora antes de produzir a peça. Links temporários de arquivos protegidos podem expirar; nesse caso, solicite outro download pelo site.</p>
    <p>Parâmetros recomendados de material, camada, bico, preenchimento e suportes são orientações de impressão. O resultado depende também do equipamento, calibração, material e ajustes utilizados. Um modelo digital não substitui avaliação técnica para aplicações que envolvam segurança de pessoas ou requisitos específicos de desempenho.</p>
    <p>Limites e validações de arquivos podem impedir uma operação inválida ou excessiva. Não tente contornar controles de acesso, limites de requisições ou restrições de modelos não publicados.</p>
  </>},
  { id:'contratacoes',title:'Pedidos e atendimento',content:<>
    <p>Quando houver contratação de peças ou serviços, observe a descrição, os valores, as condições de personalização, pagamento, entrega e demais informações apresentadas antes da confirmação. Solicitações de orçamento dependem de análise e resposta; o envio de uma referência não confirma, por si só, a contratação.</p>
    <p>Dúvidas, correções, cancelamentos e reclamações devem ser apresentados pelos canais oficiais. Estes termos não afastam direitos previstos na legislação aplicável, inclusive no Código de Defesa do Consumidor quando houver relação de consumo.</p>
  </>},
  { id:'disponibilidade',title:'Disponibilidade e uso responsável',content:<>
    <p>O acesso pode ser afetado por manutenção, falhas de conexão, indisponibilidade de prestadores ou necessidade de corrigir problemas. Não há promessa de funcionamento ininterrupto. Preserve cópias dos arquivos e projetos importantes para você.</p>
    <p>Não acesse contas ou projetos alheios, tente explorar vulnerabilidades, distribua arquivos maliciosos ou utilize automação para causar sobrecarga ou fraudar registros. Suspeitas de falha ou uso indevido devem ser comunicadas ao atendimento. Medidas de proteção e restrições devem observar as circunstâncias e a legislação aplicável.</p>
  </>},
  { id:'encerramento',title:'Encerrar a conta',content:<>
    <p>A exclusão está disponível na área <Link href="/conta">Minha conta</Link> para usuários autenticados, sujeita à confirmação e à verificação de identidade. Exporte o que deseja conservar antes de excluir. Em caso de dificuldade, procure atendimento.</p>
    <p>Os efeitos sobre projetos, arquivos, históricos e registros que precisem ser conservados são explicados na <Link href="/politica-de-privacidade#exclusao">seção de exclusão da Política de Privacidade</Link>. Excluir a conta do site não exclui sua conta Google ou outros serviços externos.</p>
  </>},
  { id:'contato',title:'Contato e legislação aplicável',content:<>
    <LegalContact />
    <p>O uso da plataforma deve observar a legislação brasileira aplicável. A solução de questões pelos canais de atendimento não limita o acesso aos órgãos de proteção de dados, de defesa do consumidor ou ao Poder Judiciário competente.</p>
  </>},
  { id:'atualizacoes',title:'Alterações dos termos',content:<p>Atualizações serão refletidas nesta página com a respectiva data. Mudanças não afastam direitos adquiridos nem substituem informações ou manifestações de vontade exigidas por lei para uma contratação específica.</p>},
];

export default function TermsPage() {
  return <LegalDocument title="Termos de Uso" introduction="Condições para explorar os modelos, personalizar projetos e utilizar os serviços da AM3DBR." sections={sections} related={{href:'/politica-de-privacidade',label:'Ler a Política de Privacidade'}} />;
}
