# Correção de confirmação e recuperação por e-mail

## Diagnóstico e limites da evidência

Incidente informado: após o clique no e-mail, `/conta?mode=login&next=%2F&error=auth_failed`. Os dois templates reais informados utilizavam `{{ .ConfirmationURL }}` tanto no botão quanto no link alternativo. Isso é um formato válido do Supabase, mas encaminha a confirmação PKCE ao callback com `code`. O callback da main be9e812 aceitava somente `code` e suprimia todos os erros do provedor. Não há logs históricos suficientes para atribuir aquele envio a uma única causa.

Causas investigadas:

- **Cookie PKCE ausente**: outro navegador, dispositivo, janela anônima, domínio diferente ou cookies apagados não possuem o verifier. O SDK exige esse segredo; não é seguro reconstruí-lo, compartilhá-lo entre usuários ou desativar PKCE no Google. A suíte real reproduz a falha com o callback antigo e Auth real.
- **Código expirado/reutilizado**: o código PKCE tem validade de cinco minutos e uso único. A validade do TokenHash é controlada pelo Supabase. Um link já consumido não deve gerar outra sessão; deve orientar login ou recuperação, sem prometer que pode ser recuperado.
- **Scanner de e-mail**: visitar `ConfirmationURL` pode consumir a verificação no provedor antes do clique humano. A nova página GET/HEAD não chama `verifyOtp`; exige um POST iniciado pelo botão. Scanners que executem formulários como um usuário ainda podem consumir links; isso não é uma garantia contra qualquer scanner.
- **Formato do template**: links fixos à home, troca incorreta de placeholder ou fluxo implícito com sessão no fragmento não são lidos por um callback SSR. Os HTMLs entregues usam `TokenHash` com verificação explícita. Não foi assumida a presença de fragmentos no incidente informado.
- **Cookies/sessão**: preservados todos os chunks e cabeçalhos retornados pelo SDK. O middleware deixa a conclusão de autenticação responsável pelo próprio fluxo, evitando que uma sessão anterior quebrada impeça abrir a confirmação. Cookies continuam necessários para persistir o acesso, mesmo que a confirmação por e-mail não dependa do verifier.
- **CDN/Hostinger**: já havia proteção contra cache; foram reforçados `private, no-store`, CDN no-store, LiteSpeed no-cache e `no-referrer` nas rotas Auth. Na consulta HTTP pública de 5/12/2026, o callback canônico respondeu 303 com `private, no-store`, sem `Age`/HIT; o host www respondeu 301 para o domínio canônico. Não existe evidência de cache indevido do incidente. Regras externas que ignorem cabeçalhos devem ser verificadas pelo proprietário.
- **Troca/identidade**: a sessão só é aceita após resposta válida do Auth e `getUser()`. A confirmação OTP exige e-mail confirmado. Google e links legados continuam usando `exchangeCodeForSession` e não recebem bypass.

## Implementação

`/auth/confirm` recebe TokenHash e `type=email` ou `type=recovery`. GET apenas mostra formulário de confirmação com identidade AM3DBR. POST `/auth/confirm/complete` exige Origin canônico, recusa cross-site, limita o formulário a 4 KiB, valida os parâmetros e chama `verifyOtp` no servidor com chave pública. Não usa service_role para confirmar, alterar senha ou emitir sessão.

Recuperação sempre retorna a `/conta?mode=password`; parâmetros externos não mudam esse destino. Confirmação reaproveita somente o `next` interno de `RedirectTo` quando a URL corresponde ao callback do domínio configurado. Admin continua exigindo usuário autorizado e confirmado. Destinos externos, barras codificadas e retornos à própria área Auth são recusados.

Os logs `[AM3DBR auth]` contêm apenas fluxo, identificador fixo do resultado e presença booleana do verifier. Não contêm URL/query, TokenHash, código OAuth, cookies, token de sessão, erro livre do provedor, senha, IP ou identidade. Não confundir diagnóstico de conclusão do fluxo com auditoria de login administrativo do PR #23. É necessário também evitar compartilhar URLs completas nos logs de acesso da infraestrutura; a aplicação não controla logs históricos do provedor.

## HTMLs prontos

- `docs/auth-email/confirm-signup.html`: Confirm signup.
- `docs/auth-email/reset-password.html`: Reset password.

Todos os textos, atributos visuais, cores, logo e dimensões foram preservados a partir do HTML enviado. Somente as três ocorrências da URL técnica em cada template foram substituídas. O texto do link alternativo acompanha o endereço novo. Sem scripts, pixel novo, alteração de remetente ou tracking.

## Ordem de publicação (exige autorização)

