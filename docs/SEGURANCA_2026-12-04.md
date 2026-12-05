# Auditoria de segurança — AM3DSITENOVOO

Data de referência: 04/12/2026, America/Sao_Paulo. Base: `627e60e194ef8db6314138232bbcfccea718face`. As evidências JSON usam timestamps UTC.

## Resultado e escopo

O lockfile corrigido apresenta **zero vulnerabilidades no npm audit completo, no npm audit de produção e no cruzamento adicional com os avisos oficiais consultados do GitHub**. Isso não certifica ausência de falhas desconhecidas nem resolve automaticamente a cópia do Undici embutida no Node da hospedagem. A versão exata desse runtime ainda precisa ser identificada pelos logs privados.

Foram revisados dependências diretas/transitivas, rotas e serviços de aplicação, autenticação, autorização, renderização, uploads, CAD, migrations/RLS/Storage, workflows e proteção dos caminhos administrativos. Nenhum banco de produção foi modificado. Sem navegador, capturas ou alteração de layout.

O relatório informado da Hostinger tinha 16 ocorrências. O levantamento atual encontrou **17 registros aplicáveis aos pacotes antigos: 10 altos, 5 médios e 2 baixos**, incluindo um aviso novo restrito ao código Go distribuído pelo flatted. Sem os IDs do relatório original não é possível reconciliar cada classificação ou o aviso “desconhecido” com aquele snapshot. Os registros e URLs exatos estão em [security/2026-12-04-dependencies.json](security/2026-12-04-dependencies.json).

## Correções nas dependências

| Pacote/caminho | Antes | Depois | Resultado |
| --- | --- | --- | --- |
| jsdom → undici, desenvolvimento | 8.14.0 | 8.14.1 | Corrigidos 13 avisos recentes sobre TLS, cache, credenciais e disponibilidade |
| eslint → file-entry-cache → flat-cache → flatted, desenvolvimento | 3.4.4 | 3.6.1 | Corrigidos três avisos JavaScript e o aviso Go recente |
| semver | 7.8.5 transitivo | 7.8.6, também declarado em devDependencies | Comparação explícita de intervalos do scanner complementar |

