# SEO e segurança — AM3DBR

Revisão de 03/12/2026, somente em `marcos-patricio/AM3DSITENOVOO`. Nenhuma alteração no banco ou no repositório de backup.

## SEO implementado

- `/robots.txt` permite o conteúdo público a Google e robôs de IA, incluindo GPTBot, OAI-SearchBot, ClaudeBot e PerplexityBot. Painel, APIs e áreas pessoais ficam excluídos. Robots é uma instrução de rastreamento, não controle de acesso.
- `/sitemap.xml` lista as páginas canônicas e pagina consultas aos produtos e modelos efetivamente publicados. Não inclui rascunhos, itens arquivados, carrinho ou páginas pessoais. Falha de consulta não é disfarçada com registros simulados.
- Títulos, descrições, Open Graph e canonical por página pública; produtos, modelos e geradores têm metadados individuais. Filtros do catálogo apontam para o catálogo principal. `/catalogo`, `/modelos`, seus links individuais antigos e o domínio `www` usam 301 para o endereço canônico. A terminação HTTPS continua sob a Hostinger.
- Dados públicos de home, catálogo, categorias, projetos e contatos são obtidos com cliente anônimo no servidor e hidratados no React Query. As funções interativas e o design continuam no cliente. O cache React Query deixa de ser um singleton compartilhado durante SSR.
- Um H1 por página pública no HTML inicial; cabeçalho duplicado no download mobile corrigido. Geradores passam a ter H1 próprio. Testes HTTP verificam o HTML sem executar JavaScript.
- JSON-LD `Organization`, `Service`, `FAQPage` e `BreadcrumbList`, além de `Product` nos produtos. Serialização escapa `<`, `>` e separadores Unicode contra encerramento de script. As perguntas e respostas também são exibidas na página Como funciona.
- Nome e contato vêm do mesmo cadastro público do painel. O proprietário informou que **não possui Google Meu Negócio**; não há endereço ou NAP externo inventado. Sem perfil, não se declara uma conferência inexistente.
- Logo e imagens locais principais em WebP. Uploads administrativos de imagens válidas são decodificados e convertidos em WebP; arquivos legados já armazenados não são apagados ou migrados. Fotos legadas privadas mantêm sua entrega assinada original. O otimizador Next negocia WebP para imagens raster elegíveis. Imagens de conteúdo têm ALT; imagens exclusivamente decorativas mantêm `alt=""` intencionalmente.
- `noindex` é intencional no painel, carrinho, favoritos, biblioteca, prévias e páginas não encontradas. Não está presente nas páginas públicas indexáveis.

Dados estruturados e robots não garantem indexação, citação por IA, posição ou apresentação especial no Google. As regras do provedor de hospedagem também podem bloquear robôs antes de a requisição alcançar o aplicativo.

## Auditoria OWASP Top 10:2025

Foram inspecionados os fluxos de rotas públicas e privadas, APIs, autenticação e callback, clientes Supabase, migrations e RLS versionadas, Storage, uploads, downloads, ERP, carrinho, preços, geradores CAD, renderização de HTML, configuração de produção, dependências e workflows. As migrations são avaliadas por leitura e pelos testes existentes; esta revisão não altera nem atesta configurações não acessíveis do Supabase/Hostinger.

| Risco | Controles e resultado |
| --- | --- |
| A01 — Controle de acesso | APIs administrativas verificam usuário no servidor; dados pessoais usam proprietário autenticado. Leituras públicas de produto passam a exigir `active=true`. Arquivos e rascunhos continuam privados e com URLs assinadas. |
| A02 — Configuração | HTTPS/HSTS, CSP, `nosniff` e proteção de enquadramento existentes preservados. Áreas privadas têm `noindex` e cache privado. A main passa a exigir PR e verificações, inclusive para administradores. |
| A03 — Cadeia de fornecimento | Lockfile, `npm ci`, auditoria npm moderada ou superior no CI, actions fixadas por SHA, CodeQL e Dependabot semanal. `sharp` fica declarado diretamente, sem depender de instalação transitiva do Next. |
| A04 — Criptografia | Service role somente em módulos de servidor; sessões verificadas com `getUser`. Downloads mantêm HMAC diário, sem gravar IP bruto. Cookies do carrinho são HttpOnly, Secure em produção e SameSite. |
| A05 — Injeção | React escapa texto; JSON-LD recebe serialização segura. Consultas Supabase usam filtros parametrizados. Upload público de SVG ativo é recusado; imagens são decodificadas e regravadas, com MIME derivado do conteúdo. |
| A06 — Projeto inseguro | Preços e estoque continuam autoritativos no servidor; pedidos idempotentes e contadores atômicos preservados. Corpo de upload administrativo e JSONs administrativos passam a ter limite durante a leitura. |
| A07 — Autenticação | Proteções do painel e callback OAuth mantidas. CSRF: mutações rejeitam Origin externo e `Sec-Fetch-Site: cross-site` antes de processar dados. Clientes não browser podem omitir Origin e continuam sujeitos à autenticação/limites. |
| A08 — Integridade | Arquivos críticos modificados exigem registro de auditoria com SHA-256 do conteúdo exato. Arquivos órfãos e substituições mantêm as proteções existentes. Arquivos CAD não são executados no servidor. |
| A09 — Logs e monitoração | Eventos de login não aceitam alegação pública de sucesso autenticado e não retêm IP bruto. CI e CodeQL deixam evidências no PR; análise semanal incluída. |
| A10 — Condições excepcionais | Dados indisponíveis não liberam downloads nem confirmam pedido sem persistência. Limites, assinaturas de arquivos, autorização e falhas de RPC possuem testes de regressão. |

