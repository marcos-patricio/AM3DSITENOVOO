# Backup, aplicação e recuperação — PR #23

Este procedimento é para execução **manual pelo proprietário**, depois da revisão. Nenhum comando remoto deste documento foi executado pelo agente. Não há backup completo realizado/validado ainda. O snapshot da migration guarda definições e permissões; **não substitui backup do banco nem dos bytes do Storage**.

## 1. Ambiente e condição para prosseguir

Usar um VPS Linux confiável ou Ubuntu/WSL no computador, com disco criptografado, espaço livre suficiente e acesso restrito. No Windows, manter os arquivos no filesystem do WSL, fora do repositório, OneDrive e pastas públicas. Instalar clientes PostgreSQL da **mesma versão principal do servidor**, `rclone`, `gpg`, `jq` e ferramentas GNU por fontes oficiais. Não mudar o runtime do site. `pg_dump` mais antigo que o servidor não serve; não ignorar esse erro.

Os comandos abaixo são Bash. Executar os blocos na mesma sessão. Não usar `set -x`, gravação/transcrição de terminal ou CI para inserir segredos. Nunca colocar senha em URL, argumentos, arquivo do Git ou mensagens. Prompts `-W` do PostgreSQL pedem a senha sem eco; S3 usa prompts sem eco e variáveis temporárias. Root e processos com privilégios equivalentes no VPS continuam capazes de ler memória/ambiente: usar apenas máquina confiável.

Planejar uma janela sem uploads, substituições, exclusões, edição de modelos/projetos, tarefas de limpeza e outras gravações. Uma tela de manutenção do site não bloqueia clientes diretos do Supabase nem jobs externos. Interromper todos os gravadores conhecidos; se não puder garantir isso, **não declarar consistência atômica entre PostgreSQL e Storage**. O dump PostgreSQL tem snapshot consistente próprio; não há transação distribuída que congele os bytes do Storage junto com ele. Inventários antes/depois e comparação de bytes são uma defesa adicional, não um substituto dessa janela.

Antes da migration, são obrigatórios: dump sem erros, arquivos de todos os buckets copiados, verificação completa, segunda cópia criptografada e ensaio de recuperação isolado. Se qualquer etapa falhar, não publicar nem aplicar SQL.

## 2. Preparar diretório e conexão PostgreSQL

No painel Connect copiar apenas host, porta, usuário e nome do banco. Preferir conexão direta (IPv6); se indisponível, usar **Session pooler** porta 5432, com usuário indicado no painel. Não usar Transaction pooler porta 6543. Não redefinir a senha sem necessidade.

```bash
set -euo pipefail
set +x
umask 077
backup_root="$HOME/am3d-backups"
mkdir -p "$backup_root"
backup_dir=$(mktemp -d "$backup_root/pre-pr23-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")
chmod 700 "$backup_dir"
read -rp 'PostgreSQL host (sem URL/senha): ' PGHOST
read -rp 'PostgreSQL porta: ' PGPORT
read -rp 'PostgreSQL usuário: ' PGUSER
read -rp 'PostgreSQL banco [postgres]: ' PGDATABASE
PGDATABASE=${PGDATABASE:-postgres}
export PGHOST PGPORT PGUSER PGDATABASE
export PGSSLMODE=verify-full
export PGSSLROOTCERT=/etc/ssl/certs/ca-certificates.crt
export PGCONNECT_TIMEOUT=15
unset PGPASSWORD PGSERVICE PGSERVICEFILE
export PGPASSFILE=/dev/null
psql -X -W -v ON_ERROR_STOP=1 -Atc 'SHOW server_version;' > "$backup_dir/server-version.txt"
pg_dump --version > "$backup_dir/pg-dump-version.txt"
```

Conferir os dois arquivos localmente. Se `verify-full` falhar por CA, usar o certificado oficial do projeto como `PGSSLROOTCERT`; não desativar verificação de hostname/TLS. Nenhum segredo está nos arquivos de versão.

## 3. Banco completo e metadados de Storage

