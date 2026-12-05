# Auditoria Supabase — 4 de dezembro de 2026

## Escopo e evidência

Repositório AM3DSITENOVOO, sem alterações no layout, runtime, hospedagem ou banco de produção. Foram confrontadas migrations históricas, funções/RPCs, triggers, grants, políticas, buckets e chamadas do código com o JSON do diagnóstico de produção fornecido pelo proprietário. `security_readonly.sql` e o preflight complementar foram exercitados no banco isolado; o segundo foi executado em produção pelo proprietário. Não foram feitos ataques de escrita nem testes com contas reais em produção.

**Situação: correções preparadas para revisão, não aplicadas ao Supabase de produção.** Dos 25 apontamentos: 14 têm correção nesta migration; três permissões de execução são necessárias; uma proteção depende do plano; sete sugestões correspondem a tabelas internas deliberadamente fechadas. Não é uma promessa de Advisor zerado.

## Tratamento individual dos 25 apontamentos

| Nº | Apontamento original | Tratamento |
|---|---|---|
| 1 | Mutable search_path: `is_admin` | Corrigido no SQL: `search_path=''`, schemas explícitos e checagem de usuário atual/e-mail confirmado em `auth.users`. DEFINER necessário com retorno apenas booleano; grants utilizados por RLS mantidos. |
| 2 | Mutable search_path: `generate_category_slugs` | Corrigido: função real é trigger, não `void`. Caminho vazio e `pg_catalog` explícito; mantém algoritmo, OID e trigger; nenhuma atualização em massa. |
| 3 | login_logs: INSERT `WITH CHECK(true)` | Política removida, escrita de tabela/colunas revogada aos clientes; servidor registra identidade administrativa confirmada. O guard restritivo existente já bloqueava inserts anônimos, portanto o aviso isolado não provava exploração. |
| 4 | images: listagem pública | Remove leitura indiscriminada e restringe metadata/CRUD a admin. Bucket continua público por URL. |
| 5 | anon: `am3d_store_enabled` DEFINER | Convertida a INVOKER, leitura pública já necessária ao site. Pré-condições verificam grants e leitura real sob RLS por papel. |
| 6 | anon: `is_admin` DEFINER | **Intencional após revisão:** DEFINER necessário para verificar confirmação em `auth.users`, com `auth.uid()`, sem confiar em metadados editáveis ou e-mail antigo do JWT; retorna somente booleano. |
| 7 | anon: `rls_auto_enable` | EXECUTE revogado, inclusive de PUBLIC; event trigger preservado. |
| 8 | anon: `studio_configuration_guard` | EXECUTE revogado; trigger continua impondo limites/imutabilidade. |
| 9 | anon: `studio_queue_asset_cleanup` | EXECUTE revogado; trigger preservado. |
| 10 | anon: `studio_queue_model_asset_cleanup` | EXECUTE revogado; triggers de arquivos/imagens preservados. |
| 11 | authenticated: `am3d_store_enabled` DEFINER | INVOKER, conforme item 5. |
| 12 | authenticated: `am3d_update_store_settings(jsonb)` | **Intencional:** RPC utilizada com JWT do administrador; verificação `is_am3d_admin()` antes de qualquer operação, campos permitidos, identificadores escapados e valores parametrizados, limite de payload, lock e auditoria. Auth comum recebe 42501. Revogados PUBLIC/anon/service_role; mantido authenticated. Não substituir por service_role, pois perderia ator da sessão. |
| 13 | authenticated: `is_admin` DEFINER | **Intencional:** acesso ao predicado de confirmação necessário às RLS, conforme item 6. |
| 14 | authenticated: `rls_auto_enable` | EXECUTE revogado, conforme item 7. |
| 15 | authenticated: `studio_configuration_guard` | EXECUTE revogado, conforme item 8. |
| 16 | authenticated: `studio_queue_asset_cleanup` | EXECUTE revogado, conforme item 9. |
| 17 | authenticated: `studio_queue_model_asset_cleanup` | EXECUTE revogado, conforme item 10. |
| 18 | Leaked Password Protection Disabled | **Limitação do plano gratuito:** proteção nativa contra senhas vazadas é Pro+. Não foi mascarado o aviso nem adicionada uma checagem de frontend que possa ser contornada. Ver alternativas abaixo. |
| 19 | RLS sem policy: customer_addresses | Intencional: sem uso direto no novo frontend. Mantém default-deny; revoga grants de clientes/todas as colunas, acesso backend service_role. Não inventa política de proprietário sem requisito. |
| 20 | RLS sem policy: digital_template_versions | Intencional: revisões/pins protegidos, APIs/RPCs verificadas, backend-only. Grants cliente revogados. |
| 21 | RLS sem policy: digital_templates | Intencional: cadastro/consulta pelo backend autorizado. Grants cliente revogados. |
| 22 | RLS sem policy: model3d_download_limits | Intencional: limites internos de abuso, nunca acessíveis ao visitante. Grants cliente revogados. |
| 23 | RLS sem policy: studio_project_assets | Intencional: vínculos internos gerenciados por RPC com validação de proprietário. Grants cliente revogados. |
| 24 | RLS sem policy: studio_storage_cleanup | Intencional: fila de limpeza interna, nunca comando de exclusão fornecido pelo usuário. Grants cliente revogados. |
| 25 | RLS sem policy: studio_usage_events | Intencional: eventos privados de quota/auditoria. Grants cliente revogados. |

