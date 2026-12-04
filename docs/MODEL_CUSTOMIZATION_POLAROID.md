# Catálogo e personalização por modelo

Evolução posterior: a análise da referência e a revisão universal do Polaroid estão documentadas em [ANALISE_COMPARATIVA_DESIGNER.md](ANALISE_COMPARATIVA_DESIGNER.md). O contrato text-only descrito abaixo continua válido para suas revisões e projetos salvos.

Branch `feat/catalog-model-customization`. Não fazer merge antes da confirmação de Marcos. A home e o comportamento com/sem loja do PR #15 permanecem intactos.

## Publicação do código e SQL

1. No mesmo Supabase existente, executar **somente** `supabase/migrations/202612040003_model_customization_credits.sql`, após o procedimento habitual de backup. As migrations anteriores são pré-requisitos, não devem ser reaplicadas.
2. Executar `supabase/diagnostics/model_customization_credits_readonly.sql`. Conferir os dois campos novos, o CHECK `studio_credits_not_available`, créditos `false` e RLS habilitada. A contagem de revisões text-only pode ser zero antes do cadastro.
3. Confirmar o SQL e os pré-requisitos antes de autorizar o merge. Não há nova variável obrigatória nem serviço externo pago. Resend, Auth, Google, Storage privado e ERP não são reconfigurados.

A migration é transacional, idempotente e não altera os dados existentes. `original_download_allowed` começa `true`; reaplicações preservam a escolha. `credits_enabled` começa `false` e um CHECK impede ativar uma cobrança incompleta. O controle é independente de `store_settings.store_enabled`. O painel mostra a ativação de créditos indisponível e o backend recusa tentativas. Não foram criados saldos, débitos ou pagamentos. Entitlements e recursos comerciais digitais existentes continuam separados.

## O que mudou

O catálogo prioriza dois cards por linha no mobile e quatro a seis no desktop. Pesquisa, categorias e ordenação ficam compactas; o painel de filtros é acessível por diálogo. O botão Filtros tem contraste explícito no tema escuro. `/modelos-3d/personalizar` encaminha ao catálogo filtrado; os geradores existentes continuam nas próprias rotas e na seção Geradores disponíveis.

A ficha mantém fotos reais, miniaturas, autor, licença, orientações, arquivos, favoritos e contagens reais. Há navegação por toque e setas na galeria. O template associado abre diretamente o editor. Não são criados modelos fictícios nem imagens de preenchimento para simular conteúdo publicado.

O Porta Polaroid usa o mesmo ProjectEditor, EditableRegion, Worker, Manifold e exportador existentes. A interface especializada apresenta painel à esquerda e área 3D ampla; no mobile o painel de texto é expansível. Salvar usa a autenticação global; exportar é gratuito e não exige cadastro. A exportação oferece 3MF recomendado, STL ou ZIP. Não há campos de posição, relevo, fonte, escala ou cor para o visitante desse template.

## Análise dos originais privados

Originais lidos da pasta informada `D:\IMPRESSÃO 3D\polaroid natal`, sem sobrescrita e sem inclusão no Git. Os arquivos encontrados não têm o sufixo `(1)`.

- Feliz Natal SHA-256: `3efee513800e3367c3be66a6b74511b83dc50c43c45e96eba9e160b175ce7b54`.
- Árvore SHA-256: `7aa24340aa31809823dc65d0e750234d7476f8160204d48c91a5de534378d0b0`.
- Ambos: uma placa Bambu A1, dois build items, quatro componentes físicos e vinte modificadores. Frente e tampa de 100,90 × 120 mm; posições e transformações preservadas.
- Frente: objeto pai 4, componentes 1/2/3 em `3D/Objects/object_1.model`. Tampa: pai 6 e componente 7 em `3D/Objects/object_2.model`. Modificadores 9–16, 17–24 e 25–28 confirmados. A identidade usada pelo código inclui caminho, cadeia de instância e ID, sem assumir unicidade global.
- Texto: `Feliz_Natal_vermelho`, extrusor 2, `#D92332`. Bounding box mundial: X 46,55–96,55; Y 71,53264609–78,86735431; Z aproximadamente 3,80–4,20 mm.
- Plano medido: origem `[71.55, 75.2000002, 3.79999996]`, normal `[0,0,1]`, tangente `[1,0,0]`. Limite útil: 50 × 7,33470822 mm; relevo aproximadamente 0,40 mm. O polígono administrativo inclui margem adicional de 0,40 mm, descontada na validação.
- As novas pegadas são conferidas contra as faces superiores reais da frente. Não foi necessária cavidade correspondente às letras nem operação booleana sobre a moldura. A colisão com as estrelas/componentes protegidos é verificada no motor.
- Na Árvore, o ID 2 é `Estrelas_vermelhas` e o ID 3 é `Arvore_verde`. Não há texto equivalente. O assistente recusa criar automaticamente uma região de texto nesse arquivo.