`pg_dump` abaixo não usa exclusão de schema: inclui dados/tabelas/funções/policies/grants de `public`, `auth`, `storage`, schemas privados e histórico de migrations presentes, dentro do que o usuário de backup consegue ler. Objetos internos de extensões são representados por suas extensões, não cópias de catálogos do sistema. Se alguma tabela ou schema não puder ser lido, **a etapa falhou**; não prosseguir com um dump parcial. Dumps podem conter hashes de senhas, tokens, dados pessoais e segredos de tabelas: tratá-los como confidenciais.

```bash
psql -X -W -v ON_ERROR_STOP=1 -Atc \
  'SELECT row_to_json(x) FROM storage.buckets x ORDER BY id;' \
  > "$backup_dir/buckets-before.jsonl"
psql -X -W -v ON_ERROR_STOP=1 -Atc \
  'SELECT row_to_json(x) FROM storage.objects x ORDER BY bucket_id,name;' \
  > "$backup_dir/objects-before.jsonl"
pg_dump -W --format=custom --verbose \
  --file="$backup_dir/database.dump" 2> "$backup_dir/pg-dump.log"
pg_dumpall -W --database="$PGDATABASE" --roles-only --no-role-passwords \
  --file="$backup_dir/roles-no-passwords.sql" 2> "$backup_dir/roles-dump.log"
pg_restore --list "$backup_dir/database.dump" > "$backup_dir/database.toc"
pg_restore --file=/dev/null "$backup_dir/database.dump"
```

`pg_restore --list` sozinho não verifica todos os blocos de dados. O segundo comando lê/decodifica todo o arquivo; o ensaio de restauração abaixo verifica sua aplicação. Conferir no TOC as tabelas `auth.users`, `auth.identities`, `storage.buckets`, `storage.objects`, produtos/clientes/vendas/configurações e tabelas de modelos/Studio, além das funções e políticas. Se uma tabela esperada existe no projeto e não consta, interromper. Roles sem senhas são intencionais: senhas de conexão do projeto e de roles LOGIN serão reconfiguradas por canal seguro numa recuperação, nunca incluídas em texto aberto.

Guardar também contagens consistentes com o próprio dump durante o ensaio; contagens lidas depois de novas gravações em produção podem divergir legitimamente. Para a comparação de Storage, os inventários serão mantidos estáveis durante a janela.

## 4. Copiar os bytes originais de TODOS os buckets

No painel Storage → S3 obter endpoint e região exatos e criar credenciais S3 temporárias. Essas chaves têm acesso amplo e ignoram RLS; não são anon key nem service_role e **não entram na Hostinger**. Usar somente para o backup e revogar após terminar. S3 não exige tornar buckets privados públicos.

```bash
export RCLONE_CONFIG_SUPABASE_TYPE=s3
export RCLONE_CONFIG_SUPABASE_PROVIDER=Other
export RCLONE_CONFIG_SUPABASE_ENV_AUTH=false
export RCLONE_CONFIG_SUPABASE_FORCE_PATH_STYLE=true
export RCLONE_CONFIG_SUPABASE_LIST_VERSION=2
read -rp 'Endpoint S3 HTTPS exato do painel: ' RCLONE_CONFIG_SUPABASE_ENDPOINT
read -rp 'Região S3: ' RCLONE_CONFIG_SUPABASE_REGION
read -rsp 'S3 Access Key ID: ' RCLONE_CONFIG_SUPABASE_ACCESS_KEY_ID; printf '\n'
read -rsp 'S3 Secret Access Key: ' RCLONE_CONFIG_SUPABASE_SECRET_ACCESS_KEY; printf '\n'
export RCLONE_CONFIG_SUPABASE_ENDPOINT RCLONE_CONFIG_SUPABASE_REGION
export RCLONE_CONFIG_SUPABASE_ACCESS_KEY_ID RCLONE_CONFIG_SUPABASE_SECRET_ACCESS_KEY
rclone --config /dev/null lsf supabase: --dirs-only > "$backup_dir/s3-buckets.txt"
mkdir "$backup_dir/storage"
while IFS= read -r bucket; do
  bucket=${bucket%/}
  test -n "$bucket"
  test "$bucket" != '.' && test "$bucket" != '..' && test "${bucket#*/}" = "$bucket"
  mkdir -p "$backup_dir/storage/$bucket"
  rclone --config /dev/null copy "supabase:$bucket" "$backup_dir/storage/$bucket" \
    --transfers 2 --checkers 2 --retries 3
  rclone --config /dev/null check "supabase:$bucket" "$backup_dir/storage/$bucket" \
    --download --checkers 2
done < "$backup_dir/s3-buckets.txt"
```

