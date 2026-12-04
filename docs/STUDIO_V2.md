# AM3DBR Studio v2 — ativação e operação

## Antes de publicar

Esta branch depende de **`supabase/migrations/202612040001_am3d_studio_v2.sql`**. As migrations `202612030001` e `202612030002`, já executadas, continuam sendo a base. Não execute novamente os dois SQL históricos da raiz (`supabase_migration_unified_am3d.sql` e `supabase_migration_am3d_studio.sql`): eles não são o procedimento de atualização.

1. Mantenha seu backup habitual do Supabase.
2. Execute integralmente o novo arquivo no SQL Editor do mesmo projeto usado pela Hostinger. Ele possui transação, limites de espera, criação idempotente e `NOTIFY pgrst,'reload schema'`.
3. Execute `supabase/diagnostics/studio_v2_readonly.sql`. É somente leitura, sem conteúdo de clientes ou credenciais. Confira campos, tipos, RLS, funções e buckets. `filters` deve existir em `store_settings` como JSONB, e as funções v2 devem estar presentes.
4. Confirme a execução e faça a homologação antes de autorizar o merge. Não há migration aplicada automaticamente pelo build nem alteração automática da main nesta entrega.

O SQL acrescenta campos e tabelas; não apaga produtos, vendas, clientes, pedidos, usuários ou arquivos. Ao reaplicar, preserva configurações já preenchidas. Políticas e triggers específicos são substituídos para aplicar as novas restrições. Exclusões futuras feitas pelo titular removem apenas seus dados pessoais; a fila de limpeza de Storage é persistente.

### Variáveis da Hostinger

**Nenhuma variável adicional é obrigatória.** Reutilize as seis existentes:

| Variável | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Mesmo projeto Supabase existente |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública existente |
| `SUPABASE_SERVICE_ROLE_KEY` | Somente servidor; URLs assinadas e operações autorizadas |
| `DOWNLOAD_HASH_SECRET` | Segredo existente, pelo menos 32 caracteres; não colocar `NEXT_PUBLIC_` |
| `SITE_URL` | `https://am3dimpressoes.com.br` |
| `DOWNLOAD_IP_HEADER` | `x-real-ip`, sobrescrito pelo proxy da hospedagem |

`ADMIN_EMAIL` e `NEXT_PUBLIC_ADMIN_EMAIL` continuam opcionais para o administrador atual. Não altere o e-mail padrão isoladamente: código, JWT autorizado e função SQL precisam concordar. Ausência de um IP válido no cabeçalho confiável bloqueia URLs de download/prévia com HTTP 503, sem aceitar cabeçalhos alternativos fornecidos pelo visitante.

Node.js 22 e npm são mantidos. Não é necessário serviço CAD, worker de servidor, cron ou hospedagem adicional. Geometria roda em Web Worker/WASM no dispositivo. O novo bucket privado `studio-user-assets` é criado pelo SQL com limite de 2 MiB; originais continuam nos buckets existentes, sem cópia para o GitHub.

### Supabase Auth: conferência obrigatória

No dashboard do projeto, confira Authentication / URL Configuration: Site URL igual ao domínio de produção e redirect permitido para `https://am3dimpressoes.com.br/auth/callback`. Preserve a configuração Google existente; o login também pode ser feito por e-mail/senha.

Habilite o provedor Email, cadastro e confirmação de e-mail para oferecer a criação de contas descrita nesta entrega. Configure entrega de e-mail apropriada à produção (SMTP próprio, limites e remetente verificado): a aplicação não consegue garantir confirmação/recuperação se o Supabase não entregar os e-mails. A senha nova é validada com mínimo de 12 caracteres na interface; configure a mesma exigência no Auth para impedir cadastro direto com senha mais fraca. Recomenda-se habilitar as proteções nativas contra abuso/captcha conforme seu volume. Nenhuma dessas opções é alterada por esta migration.

## Como publicar um modelo gratuito

### Logo e links dos e-mails de autenticação

Use `https://am3dimpressoes.com.br/images/am3d-email-logo.png` no atributo `src` da imagem dos templates. O PNG tem 512 × 512 pixels, recorte circular e transparência externa, derivado da logo original. É servido como arquivo público, sem otimização WebP ou autenticação; não substitui a logo da interface.

Nos botões de confirmação e recuperação, preserve `href="{{ .ConfirmationURL }}"` para manter o fluxo gerado pelo Supabase. O código envia confirmação e Google para `/auth/callback?next=...`; recuperação usa `/auth/callback?next=%2Fconta%3Fmode%3Dpassword`. O callback troca o código pela sessão e aceita somente destinos internos. Cadastro e definição de nova senha exigem **12 caracteres** na interface; mantenha o mesmo mínimo no Supabase.