## Cadastrar o Porta Polaroid no painel

1. Administração → Studio → Modelos: criar **Porta Polaroid Feliz Natal** como rascunho, gratuito. Informar descrição, autor/licença e instruções reais; enviar as fotos reais. Manter a personalização desligada até preparar o template.
2. Anexar o original Feliz Natal como arquivo 3MF privado. Não colocar o arquivo em `public/`, GitHub ou um bucket público.
3. Abrir Administração → Studio → Templates. Selecionar esse modelo e seu arquivo; clicar Importar nova revisão.
4. Clicar **Preparar Porta Polaroid — somente texto**. O assistente mede a versão importada e protege todos os demais componentes. Não editar manualmente os limites medidos para esta primeira publicação.
5. Escolher formatos (3MF recomendado; STL/ZIP opcionais), testar prévia/exportação e publicar a revisão. O teste também gera Família Silva, além do padrão.
6. Recarregar o cadastro do modelo. Conferir Personalização ativa e decidir **Download original permitido**. Publicar o modelo após conferir fotos, licença, arquivos e o template.
7. Abrir a ficha e usar **Personalizar este modelo**. Não é necessário publicar outro gerador ou copiar as malhas para outra arquitetura.

As revisões continuam imutáveis. Preparar outra revisão não substitui a origem dos projetos já salvos. Desativar a personalização oculta o acesso público ao editor, sem apagar modelo, template ou projetos. O dono de um projeto salvo mantém o acesso autorizado à revisão original, conforme o mecanismo existente.

## Geometria, exportação e desempenho

O contrato text-only é validado tanto no Worker quanto na API de projetos: somente o texto pode variar em relação aos defaults da revisão. O novo texto usa contornos vetoriais com furos, normalização NFC e extrusão Manifold real. O ajuste é uniforme; não há achatamento horizontal. Caracteres ausentes da fonte, texto vazio e letras finas demais são recusados. O limite não depende apenas da quantidade de caracteres.

Esta primeira legenda usa uma única linha: quebras de linha, tabulações e caracteres de controle são recusados, evitando imprimir o símbolo de glifo ausente no lugar deles.

O texto padrão **Feliz Natal** reutiliza a origem exata, incluindo os bytes do ZIP. Para outras frases, o exportador troca a malha no mesmo recurso, ID, transformação e extrusor. As demais malhas e os metadados protegidos permanecem idênticos. Pausa `M400 U1` em Z = 2,20 mm, configurações de filamento, modificadores dos furos/pinos e fechamento dos ímãs são preservados.

Após alteração, caches de fatiamento e miniaturas antigas são invalidados. Não é reutilizado G-code incompatível. O arquivo continua um projeto editável; abra no Bambu Studio e fatie novamente. Miniaturas podem ser reconstruídas pelo fatiador. STL contém geometria em mm e não substitui as configurações Bambu do 3MF.

Há debounce, apenas uma geração em execução e uma pendente mais recente. Gerações pendentes antigas são canceladas e respostas antigas descartadas. Uma operação WASM síncrona já em execução pode terminar antes de dar lugar à próxima; sair do editor encerra o Worker. Exportações têm timeout/limites e o visualizador libera recursos Three.js.