`copy` lê a origem e grava somente no disco local; **não usar `sync`, `move` ou `delete`** no backup. `check --download` lê os bytes para comparar, inclusive arquivos privados e grandes, sem confiar em ETag multipart como SHA-256. Consome tráfego/egress e tempo; dimensionar antes conforme volume. Buckets vazios permanecem no inventário e em diretórios locais. S3 cobre buckets normais de arquivos; se o projeto tiver Analytics/Vector buckets ou versões históricas não expostas por S3, esse procedimento não é backup desses serviços e exige exportação específica antes de chamá-lo completo.

Comparar a lista S3 com a lista de buckets do banco, sem pressupor nomes conhecidos:

```bash
jq -r '.id' "$backup_dir/buckets-before.jsonl" | LC_ALL=C sort > "$backup_dir/db-bucket-ids.txt"
sed 's:/$::' "$backup_dir/s3-buckets.txt" | LC_ALL=C sort > "$backup_dir/s3-bucket-ids.txt"
diff -u "$backup_dir/db-bucket-ids.txt" "$backup_dir/s3-bucket-ids.txt"
psql -X -W -v ON_ERROR_STOP=1 -Atc \
  'SELECT row_to_json(x) FROM storage.buckets x ORDER BY id;' \
  > "$backup_dir/buckets-after.jsonl"
psql -X -W -v ON_ERROR_STOP=1 -Atc \
  'SELECT row_to_json(x) FROM storage.objects x ORDER BY bucket_id,name;' \
  > "$backup_dir/objects-after.jsonl"
cmp "$backup_dir/buckets-before.jsonl" "$backup_dir/buckets-after.jsonl"
cmp "$backup_dir/objects-before.jsonl" "$backup_dir/objects-after.jsonl"
unset RCLONE_CONFIG_SUPABASE_ACCESS_KEY_ID RCLONE_CONFIG_SUPABASE_SECRET_ACCESS_KEY
```

Qualquer diferença exige investigar, suspender gravadores e produzir **um novo conjunto em novo diretório**, incluindo novo dump. Não sobrescrever o conjunto anterior. Não aceitar sucesso de `rclone` para substituir essa conferência de inventário. Não copiar apenas buckets públicos ou apenas fotos: incluir STL/3MF/ZIP, assets de usuários e arquivos do ERP.

## 5. Configuração fora do banco, criptografia e segunda cópia

Guardar em cofre seguro um inventário manual de Site URL, allowlist de callback, provedores Google, confirmação de e-mail, SMTP/Resend, templates de e-mail, limites Auth, extensões, publicações Realtime, cron/jobs, Edge Functions e suas configurações, restrições de rede e variáveis Hostinger. O Git guarda código; não guarda os valores secretos. Um dump SQL **não** exporta automaticamente configurações Auth, chaves do projeto, credenciais de provedores ou bytes do Storage.

Se usar Vault/pgsodium/colunas criptografadas, guardar a chave raiz do projeto em cofre separado conforme o procedimento oficial **antes de pausar/excluir o projeto**. O dump contém os valores cifrados, não a chave raiz. Sem ela, não considerar esses dados recuperáveis. Não exportar `decrypted_secrets` para logs/Git nem substituir chave raiz em produção. Não foi confirmado uso de Vault neste projeto; verificar isso no ensaio.