O `flatted 3.5.0` resolve os três avisos JavaScript de novembro; o patch oficial `3.6.1` também corrige o código Go distribuído no mesmo pacote, sem mudar os entrypoints JavaScript. O site não executa esse código Go. Não foi classificado como exploração demonstrada da aplicação. Fontes: [Undici 8.14.1](https://github.com/nodejs/undici/releases/tag/v8.14.1), [flatted 3.5.0](https://github.com/WebReflection/flatted/releases/tag/v3.5.0), [flatted 3.6.1](https://github.com/WebReflection/flatted/releases/tag/v3.6.1).

Foram usados overrides compatíveis dentro das mesmas versões principais, com integridades atualizadas no package-lock. Nenhum `npm audit fix --force`, exclusão de alerta ou dependência removida para esconder problemas. Os avisos do npm sobre ESLint 9 fora de suporte e `next lint` obsoleto permanecem visíveis; não são tratados como vulnerabilidades comprovadas. Uma migração de Next/ESLint de versão principal exige homologação própria.

## Por que o npm audit sozinho não bastava

O audit já retornava zero **antes** das correções. Os avisos dos mantenedores ainda não estavam todos refletidos no feed do npm.

O comando novo `npm run audit:github` consulta todas as **682 combinações nome/versão** do lockfile, incluindo dependências aninhadas, opcionais por plataforma e de desenvolvimento. Consulta as categorias reviewed, unreviewed e malware da API global, sem filtro por data, e complementa com as publicações dos mantenedores de undici e flatted. No snapshot final foram examinados 85 advisories distintos em 56 consultas iniciais, com paginação completa quando necessária.

O scanner não faz allowlist de GHSA. Falha em caso de achado de qualquer severidade, faixa desconhecida, metadados insuficientes ou erro da API. Respeita registros retirados pelos mantenedores e normaliza a notação dos intervalos publicados. Patches explícitos por linha principal de um registro do mantenedor são diferenciados de `first_patched_version` global, evitando ocultar reintroduções. Esses casos possuem testes. Limite: avisos ainda privados ou não presentes nas fontes consultadas não podem ser detectados.

## Revisão da aplicação

| Área | Verificações e resultado |
| --- | --- |
| SQL Injection | PostgREST/Supabase usam parâmetros, UUIDs e tabelas selecionadas por listas fixas. RPCs recebem JSON tipado; SQL dinâmico das migrations usa identificadores formatados e listas controladas. Não encontrado caminho de SQL arbitrário originado de visitante nos trechos revisados. |
| XSS | React escapa texto; Markdown ignora HTML e restringe elementos/URLs; SVG rejeita scripts, eventos, DTD e referências externas; JSON-LD escapa fechamento de script. DOMPurify atualizado e testes de regressão aprovados. |
| CSRF | Middleware valida Origin/Sec-Fetch-Site; downloads, fontes de templates e eventos exigem origem permitida. Cookies do carrinho são HttpOnly/SameSite=Lax. Clientes sem Origin continuam previstos pela política existente; autenticação/autorização permanecem obrigatórias. |
| SSRF | Proxy de avatar limita HTTPS ao domínio Google permitido, rejeita redirects, aplica timeout e limites de tamanho/pixels. Storage usa buckets autorizados e caminhos cadastrados, sem aceitar URL arbitrária de download. |
| Comandos/código | Não encontrado shell, eval ou execução de comando controlado por visitante no código de aplicação. CAD roda em workers com limites; scripts de teste não são APIs. |
| Autenticação | Identidade validada no servidor por getUser; admin requer e-mail autorizado e confirmado. Callback PKCE usa origem configurada e destino interno validado. Cadastro/recuperação exigem 12–128 caracteres no cliente; a regra correspondente deve permanecer no Supabase Auth. |
| Autorização/IDOR | 34 handlers em 18 rotas administrativas testados diretamente negam acesso antes do banco/corpo, mesmo sem middleware. `log-login` é exceção pública intencional: aceita somente falha, com limites e sem IP bruto persistido. Projetos/assets/perfil aplicam user_id obtido da sessão; drafts e versões privadas dependem de admin, vínculo pessoal ou publicação autorizada. |
| Uploads | Limites de corpo em streaming; extensões e assinaturas, reprocessamento de imagens, limites de pixels, SVG restrito; ZIP/XML/CAD verificam caminhos, profundidade, quantidade, expansão real, malhas e complexidade. Upload de modelos é administrativo; assets pessoais usam reserva/quota atômica. Arquivos de orçamento permanecem privados. |
| Credenciais | Varredura dos arquivos versionados não encontrou private keys, tokens privados ou JWT service_role literais. Somente `.env.example` é versionado. Service role e segredo de hash ficam em módulos server-only; nenhuma credencial foi impressa. |
| Disponibilidade/abuso | Downloads e prévias têm orçamento persistente/RPC e falham fechados; HMAC rotativo evita guardar IP bruto. Adicionados limites de 30 alterações de favoritos e 10 pedidos de liberação por minuto/conta, também com bucket de rede. Loja, uploads pessoais, projetos e eventos mantêm os limites existentes. |

Os limites em memória das ações gerais são **por processo** e reiniciam com a instância; não substituem proteção distribuída/WAF. Os limites críticos de download/prévia e reservas de armazenamento permanecem no PostgreSQL com transações/locks. URL assinada pode ser reutilizada durante sua curta validade; contador mede solicitação autorizada, não prova transferência concluída. Não foi feita tentativa destrutiva, brute force ou teste de carga na produção.

A CSP existente ainda admite scripts inline para a hidratação do Next e compilação WASM para CAD. Ela não substitui escaping/sanitização. Nonces por resposta podem reforçá-la, mas precisam de alteração específica de renderização/cache e homologação; não foi introduzida uma política que quebrasse o site. SVG no otimizador permanece servido como attachment sob sandbox/CSP restrita. Política de senha, CAPTCHA/MFA e limites do Supabase Auth não foram alterados nem auditados pela Management API; confirmar no provedor a política mínima de 12 caracteres já orientada.

## Supabase e produção

Migrations versionadas foram revisadas e exercitadas no PostgreSQL isolado: RLS por dono/admin, guards restritivos contra políticas legadas amplas, privilégios de coluna para contadores, revogações de RPCs definer, search_path controlado, preservação de dados e buckets privados. Foram mantidos SQL e infraestrutura existentes.

GETs anônimos no Supabase real retornaram acesso negado ou conjunto vazio para clientes, vendas, pedidos, orçamentos, custos, logs, downloads, assets e configurações pessoais. Consultas diretas aos contadores das duas tabelas de modelos foram negadas. Esses testes de leitura não provam o estado completo de todos os papéis e políticas em produção.

O arquivo opcional [security_readonly.sql](../supabase/diagnostics/security_readonly.sql) consulta tabelas, políticas, funções, grants, views e buckets em transação READ ONLY, terminando com ROLLBACK. Pode ser executado no SQL Editor para verificar drift do banco real; não é migration nem requisito novo da aplicação. Não foi executado remotamente por este trabalho. Acesso autenticado real com contas de pessoas distintas e configuração do Auth/SMTP dependem da homologação do proprietário.

Produção, somente leitura: `/modelos-3d` HTTP 200; `/admin/studio` redireciona ao login; APIs administrativas de overview, indicadores, usuários e configurações HTTP 401; `/suportecelular` HTTP 307 com UTMs preservadas. Downloads completos/assinados, deduplicação, painel autenticado e editor foram verificados em infraestrutura isolada, sem mudar estatísticas ou dados reais.

## Runtime, Node 24 e Bun

O runtime local de validação foi **Node 22.23.5**, cujo Undici embutido é **6.29.1**. A produção foi informada como Node 22.x/Next.js com instalador Bun; a versão exata não está disponível no painel. O override npm **não troca o Undici interno do Node**.

Atualização após o PR #21: o proprietário confirmou a versão real nos logs privados da Hostinger e informou implantação sem erros. A pendência de atualização do Undici embutido permanece com o provedor. Os valores exatos de produção não são republicados aqui. Log sem erros não comprova ausência de vulnerabilidades. A ausência do nome de um pacote no log resumido do Bun também não comprova a versão instalada; ver [verificação da instalação](BUN_INSTALLED_DEPENDENCIES.md).

O patch oficial [Undici 6.29.2](https://github.com/nodejs/undici/releases/tag/v6.29.2) corrige quatro avisos novos na linha 6.x. Um deles, [GHSA-h5rf-4xrf-76mc](https://github.com/nodejs/undici/security/advisories/GHSA-h5rf-4xrf-76mc), afeta `fetch()` e pode encerrar o processo ao receber uma resposta maliciosa com backpressure. O aplicativo usa destinos externos restritos, o que reduz a superfície, mas não equivale a corrigir o runtime. Um registro antigo de Socks5ProxyAgent tem intervalo amplo no metadata; sua descrição situa a introdução na linha 7.23, e esse agente não é usado pelo projeto.

Foi acrescentado `instrumentation.ts` com importação exclusiva Node de módulo server-only. Na inicialização de cada processo, o log privado contém somente:

```text
[AM3DBR runtime] {"node":"v…","undici":"…"}
```

Sem endpoint, headers públicos, cookies, objetos de usuário, ambiente ou segredos. Teste HTTP confirma o log e a ausência desse diagnóstico nos chunks JavaScript públicos. Após implantação, conferir essa linha nos logs de execução da Hostinger. Se a cópia for 6.x anterior a 6.29.2, solicitar ao provedor runtime corrigido; na linha 7.x os avisos recentes apontam para 7.30.4. Não substituir manualmente os arquivos internos do Node.

Não foi feita migração para Node 24. A distribuição oficial atual [24.23.0 embute Undici 7.30.2](https://raw.githubusercontent.com/nodejs/node/v24.23.0/deps/undici/src/package.json), também anterior ao patch, portanto mudar apenas de 22 para 24 não comprova ganho de segurança. O contrato engines/CI do projeto permanece 22.x, e a compatibilidade integral com 24 não foi declarada nem homologada neste PR. O Node anunciou [novas atualizações de segurança para 09/12/2026](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases); conferir as versões efetivamente liberadas e disponibilizadas pela Hostinger.

Bun foi verificado em pasta isolada, com **1.4.5**, usando `install --frozen-lockfile --ignore-scripts --dry-run`: migrou package-lock v3 em memória e preservou undici 8.14.1/flatted 3.6.1. Nenhum segundo lockfile foi adicionado ao projeto. Bun como instalador não implica usar o runtime Bun. A versão exata do instalador Hostinger segue desconhecida; não reutilizar um bun.lock antigo gerado por implantação anterior em preferência ao package-lock atualizado. Fontes: [migração de lockfile](https://bun.sh/docs/pm/lockfile), [overrides](https://bun.sh/docs/pm/overrides).

## Monitoramento e validações

- Alertas de vulnerabilidade e PRs automáticos de correção do Dependabot habilitados e confirmados pela API do repositório. Sem auto-merge.
- Configuração npm diária; GitHub Actions permanece semanal. Novas versões exigem os checks e revisão já existentes.
- CI obrigatório `validate` agora falha também por vulnerabilidade baixa do npm, audit de produção ou advisory complementar. Nenhuma verificação anterior foi desativada.
- O gate de revisão crítica também cobre instrumentation, componentes de autenticação e o renderizador Markdown; hashes de revisão continuam exigidos antes do merge.
- Workflow diário/manual repete apenas os audits, incluindo fontes oficiais. A agenda/configuração nova entra em vigor após merge deste PR.
- TypeScript, lint, npm test, CAD, projetos/Designer, SEO/segurança e build de produção aprovados com Node 22.23.5. Testes HTTP cobrem catálogo, rascunhos, proteção administrativa, bytes assinados, deduplicação e link curto com UTMs.
- Três casos opcionais que dependem de arquivos 3MF privados permaneceram com SKIP padrão por ausência das variáveis de diretório nesta execução; os testes CAD/3MF sintéticos passaram. Não foi alegada homologação física ou visual no Bambu Studio.
- Avisos de cache do webpack e obsolescência do lint/ESLint permaneceram visíveis; não causaram erro de compilação nem foram ocultados.

**Pendência externa para afirmar zero no ambiente inteiro:** identificar e, se necessário, atualizar o runtime real da Hostinger. **Nenhuma nova variável, migration ou mudança do banco de produção é necessária para este PR.** As correções só chegarão à aplicação publicada após revisão, merge e implantação. A auditoria reflete as fontes e o código disponíveis neste instante, não uma garantia permanente de segurança.
