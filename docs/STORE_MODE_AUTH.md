# Conta global e disponibilidade da loja

Esta atualização depende de **`supabase/migrations/202612040002_store_mode_auth.sql`**. O PR deve permanecer sem merge até a confirmação da execução do SQL e dos pré-requisitos. A aplicação não executa migrations automaticamente.

## Publicação

1. Use o mesmo projeto Supabase da Hostinger e seu procedimento habitual de backup.
2. Execute integralmente somente a migration complementar. As migrations `202612030001`, `202612030002` e `202612040001` já aplicadas continuam como pré-requisitos; não execute novamente os scripts antigos.
3. Execute `supabase/diagnostics/store_mode_auth_readonly.sql`. Confira o campo booleano não nulo, as políticas restritivas, o gate do checkout, os dois triggers e os privilégios. Os resultados `anon_can_change_mode` e `user_can_call_checkout_directly` devem ser `false`.
4. Confirme a execução e os parâmetros de Auth abaixo antes do merge. A main e as configurações privadas não são alteradas por esta entrega.

Não há nova variável obrigatória. São preservados o projeto Supabase, service role exclusivamente no servidor, Resend SMTP, e-mails personalizados e `/images/am3d-email-logo.png`.

## O que foi identificado na autenticação

A revisão encontrou comportamentos concretos que podem encerrar ou dessincronizar a sessão:

- O middleware e a antiga interface administrativa chamavam `signOut` ao recusar um usuário comum. A visita administrativa podia desconectar também a conta pública.
- O callback tratava destinos/erros públicos como login administrativo e também desconectava o visitante sem permissão.
- As páginas públicas ficavam fora da renovação de sessão do middleware. O cliente SSR usava `get/set/remove`, sem a operação em lote recomendada para cookies fragmentados.
- Conta, biblioteca e catálogo mantinham estados independentes. A conta podia ser sobrescrita por uma resposta atrasada de `getUser`.

Esses caminhos foram corrigidos e exercitados em testes. Isso não comprova qual deles ocorreu na conta real relatada: não foram inspecionados seus cookies nem realizado login real em produção.

O navegador reutiliza o cliente existente `lib/supabase.ts`. O provider global recebe a identidade inicial verificada no servidor, observa os eventos e descarta respostas antigas. SDK/cookies cuidam da persistência e renovação; localStorage não concede autorização. APIs e RLS verificam identidade/permissões separadamente da interface. Conteúdo pessoal e respostas com cookies não são compartilhados em cache público.

O middleware renova cookies nas rotas de aplicação com uma sessão existente e evita consultas Auth em navegação pública anônima. Recursos estáticos não passam pela renovação. Cookies pendentes e cabeçalhos de proteção acompanham respostas e redirecionamentos. A recusa administrativa preserva a sessão pública.

Referência: [Supabase SSR para Next.js](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs&queryGroups=framework). A implementação foi conferida também no pacote `@supabase/ssr` instalado.

## Supabase Auth e Google: conferência manual

- Site URL: `https://am3dimpressoes.com.br`.
- Na lista de Redirect URLs, mantenha `https://am3dimpressoes.com.br/auth/callback`. Como os fluxos enviam `next`, permita também o padrão de query `https://am3dimpressoes.com.br/auth/callback?next=**`, com domínio e caminho fixos. Não utilize um curinga para qualquer domínio. Confira o retorno real ao modelo e a recuperação de senha no painel/provedor atual.
- Google Cloud: mantenha como URI de redirecionamento OAuth a URL **do projeto Supabase**, `https://<seu-project-ref>.supabase.co/auth/v1/callback`, exibida no provedor Google. Essa é diferente do callback Next.js. A origem JavaScript de produção deve corresponder ao domínio canônico.
- Preserve Google habilitado, cadastro por e-mail e confirmação de e-mail. Configure a senha mínima de **12 caracteres no próprio Supabase Auth**, além da validação da aplicação.
- Confirmação e recuperação: publicar primeiro o código e depois os HTMLs de `docs/auth-email/`, conforme `docs/AUTH_EMAIL_FIX.md`. Preserve o visual e a logo PNG. Links antigos com `{{ .ConfirmationURL }}` dependem do PKCE; nunca substituir por link fixo para a home.
- Hostinger: mantenha `SITE_URL` no domínio canônico e sem mudança de projeto/chaves. O redirecionamento `www` já existe no Next.js; o middleware também evita iniciar novos fluxos em um domínio alternativo.
- O vínculo entre identidades é responsabilidade do Supabase. O código não associa contas por um e-mail enviado pelo navegador.