EXECUTE também é removido de service_role nas funções exclusivamente de trigger/event trigger e de `generate_category_slugs`. Não há chamadas RPC dessas funções no código. As funções chamadas pelas políticas mantêm seus privilégios necessários; não houve revogação global de funções nem alteração indiscriminada de default privileges.

## Dois problemas adicionais encontrados

1. O JSON real revelou `Permitir upload de imagens`, `Permitir update de imagens` e `Permitir delete de imagens` para PUBLIC, restritas apenas ao bucket, sem administrador. Os guards existentes protegiam outros buckets. A migration remove as quatro políticas antigas de `images` e adiciona guard restritivo mais policy administrativa permissiva. Mesmo uma policy permissiva futura não abre esse bucket para visitantes. Imagens públicas continuam servidas pela URL pública, sem permitir listagem anônima; upload/substituição/exclusão do painel continuam pelo backend autenticado. Outros buckets não mudam.
2. `/api/admin/log-login` recebia identidade e resultado do cliente, sem autenticação. Agora exige administrador validado também no próprio handler, aplica limite por usuário e ignora o corpo recebido. O callback PKCE registra apenas a identidade devolvida por `getUser`, com IP redigido, timeout e falha não bloqueante. `attempt_type=auth_callback` e `session_check` distinguem callback de sessão existente no painel; nenhum deles é apresentado como prova de login efetivo, que pertence ao audit log do provedor. Tentativas negadas/falhas reais de autenticação continuam disponíveis nos logs do provedor; não se fabricam registros de falha a partir de payload público. Histórico não é apagado.

## Autenticação e alternativas gratuitas

- O código exige senha de **12 a 128 caracteres** para cadastro/redefinição. No Dashboard Auth, manter mínimo **12** no servidor: a validação da tela sozinha pode ser contornada. Não houve acesso à Management API para comprovar a configuração atual.
- Manter confirmação de e-mail, SMTP próprio, Site URL canônica e allowlist exata de `/auth/callback`; evitar curingas de produção e remover URLs de homologação obsoletas. Os fluxos existentes de confirmação, Google e recuperação continuam com PKCE, destinos locais validados e cookies de sessão.
- Usar senhas exclusivas geradas por gerenciador e 2FA na conta Google administrativa. TOTP é uma alternativa a avaliar com fluxo de inscrição/recuperação e exigência AAL2 adequados; não foi ativado compulsoriamente sem esses fluxos, evitando bloqueio de usuários.
- CAPTCHA requer integração do token nas chamadas Auth antes de habilitar no Dashboard. Não ativar isoladamente, pois quebraria os formulários atuais. Checagem HIBP no cliente seria contornável e não equivale à proteção nativa do servidor; não foi apresentada como correção.
- Limites Auth do Supabase continuam necessários independentemente dos limites locais do app. SQL de metadados não comprova configuração Auth, SMTP ou DNS. Nenhuma credencial adicional é solicitada.

