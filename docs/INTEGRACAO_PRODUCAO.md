# AM3DBR: integração do novo site com a infraestrutura existente

O projeto definitivo é `marcos-patricio/AM3DSITENOVOO`. O repositório `marcos-patricio/am3dsite` permanece intacto como backup. Este documento acompanha a branch `feat/integracao-infra-modelos`; não autoriza merge ou troca de repositório antes da preparação do banco e da homologação.

## Arquitetura e preservação

O novo projeto usa Next.js App Router, React 19, TypeScript, Tailwind 4, Radix, TanStack Query e Supabase. As interfaces desktop e mobile continuam separadas pelos layouts existentes, incluindo o tema claro desktop e escuro mobile. Catálogo físico, carrinho, orçamento, projetos e ERP foram preservados.

O ERP continua usando as tabelas existentes de produtos, clientes, vendas, materiais, estoque, produção e configurações. Novos campos de apresentação são aditivos; custos adicionais ficam em `product_costs`, restrita. Pedidos do site e orçamentos usam APIs no servidor. Dashboard e relatórios distinguem vendas confirmadas de rascunhos, orçamentos e cancelamentos, sem apresentar solicitações anônimas como receita recebida. O checkout valida preços e opções no catálogo, e as RPCs transacionais registram cliente, venda e pedido juntos. A primeira confirmação administrativa baixa o estoque de produtos uma única vez. Uma solicitação anônima de WhatsApp não reserva estoque nem confirma pagamento. Cancelamentos após baixa exigem ajuste administrativo do estoque quando apropriado; o sistema não presume devolução física. O estoque de materiais/insumos do ERP não é baixado novamente por esse fluxo.

Google OAuth, cookies SSR e a identidade administrativa existente foram mantidos. `getUser()` valida a sessão antes das APIs administrativas. O servidor usa `SUPABASE_SERVICE_ROLE_KEY` somente após autorização ou em operações públicas com validações específicas. `lib/supabase-server.ts` está marcado `server-only`. O callback utiliza `SITE_URL`, sem confiar no host encaminhado pelo visitante. HTTP é permitido apenas para homologação em loopback; a implantação pública requer HTTPS.

O AM3D Studio mantém catálogo digital, modelos premium e liberações, biblioteca, favoritos, configurações salvas, os três geradores paramétricos, fontes TTF, Worker, visualizador Three.js e kernel Manifold/WASM. STL e 3MF são gerados no navegador; a hospedagem não precisa instalar CAD nativo, Python, OpenSCAD ou outro serviço.

## Estado real verificado antes da migration complementar

Consulta somente de leitura em 03/12/2026 confirmou o Supabase já utilizado pelo site: produtos e categorias reais, duas linhas em `store_settings`, um modelo público legado e os seis modelos de demonstração do SQL histórico Studio. `orders` e `quotes` ainda não existiam. Google estava habilitado no Supabase Auth. Nenhum dado real, política, bucket ou variável da Hostinger foi alterado durante o desenvolvimento.

As leituras de configurações agora escolhem deterministicamente o menor UUID, priorizando o singleton `00000000-0000-0000-0000-000000000000` já existente. A outra linha permanece no banco. O painel edita a mesma linha que o site e o checkout leem. Não são mais publicados contatos, fretes, descontos ou catálogos comerciais inventados quando o banco está vazio ou indisponível. Os valores padrão restantes são identidade visual e parâmetros funcionais dos geradores.

## SQL obrigatório, pronto para execução

Execute **somente** o arquivo completo:

`supabase/migrations/202612030002_integracao_novo_site.sql`

Use o SQL Editor do mesmo projeto Supabase existente, com o papel administrativo padrão. Execute o arquivo inteiro, incluindo `BEGIN` e `COMMIT`. A migration `202612030001_modelos_3d.sql` já aplicada é pré-requisito e não precisa ser reaplicada. Não execute novamente `supabase_migration_unified_am3d.sql`, `supabase_migration_am3d_studio.sql` nem scripts históricos de hardening que removem políticas globalmente.

A migration complementar é transacional, idempotente e não contém `DROP TABLE`, exclusão de registros ou cópia de arquivos. Ela:

- adiciona os campos e tabelas necessários ao catálogo físico, ERP e Studio;
- importa modelos, categorias, arquivos, fotos, autoria, licença e histórico de downloads legados, mantendo IDs e slugs;
- referencia os mesmos objetos de `model3d-files` e `model3d-images`, sem duplicar bytes ou modificar o legado;
- arquiva e despublica somente os seis seeds demonstrativos quando o fingerprint original coincide e não há edições, arquivos ou relações reais; nenhum registro é apagado;
- exclui esses demos arquivados do catálogo, painel e estatísticas;
- mantém geradores reais e licenças padrão sem cadastrar modelos, preços ou estatísticas simuladas;
- cria RPCs transacionais de pedidos, status, ordenação de fotos, downloads e estatísticas;
- restringe as novas tabelas e buckets, sem substituir políticas de tabelas alheias à integração.