Referências: [Redirect URLs e padrões permitidos](https://supabase.com/docs/guides/auth/redirect-urls), [Google no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

OAuth real, entrega de e-mail, associação de identidades e políticas de browsers internos dependem da configuração externa. Não foram alterados nem homologados por mocks. O navegador interno do Instagram e o navegador externo têm armazenamentos separados; a aplicação não pode compartilhar cookies entre aplicativos. Links e erros permitem tentar o acesso no navegador externo, preservando um destino interno seguro.

## Perfil e navegação

O avatar global concentra conta, biblioteca, favoritos, projetos, downloads, segurança e logout. O link administrativo depende de autorização verificada no servidor; ele nunca substitui as verificações do middleware, APIs e banco.

Fotos personalizadas têm prioridade. O cabeçalho renova a URL assinada de 10 minutos a cada 8 minutos e ao recuperar foco/abrir o perfil. Alterações de nome/foto invalidam a consulta compartilhada imediatamente. A foto Google é validada, buscada e convertida por uma rota autenticada do próprio site, sem ampliar a CSP. Na ausência/falha da imagem, há iniciais ou ícone.

Avatares enviados aceitam PNG/JPEG/WebP de até 2 MiB. MIME, formato decodificado, número de quadros e limite de pixels são conferidos; a saída é WebP de até 512 × 512 sem metadados originais. O Storage pessoal permanece privado. Os endpoints verificam o titular do asset e não aceitam uma URL arbitrária no perfil.

A conta oferece edição de perfil, métodos de acesso, recuperação/alteração de senha e exclusão separada. Exclusão exige frase explícita e login recente. A conta administrativa mantém sua proteção contra exclusão pelo fluxo público.

## Ativar e desativar

Em **Administração → Configurações → Disponibilidade da loja**, selecione:

- **Ativada — Loja + Studio:** experiência comercial e ferramentas digitais disponíveis.
- **Desativada — Somente Studio:** a mesma home e identidade visual, com logo, hero e botões existentes; oculta produtos, categorias e carrinho. Permanecem modelos, personalização, WhatsApp, contato e perfil.

A prévia desktop/mobile usa a seleção ainda não salva. Clique **Salvar alterações** para persistir. Ao desativar, a confirmação informa o bloqueio comercial e a preservação dos dados. Reativar usa o mesmo controle.

O SQL inicia com `store_enabled=true`; uma reaplicação preserva o valor já salvo. Nenhum `active` de produto é alterado. Produtos inativos continuam inativos após reabrir.

A alteração chega imediatamente à aba que salvou e às outras abas compatíveis por invalidação/BroadcastChannel. Outras sessões verificam a configuração a cada **10 segundos** enquanto ativas e ao recuperar foco. Não há cache persistente do Next/CDN nessa leitura. O bloqueio de pedidos no banco é imediato, independentemente dessa atualização visual.

## Segurança comercial

- URLs comerciais são redirecionadas temporariamente; Studio e links antigos de modelos continuam acessíveis. Sitemap omite URLs comerciais enquanto a loja estiver fechada.
- Carrinho, pedidos, cupons e orçamentos comerciais verificam o estado no servidor e retornam `423 STORE_CLOSED` ou `503 STORE_UNAVAILABLE`.
- Políticas restritivas impedem que regras permissivas antigas liberem catálogo fechado ou escritas comerciais indevidas por REST. Categorias/produtos ativos voltam a ser públicos ao reabrir. Tabelas privadas continuam administrativas.
- A RPC de pedidos verifica a configuração **antes de qualquer gravação**, inclusive nas tentativas idempotentes. O lock `FOR SHARE` sobre a linha de configuração permanece até o commit e conflita com a atualização que fecha a loja. Assim, a desativação espera transações de pedido já iniciadas; após o seu commit, novos pedidos não podem passar.
- Um trigger cobre também inserções diretas não administrativas em pedidos. O ERP, os registros existentes e a RPC administrativa de status/estoque não são condicionados à abertura pública.
- A gravação das configurações usa uma RPC autenticada, com whitelist e ator do JWT, sem aceitar um identificador de administrador fornecido pelo cliente. Alterações do modo são auditadas com antes/depois, horário e usuário; não são guardados tokens ou cookies.

O servidor recalcula preços e valida produtos/quantidades no envio do checkout, como antes. Carrinhos antigos não criam pedidos com a loja fechada e voltam a passar por essas validações quando ela reabre. Uma falha de configuração nunca habilita compras automaticamente.

## Homologação manual

- [ ] Confirmar SQL/diagnóstico e acesso do administrador atual antes do merge.
- [ ] Cadastrar uma conta, confirmar o e-mail e entrar por senha de pelo menos 12 caracteres.
- [ ] Entrar/criar por Google, cancelar o consentimento e testar o retorno ao mesmo modelo.
- [ ] Navegar conta → modelos → biblioteca → favoritos → loja; recarregar e reabrir o navegador com sessão válida.
- [ ] Testar renovação e revogação; falha temporária de conexão deve oferecer nova tentativa, sem logout deliberado.
- [ ] Usar duas contas: projetos, assets e histórico de uma não aparecem na outra, inclusive após troca de sessão na mesma aba.
- [ ] Enviar foto, conferir atualização no cabeçalho e esperar mais de 10 minutos para conferir renovação da URL assinada.
- [ ] Tentar acessar `/admin` com conta comum: acesso negado e conta pública preservada.
- [ ] Recuperar senha; testar exclusão com login antigo e novo, sem usar a conta administrativa.
- [ ] Conferir dropdown no desktop, painel de perfil mobile, teclado, Escape, foco, safe area e ausência de rolagem horizontal.
- [ ] Desativar a loja com checkout aberto em outra sessão: novas compras devem ser bloqueadas; modelos/downloads e ERP continuam acessíveis.
- [ ] Testar URLs antigas e APIs comerciais diretamente; verificar o sitemap.
- [ ] Reativar e conferir preços/estoque no checkout e produtos que já estavam inativos.
- [ ] No Instagram/Android/iOS, abrir um modelo, entrar e voltar a ele. Se o provedor bloquear o browser interno, usar o navegador externo.

## Validação automatizada e limites

Os testes novos cobrem cookies fragmentados, refresh, callback, redirecionamentos, autorização administrativa, respostas atrasadas, cadastro/recuperação, mídia, políticas reais em PGlite, desativação/reativação, auditoria e bloqueio transacional. A suíte HTTP usa o servidor Next de produção com serviços Supabase/OAuth simulados e sem escrita na produção.

PGlite serializa conexões: a ordem transacional e os locks foram verificados, mas não houve teste de carga com backends PostgreSQL concorrentes em produção. OAuth Google real, SMTP e aparência/interações reais no navegador ficam na homologação manual acima. Não foram usadas capturas de tela ou automação visual.

Os arquivos geométricos, motor STL/3MF, WASM, templates e mecanismos de exportação não foram remodelados nesta atualização.

Verificações locais concluídas em 04/12/2026: TypeScript, lint sem erros/avisos, build de produção, suíte principal (incluindo 8 testes de autenticação/modo e 16 testes SQL), projetos/Studio v2, SEO/segurança, os 6 testes CAD/exportação e integração HTTP com sessão renovada, dois modos da loja e bloqueio administrativo sem logout. O build e os testes HTTP usaram serviços isolados, sem credenciais ou gravações de produção. O ambiente local executou Node 26.13.0; o projeto permanece configurado para Node 22 e o workflow do PR verifica essa versão.

## Ajuste de layout com loja desativada

A home alternativa foi removida. Desktop e mobile usam os mesmos componentes nos dois modos; o mobile mantém o tema escuro e os atalhos grandes. A prévia administrativa acompanha essa mesma composição. A navegação inferior sem loja continua com quatro itens e o avatar concentra os acessos pessoais. Não há nova migration nem alteração de RLS, Auth, checkout ou arquivos CAD.

`/orcamento` permanece acessível como atendimento institucional. Com a loja desativada, abre uma conversa no WhatsApp com nome/descrição opcionais; não envia arquivos ao site, não grava orçamento nem cria pedido. A API comercial `/api/quotes` continua bloqueada, assim como carrinho, cupons e pedidos. Com a loja ativa, o formulário comercial existente permanece disponível.

Homologação: desligar a loja e conferir home, atalhos, avatar, busca digital, contatos e orçamento pelo WhatsApp em desktop/mobile; tentar URLs/APIs comerciais; reativar e conferir catálogo, categorias, carrinho e formulário de orçamento. A conferência visual e o Google real continuam manuais, sem automação visual.

Validação deste ajuste: TypeScript, lint, build final de produção, 9 testes de autenticação/modo, suíte SEO/segurança e integração HTTP aprovados. Serviços isolados, sem escrita em produção.