## Achados corrigidos nesta revisão

1. Leitura sem limite do multipart em `/api/admin/upload`, permitindo uso excessivo de memória mesmo com checagem posterior de tamanho.
2. Upload administrativo aceitava extensão/MIME declarados, inclusive SVG ativo, sem decodificação do conteúdo. Agora usa regravação raster e limites de pixels/quadros.
3. Alguns JSONs administrativos eram lidos sem limite. O limite é aplicado ao stream, não só ao cabeçalho Content-Length.
4. Faltava proteção uniforme de Origin/Fetch Metadata para mutações fora do endpoint de downloads.
5. Cache React Query criado globalmente poderia compartilhar estado de renderização entre requisições. Agora cada instância de provider cria seu próprio cache.
6. Detalhes de produto não explicitavam a condição de publicação; agora produtos inativos retornam página não encontrada.
7. JSON-LD de produto precisava de serialização segura e canonical; adicionados e testados.
8. SVG de banner tinha fechamento XML inválido; corrigido antes de gerar sua versão WebP.

## Barreiras para publicação

A proteção real da main exige `validate`, `CodeQL` e `Auditoria de mudanças críticas`, vinculados ao app GitHub Actions, com branch atualizada e conversas resolvidas. Force-push, exclusão e bypass administrativo são bloqueados. Não se habilita auto-merge ignorando falhas. CI executa os testes funcionais, SQL e CAD já existentes, além dos novos testes de SEO/segurança e HTTP.

O registro em `docs/audits/*.json` deve conter os hashes dos arquivos críticos modificados, achados e decisão. Código ou workflow alterado depois da revisão invalida o hash e exige nova auditoria. O registro não substitui revisão independente: o proprietário continua responsável por revisar as mudanças. Não foi exigida aprovação de uma segunda conta porque o repositório é mantido pelo próprio autor; essa exigência pode ser acrescentada quando houver um segundo revisor autorizado.

## Limitações e operação

- CSP ainda permite scripts inline exigidos pelo comportamento existente do Next/aplicação. Saídas variáveis são escapadas. Uma migração para CSP com nonce deve ser homologada separadamente para evitar quebrar autenticação e CAD.
- Os limites de orçamentos/carrinho/logs são por processo; downloads usam o controle persistente no banco já aplicado. A proteção de rede/CDN e eventual mitigação distribuída pertencem à Hostinger. Não foram realizados testes de carga ou de negação de serviço em produção.
- Não foi executado pentest autenticado completo nem acesso administrativo à hospedagem ou inspeção direta do catálogo de políticas do banco real. Não se promete ausência absoluta de vulnerabilidades.
- Ative MFA nas contas GitHub, Hostinger, Google e Supabase e restrinja acesso às chaves de servidor. Nenhuma credencial deve ser adicionada ao repositório.
- Após o deploy, o relatório HTTP deve confirmar respostas reais, canonical, H1, robots, sitemap e bloqueio administrativo. Login, upload e checkout reais continuam sob validação manual do proprietário, sem criar pedidos fictícios em produção.

## Referências primárias

- [OWASP Top 10:2025](https://top10.owasp.org/2025/)
- [Robôs OpenAI](https://developers.openai.com/api/docs/bots)
- [Sitemaps — Google Search Central](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- [JSON-LD no Next.js](https://nextjs.org/docs/app/guides/json-ld)
- [Proteção de branches — GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
