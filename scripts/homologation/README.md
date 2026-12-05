# Homologação real Auth/Storage — VPS descartável

Executa manualmente no Ubuntu 24.04 com Docker Engine + Compose v2, Python 3.12+ e Git já instalados. Não instala pacotes no host, muda firewall, usa SSH, lê backups, inspeciona senhas ou utiliza o banco `am3d_restore`. Nenhum comando é direcionado a serviços do Supabase hospedado. Instagram, monitores e containers existentes não são alterados.

## Capacidade do VPS

1 vCPU e 3,8 GB de RAM podem comportar **somente a pilha mínima de homologação**, condicionada à memória livre real. Não executar a pilha Supabase completa nesse VPS junto com os serviços atuais. Não são iniciados Studio, Realtime, Analytics, imgproxy, Functions ou pooler.

O script exige `MemAvailable >=2458 MiB` e pelo menos 12 GiB livres em `/var/tmp`, antes de qualquer criação e novamente antes de iniciar serviços. Os 42 GB informados são suficientes em princípio, mas o teste mede o espaço atual. Nunca para containers existentes para liberar memória. Se recusar, usar um VPS maior ou uma janela em que o proprietário libere recursos de maneira deliberada; não baixar os limites de segurança para forçar execução.

Build/instalação são sequenciais, com limite de 1792 MiB e 0,65 CPU, antes dos serviços. Na fase de teste os limites somam 1920 MiB: PostgreSQL 512, app 512, Storage 320, runner 256, Auth 128, PostgREST 64, Mailpit 64, gateway HTTP 64. São tetos, não estimativa garantida de consumo. Limites de CPU e processos evitam concorrência ilimitada, mas 1 vCPU ainda pode ficar lento; reservar uma janela. OOM/timeouts são falha de homologação, nunca PASS. Não altera swap, cgroups do host ou o runtime da Hostinger. Um preload externo limita a descoberta de CPUs a uma e `RAYON_NUM_THREADS=1` limita o SWC. **Somente na cópia descartável de `next.config.ts`**, ativa `cpus:1`, `webpackMemoryOptimizations:true` e `webpackBuildWorker:true`: o compilador é liberado antes das etapas seguintes. O relatório registra essas diferenças de build; não é alegação de artefato bit a bit idêntico ao da Hostinger. Código funcional e configuração do checkout/produção não são editados. São [opções documentadas do Next](https://nextjs.org/docs/15/app/guides/memory-usage).

## Execução

Usar um checkout do **HEAD atualizado do PR #23**, que contém estes arquivos. O checkout deve ter o objeto Git `3304801eff774ee21be3d01038cbccd8d67e9d38` disponível. Não copiar `.env` de produção para ele. O script usa `git archive` desse commit para copiar somente os arquivos versionados da aplicação para uma pasta nova: nenhum `.env`, dump, cache ou arquivo privado não versionado é incluído.

No VPS, em uma pasta nova separada de `/root/am3d-pr23-test`:

```bash
git clone --branch security/supabase-advisor-hardening \
  https://github.com/marcos-patricio/AM3DSITENOVOO.git /root/am3d-pr23-services-source
cd /root/am3d-pr23-services-source
bash scripts/homologation/run.sh           # somente pré-requisitos, sem criar containers
bash scripts/homologation/run.sh --run     # cria, testa, gera relatório e remove só a stack criada
```

Se esse diretório já existir, escolher **outro diretório novo**; não sobrescrever o ambiente anterior. Se o repositório exigir autenticação, fazer o clone pelo método Git já utilizado pelo proprietário, sem enviar credenciais ao Codex. Não executar via `curl | bash`.

O terminal informa o diretório privado `/var/tmp/am3dpr23-DATA-ALEATORIO`. Aguardar terminar; a instalação/build em 1 vCPU pode demorar. Não é necessário abrir portas ou navegar no site. Se a sessão SSH cair, recuperar o relatório desse diretório e conferir containers com o label Compose correspondente; não repetir comandos de limpeza gerais.

## Isolamento e credenciais

- Cada execução gera nome Compose aleatório, nova rede `internal: true`, novo volume PostgreSQL e arquivos Storage em tmpfs. Não há `container_name` fixo nem portas publicadas, nem host networking, Docker socket ou diretórios existentes montados nos serviços.
- Downloads de imagens e `npm ci` têm acesso à internet somente na preparação. O build roda sem rede. Na fase de teste, os serviços compartilham apenas a rede interna; não acessam Google, Resend ou endpoints de produção. Mailpit captura e-mails locais e não tem relay configurado.
- Senha PostgreSQL, secret JWT, chaves anon/service e senhas de usuários são geradas por execução, válidas apenas nessa stack. Não são recebidas por argumento nem impressas no relatório. Arquivos privados ficam em diretório 0700 com umask 077. Root do VPS continua sendo autoridade sobre os segredos locais.
- O teste usa `admin@example.com` e outros endereços fictícios em `example.com`. Apenas a **cópia de SQL para o ambiente descartável** troca a constante de e-mail administrativo por esse endereço; a aplicação usa sua configuração `ADMIN_EMAIL`. Os arquivos SQL de produção e o código do commit 3304801 não são editados.
- As imagens têm tags fixas e os IDs locais resolvidos são registrados no relatório. O script não executa `docker system prune`, `docker volume prune`, `db reset`, comandos no container `am3d-restore-pr23` ou consultas no banco que passou pelo rollback.

## Matriz automatizada

Executa o código novo contra um **baseline legado sintético suportado**, construído a partir da fixture e migrations versionadas; depois aplica a migration corrigida nessa nova instância e repete os testes. Não reutiliza o banco revertido. É uma instância real de PostgreSQL/GoTrue/Storage/PostgREST, não os servidores HTTP mockados dos testes anteriores.

O baseline sintético não pretende ser cópia integral das 57 tabelas do dump real. A restauração e compatibilidade desse dump foram verificadas separadamente pelo proprietário. Aqui não são importados os quatro usuários reais nem arquivos de backup. As tabelas gerenciadas `auth`/`storage` vêm dos serviços reais, enquanto o legado público mínimo é criado pelos scripts do repositório.

Em ambos os estados são verificados: confirmação de cadastro obrigatória; e-mail capturado; PKCE real atravessando o callback Next; login, refresh e recuperação; alteração de senha e rejeição da antiga; administrador e usuário comum; logs de sessão sem identidade fabricada; JWT adulterado; upload administrativo com imagem reencodada; listagem/escrita de images antes/depois e CRUD admin; bytes STL/3MF por URL assinada sem cadastro; adulteração/expiração de assinatura; catálogo/Designer/redirecionamento; isolamento de projetos A/B e tabelas privadas; logout/refresh revogado. O baseline anterior deve reproduzir a exposição de images, e o corrigido deve negá-la; uma expectativa não é ocultada como SKIP.

## Relatório e encerramento

Compartilhar somente `report.json` e/ou `report.md` do diretório informado. `passed_local_scope` significa que as duas fases obrigatórias e a checagem de ausência de portas/rede interna passaram. `failed` identifica a etapa e, quando disponível, cada caso que já executou; exit code é diferente de zero. Não transformar falha em aprovação manual.

`private.log`, `private-services.log`, `compose.json`, `node.env`, arquivos SQL sintéticos e `src/node_modules` são **privados**, podem conter credenciais/URLs temporárias de teste e não devem ser enviados para o chat/GitHub. Em falha, revisar localmente e compartilhar apenas o erro redigido do relatório. O workflow GitHub anexa somente os dois relatórios, nunca esses arquivos privados.

O script encerra e remove containers/rede/volume **somente do seu projeto aleatório**, tanto em sucesso como em falha. Não remove o diretório de evidência ou imagens Docker do host. Em desligamento abrupto/SIGKILL pode não haver cleanup: conferir o nome/label do projeto antes de executar manualmente `docker compose -p NOME-EXATO -f /var/tmp/NOME-EXATO/compose.json down --volumes`. Nunca usar nomes do teste anterior ou limpeza global. Apagar o diretório de evidência só depois de guardar os relatórios e verificar seu caminho exato.

## Limites antes de publicar

Esta execução não testa Google OAuth externo, entrega SMTP/Resend/DNS, interface desktop/mobile ou Bambu Studio. Esses pontos continuam manuais e não aparecem como aprovados. Um JWT de acesso pode permanecer válido até expirar após logout; o teste exige revogação do refresh, sem prometer revogação instantânea de todo JWT.

O backup real e o ensaio de restauração aprovados pelo proprietário permanecem evidência separada. Somente após revisar este relatório e autorizar explicitamente poderá haver merge/publicação; aplicação em produção da migration também exige autorização específica. Nenhuma ação automática dessa natureza existe no instalador.

Fontes de configuração: [Compose oficial Supabase](https://github.com/supabase/supabase/blob/master/docker/docker-compose.yml), [self-hosting](https://supabase.com/docs/guides/self-hosting/docker), [Mailpit](https://mailpit.axllent.org/docs/api-v1/). Não é recomendação para usar esta stack mínima em produção.