Criar checksums e pacote cifrado; a senha do GPG é solicitada pelo próprio programa e deve ficar em um gerenciador, separada dos arquivos:

```bash
( cd "$backup_dir"
  find . -type f ! -name SHA256SUMS -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > SHA256SUMS
  sha256sum -c SHA256SUMS
)
archive="${backup_dir}.tar.gpg"
test ! -e "$archive"
tar -C "$(dirname "$backup_dir")" -cf - "$(basename "$backup_dir")" \
  | gpg --symmetric --cipher-algo AES256 --output "$archive"
sha256sum "$archive" > "${archive}.sha256"
gpg --decrypt "$archive" | tar -tf - > /dev/null
```

Copiar o `.tar.gpg` e `.sha256` para **outro dispositivo/servidor independente**, usando SFTP/SCP, por exemplo `scp "$archive" "${archive}.sha256" backupuser@SEU-OUTRO-HOST:/diretorio-privado/`. Validar checksum no destino e testar descriptografia/extração em diretório novo. Nunca enviar a senha junto. Não apagar o conjunto original automaticamente; definir retenção e remoção manual apenas após validar ambas as cópias. Credenciais S3 temporárias devem ser revogadas no painel. Backups completos futuros devem usar diretórios datados novos, com retenção suficiente para recuperar de exclusões antigas.

## 6. Ensaio de recuperação isolado — obrigatório

Fazer em instância **descartável**, sem acesso à internet nem SMTP/jobs externos, com imagem PostgreSQL/Supabase compatível com a versão registrada e extensões do projeto. Não apontar a Hostinger ou domínio real a ela. Dump SQL pode conter funções/jobs executáveis: restaurar somente arquivo próprio confiável, dentro desse isolamento. Não executar o arquivo de roles original num cluster compartilhado.

Exemplo Docker: definir `AM3D_PG_IMAGE` para um tag/digest verificado da imagem oficial `supabase/postgres` compatível com a versão do servidor. Não há tag fixo universal: comparar a versão/arquitetura/extensões antes. O container não publica porta e não tem rede. A senha aleatória é somente da instância local descartável, não do Supabase real:

```bash
read -rp 'Imagem supabase/postgres verificada (tag/digest compatível): ' AM3D_PG_IMAGE
docker pull "$AM3D_PG_IMAGE"
restore_password=$(openssl rand -hex 32)
printf 'POSTGRES_PASSWORD=%s\n' "$restore_password" > "$backup_dir/rehearsal.env"
chmod 600 "$backup_dir/rehearsal.env"
docker run -d --name am3d-restore-pr23 --network none \
  --env-file "$backup_dir/rehearsal.env" "$AM3D_PG_IMAGE"
unset restore_password
# Aguardar manualmente pg_isready retornar sucesso; não avançar durante startup.
docker exec am3d-restore-pr23 pg_isready -U postgres
docker exec am3d-restore-pr23 createdb -U postgres --template=template0 am3d_restore
```

Preparar roles ausentes NOLOGIN para que ACL/policies possam ser restauradas no ensaio, sem recriar senhas de produção. Este SELECT é somente leitura na origem; o arquivo gerado será executado exclusivamente no container. O arquivo `roles-no-passwords.sql` permanece como evidência completa de atributos/memberships para revisão na recuperação definitiva:

```bash
psql -X -W -v ON_ERROR_STOP=1 -Atc \
  "SELECT format('DO \$r\$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=%L) THEN CREATE ROLE %I NOLOGIN; END IF; END \$r\$;',rolname,rolname) FROM pg_roles WHERE rolname !~ '^pg_' ORDER BY rolname;" \
  > "$backup_dir/rehearsal-roles.sql"
docker exec -i am3d-restore-pr23 psql -X -U postgres -d am3d_restore -v ON_ERROR_STOP=1 \
  < "$backup_dir/rehearsal-roles.sql"
docker exec -i am3d-restore-pr23 pg_restore -U postgres -d am3d_restore \
  --no-owner --exit-on-error --single-transaction < "$backup_dir/database.dump" \
  2> "$backup_dir/rehearsal-restore.log"
docker exec -i am3d-restore-pr23 psql -X -U postgres -d am3d_restore -v ON_ERROR_STOP=1 <<'SQL'
SELECT 'users' AS object,count(*) FROM auth.users
UNION ALL SELECT 'storage objects',count(*) FROM storage.objects
UNION ALL SELECT 'products',count(*) FROM public.products
UNION ALL SELECT 'digital models',count(*) FROM public.digital_models;
SELECT count(*) AS missing_function FROM (VALUES('public.is_admin()'),('public.studio_configuration_guard()')) x(signature)
 WHERE to_regprocedure(signature) IS NULL;
SQL
```

Qualquer erro de extensão, ownership, função, policy ou restauração é **bloqueio**, não aviso a ignorar. O ensaio `--no-owner` testa dados/estrutura/ACL num cluster descartável; não prova os atributos/memberships originais das roles nem substitui uma homologação Supabase Auth/Storage completa. Conferir roles/memberships com `roles-no-passwords.sql` quando preparar um clone completo. Comparar também funções, triggers, policies e dados críticos da aplicação restaurada, não apenas quatro contagens.

Aplicar os arquivos de preflight, migration e postflight **nesse banco isolado** com os comandos abaixo, substituindo `REPO` pelo checkout revisado. Testar CRUD/isolamento e rollback; executar de novo migration após rollback deve ser recusado, conforme contrato:

```bash
REPO=/caminho/AM3DSITENOVOO
docker exec -i am3d-restore-pr23 psql -X -U postgres -d am3d_restore -v ON_ERROR_STOP=1 \
  < "$REPO/supabase/diagnostics/security_advisor_preflight_readonly.sql"
docker exec -i am3d-restore-pr23 psql -X -U postgres -d am3d_restore -v ON_ERROR_STOP=1 \
  < "$REPO/supabase/migrations/202612040005_security_advisor_hardening.sql"
docker exec -i am3d-restore-pr23 psql -X -U postgres -d am3d_restore -v ON_ERROR_STOP=1 \
  < "$REPO/supabase/diagnostics/security_advisor_after_readonly.sql"
docker exec -i am3d-restore-pr23 psql -X -U postgres -d am3d_restore -v ON_ERROR_STOP=1 \
  < "$REPO/supabase/rollback/202612040005_security_advisor_hardening.sql"
```

Para o ensaio das APIs com Auth/Storage reais, preparar um projeto/stack **separado**, sem SMTP de produção e sem jobs externos. Dados reais de usuários são confidenciais. Não importar dumps integralmente sobre schemas gerenciados de um novo projeto hospedado: usar o fluxo oficial do Supabase, com roles/schema/dados separados, customizações de auth/storage e chaves/configurações próprias. Isso depende da versão/serviços e exige revisão dos erros; o archive completo é a fonte de dados/metadados, não um comando universal de restauração sobre produção.

Recuperação dos bytes em destino de ensaio: configurar outro remote `am3drestore:` exclusivamente para Storage descartável; criar buckets com as mesmas configurações capturadas, depois copiar e verificar por bucket:

```bash
# NUNCA usar supabase: como destino de um ensaio.
# Configurar am3drestore: com endpoint/chaves do ambiente separado, sem imprimi-las.
rclone --config /dev/null copy "$backup_dir/storage/NOME-DO-BUCKET" "am3drestore:NOME-DO-BUCKET" --transfers 2
rclone --config /dev/null check "$backup_dir/storage/NOME-DO-BUCKET" "am3drestore:NOME-DO-BUCKET" --download
```

Repetir para todos os buckets. Recriar via API/S3 gera novos IDs/versões/ownership de objetos: comparar com o inventário e reconstituir referências/owners se aplicável. **Não inserir/atualizar `storage.objects` manualmente para simular upload**: uma linha não recria bytes e sua versão física pode não coincidir. Em desastre total, restauração coordenada de metadata e bytes deve ser homologada no projeto separado antes de cutover; URLs absolutas com o antigo project-ref precisam ser revisadas. Uma restauração só do PostgreSQL não recupera arquivos excluídos.