Se houver conflito real de slug entre um modelo legado e outro modelo do Studio, a execução aborta e desfaz a transação, em vez de sobrescrever dados ou trocar links silenciosamente. Envie somente a mensagem de erro para revisão, nunca chaves ou dados pessoais. Instalações parcialmente divergentes também precisam ser examinadas caso o SQL sinalize incompatibilidade; os testes cobrem o legado e o Studio histórico já aplicado, mas não substituem o schema efetivamente encontrado no projeto real.

Após a execução, estas consultas de conferência não retornam credenciais:

```sql
SELECT count(*) AS modelos_reais,
       count(*) FILTER (WHERE active) AS publicados
FROM public.digital_models WHERE NOT archived_demo;

SELECT count(*) AS demos_arquivados
FROM public.digital_models WHERE archived_demo;

SELECT id, public, file_size_limit
FROM storage.buckets
WHERE id IN ('model3d-files','model3d-images','digital-files','studio-images','quote-files');

SELECT public.studio_stats(current_date - 29, current_date);
```

Os cinco buckets listados devem ser privados. Fotos já existentes no bucket público antigo `studio-images` são convertidas em referências privadas sem copiar bytes; arquivos históricos maiores que o novo limite permanecem preservados. Os buckets novos e suas permissões são configurados pelo próprio SQL; não há etapa manual adicional para criá-los. Imagens Studio: 8 MiB; STL/3MF/ZIP: 50 MiB por arquivo; anexos de orçamento: 15 MiB. Esses limites não aumentam a franquia de armazenamento ou tráfego do plano Supabase; revise a capacidade contratada antes de publicar um catálogo grande.

## Downloads e links existentes

`/modelos` redireciona permanentemente para `/modelos-3d`; `/modelos/<slug>` mantém o mesmo slug no novo endereço. Links de produtos e páginas existentes continuam iguais. `/admin/modelos` redireciona para `/admin/studio`.

Modelos gratuitos publicados não exigem cadastro. Os arquivos permanecem privados e o servidor emite URLs assinadas de 60 segundos. Fotos novas reutilizam a preparação WebP de até 1600px do uploader legado, reduzindo tráfego e preservando os objetos antigos sem recompressão. Rascunhos são bloqueados nas páginas, APIs, consultas relacionadas e RLS. O painel oferece prévia privada do rascunho em `/admin/studio/<id>/preview`, com a mesma apresentação pública e sem liberar arquivos para visitantes. Fotos privadas são resolvidas por `/api/studio/images/<id>`; assinaturas não ficam gravadas no banco. Remoções e substituições no novo painel não removem os bytes compartilhados dos buckets legados, preservando o backup.

O servidor transforma o IP em HMAC diário usando `DOWNLOAD_HASH_SECRET`. Novos downloads não gravam IP bruto nem user agent. A RPC limita solicitações a 60 por janela de uma hora por hash; prévias também consomem esse limite. Um download conta uma vez por arquivo, hash e dia UTC. `digital_download_history` guarda o histórico individual autenticado separadamente; usuários na mesma rede mantêm bibliotecas próprias sem inflar contadores. A RPC `studio_record_user_download` grava ambos na mesma transação. Períodos das estatísticas usam `America/Sao_Paulo`. As operações no banco são atômicas e os visitantes não têm permissão de escrever contadores ou chamar essas RPCs. Históricos antigos eventualmente contendo IP não são apagados por esta migration aditiva.

“Baixar todos” é exibido quando existe ZIP cadastrado. Cadastre um ZIP com o pacote completo; o servidor não monta arquivos grandes em memória. O indicador de armazenamento soma os bytes dos arquivos e imagens cadastrados, sem duplicar referências iguais; não representa a franquia total da conta Supabase nem objetos órfãos de outros sistemas.

## Variáveis e Hostinger

**Nenhuma variável adicional obrigatória.** Reutilize as seis existentes:

| Variável | Uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Mesmo projeto Supabase atual; pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública atual, com RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Apenas servidor; nunca usar prefixo `NEXT_PUBLIC_` |
| `DOWNLOAD_HASH_SECRET` | Segredo aleatório estável de pelo menos 32 caracteres; manter o já configurado |
| `SITE_URL` | `https://am3dimpressoes.com.br` |
| `DOWNLOAD_IP_HEADER` | `x-real-ip`, sem aspas |