Em `/admin/studio`, cadastre título, descrição, categoria/coleção, licença, créditos e instruções. Salve o rascunho, envie imagens e STL/3MF/ZIP com o gerenciador existente, selecione capa e ordem. Publique e copie o link individual. `/modelos` e seus links antigos continuam redirecionando para `/modelos-3d`.

Não existe cadastro obrigatório para visualizar, personalizar ou baixar um modelo público gratuito. Arquivos comerciais históricos não são convertidos em gratuitos. O modo comercial global começa desligado; o administrador pode habilitá-lo explicitamente nas configurações do Studio no futuro.

No envio de STL/3MF, o navegador tenta extrair os metadados automaticamente. Expanda “Revisar informações importadas” no arquivo e aplique somente os valores conhecidos ao formulário, depois salve o modelo. Campos ausentes não são inventados. Uma miniatura PNG reconhecida pode ser adicionada à galeria por escolha explícita, convertida para WebP pelo fluxo normal. Projetos acima dos limites de análise ainda podem ser enviados como originais. A etiqueta de versão é editável junto ao nome do arquivo.

## Preparar um template editável

1. Abra **Templates editáveis** no menu administrativo. Selecione um modelo e um STL/3MF já cadastrado.
2. Importe a origem. O assistente lê componentes, transformações, placas, negativos, paleta e configurações presentes. Uma impressora desconhecida não recebe uma mesa inventada.
3. Na visualização, clique numa face plana da base. A região nasce de coordenadas medidas, não de uma imagem da peça.
4. Se a arte original estiver em componentes separados, marque exclusivamente esses componentes como substituíveis. Os demais permanecem protegidos. Arte fundida à base não é removida automaticamente; prepare uma base limpa no CAD/fatiador antes de oferecer essa substituição.
5. Ajuste largura, altura, margem, detalhe mínimo e relevo real. Para STL sem perfil, preencha limites conscientemente: não se inventa bico/camada. O polígono é um limite convexo inicial; o motor também confere a superfície real, inclusive furos e volumes negativos.
6. Base editável/gravação é uma permissão avançada explícita. Defina profundidade segura; o motor bloqueia invasão de componentes protegidos, gravação sem material suficiente e malhas inválidas. Cor de componente altera a peça inteira autorizada, sem mudar sua geometria.
7. Execute **Testar geometria e exportação**. Confira a prévia. Salve como rascunho ou publique uma revisão validada. Homologue também a exportação no seu fatiador antes de divulgar.

Cada revisão aponta para origem/hash e limites imutáveis. Substituir ou remover o cadastro de arquivo não apaga os bytes usados por revisões. Modelos com revisões devem ser despublicados; sua exclusão é bloqueada para preservar projetos salvos. Despublicar o template impede novos acessos públicos, mas o dono de um projeto existente pode reabrir sua revisão. Não há tela administrativa que abra arquivos ou parâmetros privados de terceiros.

Ao importar uma nova origem dentro de um template aberto, o assistente mantém sua identidade e pede uma nova configuração de regiões. “Criar outro template” inicia um cadastro distinto. Apenas um template por modelo fica ativo publicamente; publicar outro desativa o anterior na mesma transação, preservando todas as revisões e projetos existentes.

## Personalizar e guardar projetos

No modelo, **Personalizar** abre o editor com texto, quatro fontes TTF reais, SVG, posição, escala, rotação, relevo e paleta permitida pelo template. As operações produzem geometria; não são decalques visuais. Desfazer/refazer e restaurar preservam a origem. Os geradores paramétricos existentes continuam disponíveis.

É possível exportar sem conta. Ao escolher Salvar, um visitante anônimo é enviado ao login mantendo o rascunho no armazenamento da sessão, quando o navegador permitir. Na conta, projetos guardam parâmetros e referências a assets privados, sem duplicar o 3MF original. Há limite de 100 projetos e quota padrão de 20 MiB por titular, aplicada no banco com bloqueio transacional. SVG deve ter até 256 KiB; avatar/asset no bucket, até 2 MiB.

`/conta` oferece cadastro, confirmação, login, recuperação, Google, nome, foto, logout e exclusão da própria conta mediante login recente e frase de confirmação. A conta administrativa não pode ser excluída por esse fluxo. Criar conta ou preencher metadados não concede acesso administrativo.

Biblioteca distingue modelos salvos, favoritos, histórico, projetos e arquivos privados. Projetos podem ser reabertos, renomeados, duplicados e excluídos. Arquivo vinculado a projeto não pode ser removido. Exclusões malsucedidas de bytes entram em fila persistente, que pode ser processada em **Indicadores Studio**, sem expor conteúdo.

## Formatos, limites e compatibilidade