## 7. JWT, confirmação e semântica dos logs

`auth.jwt()` lê claims do contexto; quem valida assinatura/expiração/issuer é o gateway Auth/PostgREST. A função SQL não é um validador criptográfico. Nunca aceitar JWT apenas decodificado, JWT de outro projeto ou `user_metadata.role/email_verified` como autorização. A chave anon é pública e não permite assinar um JWT de administrador. Quem possui service_role, chave de assinatura ou credencial SQL privilegiada está fora dessa fronteira de confiança.

A versão revisada de `is_admin()` usa `auth.uid()` vinculado à linha atual em `auth.users`, e-mail administrativo e `email_confirmed_at IS NOT NULL`. Isso nega usuário ausente/excluído, confirmação revogada, e-mail alterado mesmo com JWT antigo e metadados fabricados. Retorna só booleano, usa schema explícito e search_path vazio. Necessita `SECURITY DEFINER` para consultar Auth protegido; não conceder SELECT em auth.users aos visitantes para evitar o warning. Os dois avisos anon/auth de EXECUTE são agora **intencionais e necessários às RLS**, além do da RPC administrativa. O admin do servidor continua validando `getUser()` e confirmação. JWT ainda válido após logout não equivale a revogação instantânea: depende do vencimento/controles Auth; não se promete invalidá-lo apenas com o logout do frontend.

Logs novos usam `attempt_type=auth_callback` quando houve troca PKCE e identidade validada, e `attempt_type=session_check` quando um administrador já autenticado chamou a API. O painel mostra os rótulos distintos. **Callback não prova novo login por senha/Google:** pode vir de confirmação, recuperação ou reautenticação. Login efetivo e falhas do provedor devem ser consultados nos audit logs do Supabase Auth; não fabricar um evento `login` com base em sessão existente. Histórico anterior é mantido sem reclassificar fatos desconhecidos.

## 8. Ordem de aplicação e homologação

1. Revisar o **HEAD atualizado do PR #23**, CI e checks; não usar cópia anterior do SQL. Registrar SHA atual de `main` e da branch, versão ativa na Hostinger e checksums do backup. Concluir backup/ensaio antes de mudanças reais.
2. Homologar em ambiente isolado código atual + migration nova e código novo + banco anterior. A migration mantém assinatura/OID e grants de predicados e RPCs usados pelo código atual; imagens por URL, uploads administrativos com service_role, templates e downloads permanecem compatíveis. O código novo só usa `attempt_type`, coluna já presente no diagnóstico, sem exigir nova tabela.
3. **Ordem recomendada: publicar primeiro o código revisado**, após autorização explícita de merge; então verificar a implantação e callbacks/logs, ainda com o banco anterior. Isso fecha a API de falsificação antes da redução de permissões no banco. Aplicar primeiro só o SQL não fecharia a API antiga que grava com service_role. Não fazer merge agora: o plano só será executado após aprovação separada e backup validado.
4. Após o código estar saudável, executar novamente o preflight de leitura e conferir ausência de alterações inesperadas. Aplicar integralmente a migration, uma vez, com `ON_ERROR_STOP`. Não embrulhar com `--single-transaction`, pois o arquivo já controla BEGIN/COMMIT. Usar SQL Editor ou, com as variáveis PG ainda apontando explicitamente para o projeto correto:

```bash
# SOMENTE após autorização e conferência manual de host/projeto; escreve em produção.
psql -X -W -v ON_ERROR_STOP=1 -f "$REPO/supabase/diagnostics/security_advisor_preflight_readonly.sql"
psql -X -W -v ON_ERROR_STOP=1 -f "$REPO/supabase/migrations/202612040005_security_advisor_hardening.sql"
psql -X -W -v ON_ERROR_STOP=1 -f "$REPO/supabase/diagnostics/security_advisor_after_readonly.sql"
```