`ADMIN_EMAIL` e `NEXT_PUBLIC_ADMIN_EMAIL` são opcionais para o administrador atual. Não é necessário cadastrar `NEXT_PUBLIC_SITE_URL`: SEO e callback usam `SITE_URL`. Se futuramente trocar o administrador, alinhe os dois nomes de variável e a regra existente `public.is_admin()`; alterar somente uma dessas partes quebra a consistência das permissões.

A [documentação oficial do CDN da Hostinger](https://www.hostinger.com/support/hostinger-cdn-visitor-ip-addresses-in-logs-and-analytics/) orienta usar `X-Real-IP` em Node. O cabeçalho de IP deve ser sobrescrito pelo proxy confiável da Hostinger. O código não confia em cabeçalhos alternativos enviados pelo visitante. Ausência, lista de IPs ou valor inválido no cabeçalho configurado resulta em **HTTP 503** no download; o arquivo não é liberado sem a proteção. Confirme esse fluxo na homologação atrás do proxy real antes da publicação. Um teste local não comprova como o proxy do domínio encaminha cabeçalhos.

Na troca manual do repositório da Hostinger, mantenha Node.js **22.x atualizado** (validado com 22.23.5), gerenciador **npm**, raiz do projeto na raiz do repositório e implantação Node/Next.js. Instalação: `npm ci`; build: `npm run build`; início: `npm run start`. O Next respeita a porta fornecida pela plataforma. Não usar exportação estática ou enviar somente `public/`; APIs, autenticação e assinaturas precisam do processo Node. O lockfile npm foi sincronizado; o lockfile Bun e artefatos TypeScript gerados foram retirados para evitar seleção ambígua do gerenciador.

A [documentação Hostinger](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) confirma suporte ao Business e Node 22. Não é necessário acessar hPanel durante o desenvolvimento nem alterar DNS/infraestrutura para preparar este PR.

No Supabase Auth, mantenha o Site URL de produção e o callback `https://am3dimpressoes.com.br/auth/callback` na lista de redirecionamentos permitidos. Para um domínio de homologação diferente, acrescente somente seu callback exato e use esse domínio em `SITE_URL` no ambiente de homologação. Google já está habilitado; downloads gratuitos não dependem do provedor. Referências: [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

## Validação e liberação

Os testes locais usam fixtures exclusivamente em `tests/`; elas não são importadas pelo aplicativo. A prévia isolada não acessa Supabase ou Google reais e não contém credenciais reais.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run test:cad
npm audit
npm run build
# O build abaixo substitui .next por uma compilação com serviços locais fictícios.
# Nunca enviar essa pasta para a produção; a Hostinger sempre deve recompilar.
node tests/build-preview.mjs
node tests/studio-http.test.mjs
```

`tests/integration-sql.test.mjs` executa PostgreSQL isolado (PGlite), incluindo importação, idempotência, rollback, RLS, guardas Storage, contadores, prévias, favoritos, pedidos e baixa única de estoque. Também aplica o SQL Studio histórico antes do complemento para reproduzir o estado real encontrado. PGlite serializa sua conexão: isso verifica a operação SQL atômica, mas não equivale a uma carga com várias conexões independentes no Supabase real.

Os testes de categorias verificam IDs, slugs e nomes legados normalizados; os links do cabeçalho continuam usando dados reais mesmo após o preenchimento de slugs no banco. Os testes CAD verificam os três geradores, quatro fontes portuguesas, SVG, geometria Manifold, STL binário e estrutura 3MF. Os testes HTTP iniciam o build Next de produção contra um Supabase local de testes, validando rotas existentes, rascunhos, redirecionamentos, autorização administrativa e os bytes de um download assinado, callback PKCE local, histórico da biblioteca, cadastro, publicação, capas, galeria e gestão de arquivos.

Antes do merge, homologue com o banco preparado: abra o modelo legado pelos dois endereços, baixe sem login no navegador interno do Instagram, entre no painel com Google, crie rascunho, envie/reordene fotos, troque capa, envie/renomeie/substitua arquivos, publique, copie o link e confira estatísticas. Valide também produtos reais, carrinho, cupom real, orçamento com anexo, pedido e confirmação administrativa. Revise canais de contato, entrega e licenças no painel, usando os valores reais da operação.

O SQL complementar **ainda precisa ser executado pelo proprietário**, seguido da homologação e confirmação explícita. Não realizar merge nem trocar o repositório conectado antes disso. Após a liberação, a Hostinger recompila com as variáveis reais e publica a `main`; valide novamente domínio, proxy de IP, downloads, Google, painel e fluxos existentes. O repositório antigo e seus buckets/tabelas ficam disponíveis para retorno; dados novos do Studio não são automaticamente gravados no código antigo.