Referências: [password security](https://supabase.com/docs/guides/auth/password-security), [MFA](https://supabase.com/docs/guides/auth/auth-mfa), [Storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals), [Storage RLS](https://supabase.com/docs/guides/storage/security/access-control), [database functions](https://supabase.com/docs/guides/database/functions), [PostgreSQL triggers](https://www.postgresql.org/docs/current/sql-createtrigger.html).

## Demais superfícies revisadas

APIs administrativas exigem usuário validado e e-mail confirmado, independentemente do middleware. `user_metadata.role` não concede administração. Service key permanece apenas no servidor. RPCs de gravação usam parâmetros e validação; o SQL dinâmico administrativo usa allowlist, `%I` e `USING`. Slugs, UUIDs, destinos de callback e origens são validados. Markdown não executa HTML; dados JSON-LD são escapados. Uploads validam tamanho, extensão, assinatura/decodificação e caminho; imagens são reencodadas; assets do usuário permanecem privados. Arquivos de modelos usam buckets privados, URLs assinadas curtas e verificação de publicação/liberação. Favoritos/projetos verificam dono e revisão, sem acesso cruzado.

Downloads públicos não exigem conta. Dedupe/limites persistentes e incremento transacional existentes são preservados, incluindo hashes HMAC no lugar de IP bruto; redirecionamentos não contam como download. Estatísticas de downloads continuam privadas. Rate limits em memória são defesa suplementar por processo, não firewall distribuído; limites persistentes do banco e do Auth seguem necessários. URLs assinadas são credenciais temporárias compartilháveis até expirar. O bucket `images` é deliberadamente público, portanto não deve receber material confidencial.

## Aplicação manual e pré-requisitos

1. Revisar este PR e o preflight já fornecido. Se o banco tiver mudado desde o diagnóstico, executar novamente **somente** `supabase/diagnostics/security_advisor_preflight_readonly.sql` e conferir diferenças. Não reaplicar arquivos SQL históricos: há drift real de função `void` para trigger.
2. Após aprovação/homologação, executar integralmente **apenas** `supabase/migrations/202612040005_security_advisor_hardening.sql`, como proprietário no SQL Editor. Exige alterar ACL/políticas/funções e `SET LOCAL ROLE` para os testes reais de leitura. Não executar parcialmente. As verificações recusam corpos inesperados, tabelas ausentes, novas políticas privadas e grants herdados remanescentes; falhas cancelam tudo. Se o editor mantiver a transação abortada, executar `ROLLBACK;` antes de tentar novamente.
3. Migration transacional e reaplicável: snapshots estruturais before_state/after_state são imutáveis; reaplicação com drift é recusada antes de tocar objetos. O original é mantido na reaplicação. Não modifica registros, arquivos ou contadores existentes. Usa timeout/lock transacional; indisponibilidade ou RLS incompatível produz erro, sem abrir permissões automaticamente.
4. Executar `supabase/diagnostics/security_advisor_after_readonly.sql` após a aplicação. Conferir `snapshot.applied=true`, `rolled_back=false`, `unchanged_since_apply=true`, funções/ACL e bucket público. Ele usa READ ONLY/ROLLBACK e não retorna dados de usuários. Rodar novamente Security Advisor e comparar por achado, não apenas contagem.
5. Homologar manualmente login/cadastro/confirmar e-mail/recuperação/Google; imagens públicas; upload/substituição/exclusão administrativa; catálogo e download sem conta; favoritos/projetos A/B e exportação STL/3MF. Só depois autorizar merge/implantação. Não são necessárias novas variáveis ou mudança de Node/Hostinger.

O schema proprietário `am3d_security_private` não deve ser adicionado aos schemas expostos no Data API. Ele guarda somente definições/ACL/policies para rollback, tem USAGE/EXECUTE/tabela revogados dos clientes e service_role e RLS habilitada. Caso o Advisor inspecione esse schema, uma sugestão adicional de tabela sem policy é esperada e intencional; não se concede acesso decorativo para removê-la.

## Rollback

`supabase/rollback/202612040005_security_advisor_hardening.sql` é procedimento de emergência, **não executar normalmente**: restaura inclusive as permissões antigas inseguras. Usa snapshot proprietário, lock e transação; recusa mudanças estruturais posteriores, restaura funções/grants de tabela e coluna/políticas e confere equivalência com o original. Mantém dados gravados após aplicação. Repetir rollback concluído é no-op; reaplicar a mesma revisão depois de rollback é recusado e exige nova revisão. Snapshot permanece para auditoria. Rollback SQL não reverte código; preferir correção pontual se somente uma integração precisar ajuste.

## Validações e limites da evidência

Testes PostgreSQL isolados (PGlite) reproduzem o drift real e exercitam anon, usuários A/B, administrador e service_role: acesso direto/RPC, coluna, herança de PUBLIC/membership, bloqueio de listagem/escrita em images, CRUD admin, dados privados, downloads idempotentes, projetos/arquivos, limpeza por trigger, search_path hostil, auto-RLS por event trigger, reaplicação e rollback exato/recusa de drift. Não substituem o serviço Storage/Auth real; não houve alegação de testes autenticados em produção.

TypeScript, lint, suítes existentes, CAD, projetos/Designer, SEO/segurança, build Next.js e HTTP isolado fazem parte da validação deste PR. O teste XSS agora ignora `.local-tests`, já excluído do Git: o cache Bun de dependências de diagnóstico estava sendo confundido com código do app; os diretórios de código continuam cobertos. Os testes de HTTP negam logs anônimos e provam identidade administrativa validada no callback.

Audits npm completo/produção: zero achados. Scanner GitHub: 682 combinações nome/versão, 56 consultas, 85 advisories oficiais examinados, zero pacotes afetados. CodeQL security-extended e gate de alterações críticas são executados pelo CI deste PR; consultar o status atual no GitHub antes de merge. Testes 3MF opcionais que exigem arquivos privados podem apresentar SKIP explícito, sem ocultação.

Pendência externa preexistente: Undici 6.29.1 embutido no Node 22.23.5 informado pela Hostinger depende de atualização do runtime pelo provedor. Não se altera Node neste PR, nem se afirma zero vulnerabilidades no runtime inteiro porque o lockfile npm está limpo.


Revisão anterior à aplicação: consultar [backup, ordem de publicação, homologação e recuperação](SUPABASE_BACKUP_APLICACAO_RECUPERACAO.md). Publicar o código autorizado primeiro, verificar compatibilidade com banco anterior, depois aplicar SQL aprovado. Nenhum backup real foi executado pelo agente.