5. Conferir snapshot aplicado, não revertido e `unchanged_since_apply=true`. `before_state` e `after_state` são fixados apenas na primeira aplicação; reaplicação sem drift é idempotente; com mudanças posteriores é recusada **antes de alterar objetos/snapshot**. Não editar snapshot para forçar rollback. Também não reaplicar após rollback.
6. Homologar: usuário anônimo abre fotos e baixa STL/3MF sem conta; `/suportecelular` mantém 307+UTMs; catálogo/home e Designer sem regressões; admin lista/edita/publica e faz upload/substituição/exclusão autorizados; visitante e usuários A/B não listam/escrevem images nem acessam projetos/assets alheios; favoritos, projetos, exportação STL/3MF e estatísticas privadas funcionam. Testar cadastro+confirmação, Google, recuperação e logout; distinguir callback/sessão no painel. Para tentativas destrutivas usar só fixtures isoladas, nunca apagar arquivo real para provar bloqueio.
7. Executar Security Advisor novamente. Resultado esperado dos 25 originais: **14 correções; 3 permissões DEFINER justificadas (is_admin anon/auth e RPC admin); 1 limitação de senha vazada; 7 tabelas privadas sem policy**. Não criar policies permissivas para silenciar sugestões. Eventual sugestão do snapshot privado é intencional. Manter Node22 e variáveis existentes.

## 9. Recuperação por cenário

- **Migration falhou antes do COMMIT:** nada dela deve persistir; no SQL Editor executar `ROLLBACK;` se a sessão permanecer abortada. Manter código novo (compatível com banco anterior), investigar sem forçar pré-condições. Não restaurar o banco completo.
- **Código novo falhou, SQL ainda não aplicado:** reimplantar o SHA anterior aprovado na Hostinger. Não mexer no banco; depois corrigir a branch. A API antiga reabre a limitação de logs, então preferir correção pontual ou restringir esse endpoint até resolver.
- **Problema estritamente causado pela migration após COMMIT:** preferir correção pontual revisada. Se rollback necessário e não houver drift, executar manualmente o arquivo abaixo; mantém dados posteriores, mas reabre permissões inseguras anteriores. Código novo continua compatível, portanto não o reverter automaticamente junto com SQL:

```bash
# Emergência aprovada; escreve em produção e restaura ACL/policies antigas inseguras.
psql -X -W -v ON_ERROR_STOP=1 -f "$REPO/supabase/rollback/202612040005_security_advisor_hardening.sql"
psql -X -W -v ON_ERROR_STOP=1 -f "$REPO/supabase/diagnostics/security_advisor_preflight_readonly.sql"
```

- **Drift posterior:** rollback recusa sobrescrever mudanças; não atualizar `after_state` nem remover o guard. Preparar reversão específica comparando snapshot, estado atual e alterações posteriores.
- **Perda de dados/arquivos ou desastre do projeto:** snapshot de permissões não ajuda. Suspender gravações, preservar evidência atual, descriptografar uma cópia do backup em diretório novo e verificar todos os SHA-256. Restaurar primeiro em destino isolado conforme seção 6 e fluxo oficial Supabase; reconfigurar Auth/SMTP/Google/segredos, chaves de criptografia se usadas, buckets/bytes/owners e URLs. Só trocar o ambiente real após homologação e autorização específica. Nunca executar `pg_restore --clean` ou `db reset` contra produção como tentativa de conserto. O RPO é o horário do backup, sem PITR; gravações posteriores não se recuperam automaticamente e exigem reconciliação.

## Fontes oficiais

- [Supabase backups: Storage não incluído](https://supabase.com/docs/guides/platform/backups).
- [Backup/restore, customizações Auth/Storage e configurações externas](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).
- [S3: credenciais e bypass de RLS](https://supabase.com/docs/guides/storage/s3/authentication) e [compatibilidade](https://supabase.com/docs/guides/storage/s3/compatibility).
- [pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html) e [rclone check --download](https://rclone.org/commands/rclone_check/).
