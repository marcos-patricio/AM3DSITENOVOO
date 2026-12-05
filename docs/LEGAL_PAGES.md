# Privacidade e termos — implementação separada do PR #23

## Constatações em 5/12/2026

As URLs públicas `/politica-de-privacidade` e `/termos-de-uso` retornavam HTTP 404. Não existiam páginas equivalentes na main `0fa9955`. A página `/contato` era pública e disponibilizava WhatsApp; não foi encontrado e-mail empresarial público nessa resposta. Os documentos usam a marca AM3DBR / AM3D Impressões e os contatos já configurados, sem presumir razão social, CNPJ, endereço, encarregado ou e-mail administrativo como contato empresarial.

## Correspondência com o código

| Tratamento descrito | Evidência existente, sem alteração |
|---|---|
| E-mail/senha, Google, nome, imagem, sessão e recuperação | `lib/auth-actions.ts`, `components/auth/AuthProvider.tsx`, `app/auth/callback/route.ts`, `app/api/auth/session/route.ts`, `app/api/auth/avatar/route.ts` |
| Projetos pessoais, arquivos e parâmetros | `app/api/studio/projects/route.ts`, `app/api/studio/assets/route.ts`, `components/studio/ProjectEditor.tsx`, `components/studio/DesignerWorkspace.tsx`, `components/studio/ParametricCustomizer.tsx` |
| Exclusão, confirmação, login recente, limpeza e desvinculação | `app/api/studio/profile/route.ts`, `studio_remove_personal_data` e filas de limpeza em `202612040001_am3d_studio_v2.sql`; o fluxo da conta administrativa é separado |
| Hash diário derivado do IP, eventos e downloads sem conta | `lib/studio/download-security.ts`, `app/api/studio/download/route.ts`, `app/api/studio/events/route.ts` |
| Carrinho local/servidor e cookie com até 30 dias | `lib/cart-store.ts`, `app/api/cart/route.ts` |
| Rascunhos locais e recuperação técnica | Componentes do Studio, `components/ChunkErrorHandler.tsx`, `app/layout.tsx` |
| Atendimento, pedidos e anexos, quando habilitados | `app/api/quotes/route.ts`, `app/api/orders/route.ts`, `lib/whatsapp.ts` |
| Google Fonts, além de Google OAuth | Importação externa existente em `app/globals.css`; não se confundiu uma permissão CSP com uma integração efetivamente usada |
| Hostinger, Supabase e Resend | Infraestrutura informada pelo proprietário, clientes Supabase e fluxo SMTP já configurado; não houve acesso a segredos ou alteração dos provedores |

Não se prometem anonimização irreversível do hash, eliminação instantânea de backups, prazo fixo de retenção não implementado, exclusão automática de pedidos ao excluir a conta ou envio totalmente local de todos os arquivos. Os termos remetem à licença específica do modelo; não proíbem genericamente usos que essa licença autorize e não afastam direitos legais do consumidor.

Os textos cobrem o comportamento comum da main e do código homologado do PR #23, sem depender da migration de segurança ou incorporar sua implementação. Não foram alterados autenticação, dados, permissões, cookies ou consentimentos. Publicar uma política não registra consentimento e não configura o Google OAuth automaticamente.

## Revisão do responsável antes de publicar

- Confirmar que a marca e os canais de atendimento identificam adequadamente a operação responsável. Se houver identificação jurídica ou canal específico de privacidade a publicar, fornecê-los antes da publicação; não foram inventados.
- Conferir eventuais regras internas de retenção, publicidade, compartilhamentos ou integrações externas não representadas no código. Atualizar o documento se existirem; não foi afirmada uma certificação completa de conformidade.
- Confirmar regiões e condições contratadas dos prestadores caso queira detalhar transferências internacionais; nenhum país, contrato ou mecanismo específico foi presumido.
- Manter o atendimento apto a receber solicitações de privacidade e responder nos termos legais. A página usa os contatos públicos atuais ou `/contato` se as configurações estiverem indisponíveis.
- Após publicação autorizada, verificar HTTP 200, conteúdo e contatos no domínio real e cadastrar na tela de consentimento Google:
  - `https://am3dimpressoes.com.br/politica-de-privacidade`
  - `https://am3dimpressoes.com.br/termos-de-uso`
- A aprovação/verificação pelo Google depende também de branding, domínio e configuração externa. Esta alteração não garante aprovação do provedor.

## Apresentação e validação

Conteúdo renderizado no servidor, uma H1, seções com índice e âncoras, metadados/canonical próprios e sitemap. Reutiliza header, logo, cores, rodapé e navegação atuais; desktop claro e mobile escuro, sem novo banner de consentimento, formulários ou scripts de terceiros. Rodapé apresenta os dois links independentemente de login ou loja comercial ativa.

Validações locais: TypeScript, lint, teste SEO/segurança e build/HTTP de produção isolados. Testes conferem páginas anônimas HTTP 200 sem redirect/noindex, texto em HTML, âncoras, contato configurado, sitemap, rodapé e acesso com user-agent mobile/Instagram, loja desativada e configurações indisponíveis. Os testes existentes HTTP continuam cobrindo catálogo, arquivos, permissões e rotas anteriores. Não houve automação visual ou alegação de inspeção visual em aparelho real.

## Fontes primárias consultadas

- [LGPD — Lei 13.709/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).
- [ANPD — direitos dos titulares](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares).
- [Google OAuth 2.0 Policies](https://developers.google.com/identity/protocols/oauth2/policies).
- [Google — informações públicas e verificação](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance).

Nenhuma migration, variável adicional, acesso administrativo externo ou merge é necessário para revisar este PR. As páginas só passam a existir em produção após publicação autorizada.