1. Revisar e aprovar este PR separadamente. Não executar SQL. Manter a migration/rollback do PR #23 fora desta publicação.
2. Conferir Site URL do Supabase = `https://am3dimpressoes.com.br` e a variável `SITE_URL` com a mesma origem HTTPS. Preservar o allowlist do callback `/auth/callback` com os parâmetros usados. Não alterar o callback Google no Google Cloud (continua o endpoint do Supabase).
3. **Publicar o código primeiro**, com os templates antigos ainda ativos. Confirmar HTTP 200 em `/auth/confirm` (sem token apresenta mensagem de link inválido), `no-store`, `no-referrer` e ausência de cache HIT nesta rota. Não usar tokens reais em ferramentas públicas de diagnóstico.
4. No Supabase → Authentication → Email Templates, salvar uma cópia dos dois HTMLs atuais e então copiar integralmente os dois arquivos finais. Alterar botão **e** link alternativo. Preservar Resend/SMTP, domínio, remetente, confirmação obrigatória e senha mínima de 12 caracteres. Caso exista tracking de cliques no serviço de envio, desabilitá-lo para estes e-mails de autenticação; não foi comprovado que esteja ativo.
5. Solicitar **novos** e-mails para homologação. Os antigos continuam sendo tratados pelo callback PKCE; não passam retroativamente a aceitar outro navegador e os já consumidos/expirados não podem ser reativados.
6. Testar com contas fictícias próprias: cadastro + confirmação no mesmo navegador e em outro; Chrome/Firefox; celular/navegador do e-mail; recuperação em outro dispositivo; sair/entrar com senha nova; replay/expiração; conta pública sem acesso administrativo; Google no mesmo navegador que iniciou OAuth. Não usar a conta administrativa principal para experimentos destrutivos.
7. Conferir biblioteca, favoritos, projetos, catálogo, Designer, downloads e link curto. Painel administrativo deve continuar restrito. Conferir somente identificadores seguros nos logs.

**Retorno seguro:** salvar os HTMLs anteriores antes de qualquer mudança. Se necessário reverter o código, restaurar os templates antigos primeiro e depois reverter este PR; e-mails TokenHash já enviados precisam do novo endpoint enquanto ainda forem válidos. Preferir manter o endpoint novo durante essa janela a quebrar links emitidos. Nenhuma migration ou remoção de conta faz parte do rollback.

## Homologação real automatizada

O job `Auth real e SMTP isolados` usa PostgreSQL, GoTrue e Mailpit reais, além de Chromium e Firefox headless **no runner do GitHub**, sem controle do computador do proprietário. Credenciais exclusivas são geradas na execução, não há portas publicadas e a rede dos testes é interna. A identidade mobile é um contexto isolado com viewport/user-agent/touch, não um aparelho físico. O login no Google externo e a entrega Resend real não são simulados como aprovados: dependem da homologação manual.

O instalador reutiliza como ferramenta de teste, por leitura Git no commit imutável `06504ef51d542a06614daf357d652441ab0f55f5`, o harness já homologado do PR #23, sem alterar sua branch. Aplica o SQL desse commit exclusivamente no banco descartável e testa este código antes/depois. A fixture pública continua sintética; Auth, SMTP e navegadores são reais. O endpoint SQL de expiração existe somente na fixture descartável e só permite service_role. Nunca está nas migrations da aplicação.

Execução alternativa em checkout separado no Linux, Docker/Compose e objetos Git completos disponíveis: `python3 scripts/auth-homologation/run.py` (pré-requisitos), depois `python3 scripts/auth-homologation/run.py --run`. Exige 3400 MiB de memória disponível; o VPS de 3,8 GB pode não comportar os navegadores junto às cargas existentes. O instalador recusa falta de recursos e não para serviços existentes. Usar o CI se necessário. Não fornecer `.env`, backup ou credenciais de produção.

O relatório desta revisão distingue testes unitários/fixtures HTTP da homologação real. O status final da execução real é registrado no job e no relatório `report.json`/`report.md` da instância descartável. Não considerar homologado se esse job falhar ou não executar.

## PR #23

Não foi alterado nem mesclado. A compatibilidade do SQL é testada somente em instância descartável. Sua instrumentação de auditoria de login administrativo permanece responsabilidade daquela implementação; a nova verificação OTP não escreve diretamente em `login_logs`. Uma integração futura deve conferir o registro desse novo ponto de entrada caso queira incluí-lo como evento de login efetivo, sem contabilizar consultas de sessão como novos logins.

## Referências oficiais

- https://supabase.com/docs/guides/auth/sessions/pkce-flow
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/reference/javascript/auth-verifyotp
- https://supabase.com/docs/guides/auth/server-side/advanced-guide