A fonte de novas frases é a DejaVu Sans Bold já distribuída no projeto; sua licença oficial está em `public/fonts/DejaVu-LICENSE.txt` ([origem](https://github.com/dejavu-fonts/dejavu-fonts/blob/master/LICENSE)). A fonte original não é recuperável apenas a partir de uma malha: não há promessa de igualdade tipográfica para frases novas. Feliz Natal preserva integralmente a escrita original.

## Arquivos locais e verificação

Os seis projetos ficam em `.local-tests/polaroid-homologacao/`, pasta ignorada pelo Git:

- `Porta_Polaroid_Feliz_Natal_AM3DBR.3mf`
- `Porta_Polaroid_Familia_Silva_AM3DBR.3mf`
- `Porta_Polaroid_Ana_e_Pedro_AM3DBR.3mf`
- `Porta_Polaroid_Boas_Festas_AM3DBR.3mf`
- `Porta_Polaroid_Feliz_2027_AM3DBR.3mf`
- `Porta_Polaroid_Acao_e_Uniao_AM3DBR.3mf`

A mesma pasta inclui `template-version.json` (manifesto/região medidos, sem duplicar arrays de malha) e `validacao-digital.json`. Os IDs de modelo/arquivo/versionamento no Supabase são atribuídos pelo painel, não inventados nesse preparo local.

`analise-arvore.json` registra a análise independente da versão Árvore: suas quatro malhas físicas passaram no Manifold, e a frente/tampa são geometricamente idênticas às do Feliz Natal. Nenhuma personalização foi aplicada à Árvore.

Para repetir a verificação privada: definir `AM3D_POLAROID_DIR` com a pasta dos originais e executar `node tests/model-customization.test.mjs`. Sem essa variável, o CI executa os testes públicos e identifica expressamente o teste privado como ignorado; os originais não são enviados ao runner.

Os testes privados conferem manifold, volume, limites, IDs, extrusores, transformações, todos os 23 componentes protegidos, configurações individuais, entries imutáveis, CRC do ZIP, importação XML/referências e restauração byte a byte. Texto vazio e frase longa impraticável são recusados. A imutabilidade integral da frente e da tampa cobre as oito posições dos pinos, furos, canal e cavidades, além das medições nominais.

Verificações locais concluídas: TypeScript, lint, build de produção, segurança/negócio/categorias/Studio/Auth, 17 testes SQL, projetos/Studio v2, fila do Worker, teste geométrico privado, 6 testes CAD, SEO/segurança e integração HTTP. O teste privado também validou o STL de Família Silva. Os serviços HTTP/SQL são isolados; o CI repete a suíte pública em Node 22, sem receber os originais. Os testes não substituem a homologação real abaixo.

## Limites e homologação manual

Não houve abertura real no Bambu Studio, novo fatiamento por seu motor ou impressão física nesta etapa. Também não houve automação visual do navegador. A interface foi desenvolvida no código, sem copiar componentes proprietários da referência. As referências visuais/HTML não estavam anexadas aos arquivos de origem encontrados; o layout segue os requisitos descritos.

O download oficial do original pode ser desabilitado, mas uma origem entregue ao navegador para personalização pode ser copiada pelo destinatário. Não há promessa de proteção absoluta. URLs assinadas já emitidas permanecem válidas até expirar. Isso também impede tratar exportação local como cobrança protegida; créditos seguem bloqueados.

- [ ] Confirmar SQL/diagnóstico antes do merge.
- [ ] Conferir catálogo mobile com dois cards, filtros com contraste, ordenação, favoritos e estados vazios.
- [ ] Publicar o template por rascunho; verificar habilitar/desabilitar personalização e download original.
- [ ] Abrir os seis arquivos locais no Bambu Studio, conferir cores, placa, modificadores, pausa, oito encaixes e refatiar.
- [ ] Comparar a prévia/exportação com Família Silva, Boas Festas e acentos; testar vazio, caracteres não suportados e frase longa.
- [ ] No celular, conferir rotação, zoom/pan, painel expansível, salvar e janela de exportação sem rolagem horizontal.
- [ ] Entrar por Google/e-mail, salvar e reabrir o projeto na biblioteca; testar troca de conta e negação de outro titular.
- [ ] Conferir home e navegação nos modos com/sem loja, carrinho/checkout bloqueados quando fechada e ERP preservado.
- [ ] Testar uma impressão física antes de produção em quantidade.