| Ação | Resultado |
|---|---|
| Original | Exatamente os bytes cadastrados; sem editar o Storage |
| STL | Geometria em milímetros, negativos aplicados, sem perfis/cores de projeto; escolha da placa em projetos com várias placas |
| STLs separados / ZIP | Componentes e orientação de uso; importar como conjunto quando apropriado |
| 3MF personalizado | Atualiza componentes autorizados dentro do pacote original; preserva recursos e configurações compatíveis |

O importador limita arquivo a 50 MiB, 2.048 entradas ZIP, 32 MiB por entrada, 96 MiB de expansão real, 250 mil vértices e 500 mil triângulos. Rejeita caminhos inseguros, ZIP64/multipartes/criptografados, DTD/entidades XML, referências externas e SVG ativo. Limites e timeout evitam bloquear indefinidamente o celular. Projetos que excedem o editor continuam disponíveis para download original.

São suportados malhas, unidades 3MF, instâncias/componentes e matrizes, placas Bambu, negativos, nomes, cores principais, configurações e pausas reconhecidas. Pintura por triângulo tem aviso explícito: a prévia usa a cor principal. Extensões opacas permanecem no arquivo original; isso não equivale a implementá-las no editor. Instâncias que compartilham recursos precisam ser separadas antes de habilitar edição. SVG exige caminhos preenchidos; textos, efeitos e traços devem ser convertidos em curvas. Não há vetorização fictícia de PNG/JPG.

Após editar, miniaturas, bounds auxiliares, dados de fatiamento e G-code prévio são invalidados/removidos quando reconhecidos. Configurações compatíveis, pausas, negativos e componentes protegidos permanecem. Nenhum G-code importado é executado. **Abra o 3MF no Bambu Studio e fatie novamente. A compatibilidade completa com a interface/importação do Bambu Studio não foi homologada nesta execução, pois não foi utilizado controle de computador.**

## Referências privadas analisadas

Os dois projetos fornecidos foram lidos apenas no disco, sem enviar seus bytes ao GitHub:

- Suporte: Bambu A1, bico 0,4 mm, camada 0,2 mm, PLA, três paredes, infill 15%, suportes habilitados e símbolo NFC como volume negativo separado.
- Tampa: A1, bico 0,4 mm, **duas paredes no arquivo real**, três canais branco/preto/dourado; base com alojamento NFC protegida e duas artes separadas. Mantida pausa `M400 U1` em Z=2 mm e regiões de altura de camada.

Testes privados comparam bytes do original, vértices, índices e transformações da base protegida após trocar a arte. Comparam também as entradas de pausa, configurações de projeto, faixas de camada e sequência de filamento, além de reimportar o 3MF e validar STL. Isso não substitui aprovação no fatiador nem um teste físico de impressão. O suporte sem superfície/arte separada adequada não recebe uma falsa promessa de remoção automática de logo fundida.

## Homologação manual antes do merge

- Executar SQL e diagnóstico; abrir Configurações, alterar cor mobile e confirmar persistência sem `PGRST204`.
- Conferir desktop/mobile sem mudanças no checkout/ERP; validar catálogo físico, variações, carrinho e pedido.
- Cadastrar modelo com imagem, STL/3MF e ZIP; testar rascunho protegido, publicação, links antigos, download anônimo e arquivos individuais.
- Criar duas contas distintas: confirmação, recuperação e Google; conferir que biblioteca/arquivos da conta A não aparecem na B. Confirmar que visitante não acessa APIs administrativas.
- Preparar template, testar SVG/texto, limites, desfazer/refazer, exportar, salvar, reabrir e duplicar. Atualizar template e confirmar que projeto antigo mantém a revisão.
- Importar original e 3MF personalizado no Bambu Studio. Conferir escala, base, alojamento, partes, filamentos, negativos, pausa, alturas e suportes; fatiar novamente.
- No celular/Instagram, testar original e alternativa de abrir navegador externo. Conferir WebGL/gestos/áreas seguras e os links de download gerado.
- Conferir estatísticas reais. Prévias, solicitações de download e exportações informadas pelo navegador são contadas separadamente; nenhuma é apresentada como transferência concluída.

## Validação automatizada

Com Node 22: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:cad`, `npm run test:projects`, `npm run test:seo-security`, `npm audit --audit-level=moderate`, `npm run build` e `npm run test:http`.

`test:http` usa serviço local isolado e credenciais fictícias somente de teste, sem escrita no Supabase real. Para reproduzir adicionalmente os testes privados, defina `AM3D_REFERENCE_DIR` para a pasta local fornecida; CI executa os testes sintéticos sem distribuir esses arquivos. O PR mantém as verificações de CI, CodeQL e auditoria de mudanças críticas já exigidas na main.
