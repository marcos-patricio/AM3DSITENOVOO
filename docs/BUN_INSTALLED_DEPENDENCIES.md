# Conferência das dependências realmente instaladas

O runtime Node/Undici interno foi confirmado pelo proprietário nos logs privados da Hostinger. Ele permanece sem alteração, com atualização do componente interno pendente do provedor. A confirmação desse runtime não identifica os pacotes npm instalados pelo Bun.

O lockfile auditado fixa `undici 8.14.1` e `flatted 3.6.1`. Para obter evidência da instalação real, `npm run build` / `bun run build` executam primeiro `node scripts/check-installed-dependencies.mjs`, antes do Next. O script lê `package.json` dos pacotes em node_modules, incluindo cópias aninhadas e o store local `.bun`, sem executar os pacotes, acessar rede/banco ou alterar arquivos.

Exemplo esperado no **log privado de compilação**, ainda a confirmar na Hostinger após implantação desta alteração:

```text
[AM3DBR installed dependencies] {"expected":{"undici":["8.14.1"],"flatted":["3.6.1"]},"installed":{"undici":["8.14.1"],"flatted":["3.6.1"]},"notInstalled":[],"matchesLockfile":true,"mismatches":[]}
```

- `matchesLockfile: true`: todas as cópias encontradas desses pacotes correspondem às versões do lockfile auditado. Não é um novo scan de advisories; npm/GitHub continuam com seus checks próprios.
- `notInstalled` informa explicitamente pacotes ausentes, por exemplo em instalação sem devDependencies. Ausência não é confirmação de uma versão instalada. A verificação não instala dependências de desenvolvimento desnecessárias.
- Versão divergente, metadados inválidos ou impossibilidade de conferir a instalação encerram o comando com código 1 e impedem o Next build. Um cache antigo não é aceito silenciosamente. A correção é uma instalação limpa a partir do lockfile atualizado; o script não apaga caches nem faz reinstalação automática.
- Apenas nomes/versões dos dois pacotes e o resultado são registrados. Não registra ambiente, chaves, cookies ou caminhos internos. Não há endpoint público nem mudança no diagnóstico do runtime.

Os resultados locais e o dry-run Bun anterior são evidência de compatibilidade, **não confirmação da instalação do servidor**. Essa confirmação depende da linha acima no log real ou de executar o mesmo comando, somente leitura, na pasta da aplicação instalada. Não é necessário alterar Node 22.x, variáveis, Supabase ou migrations.

Validação direcionada: versões corretas, cópia antiga aninhada, store Bun antigo, metadados incompletos, ausência de pacotes e códigos de saída reais do comando.
