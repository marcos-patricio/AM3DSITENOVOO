# AM3D Designer — análise comparativa e plano de evolução

Data: 04/12/2026. Branch: `feat/am3d-designer`. Referência do código: `e2f8c31` (PR #16). Este documento antecede as alterações funcionais desta branch.

## Método, evidência e limites

**Observado** significa interface ou comportamento efetivamente acessado nesta sessão. **Inferido** é uma hipótese explicitada, sem acesso ao funcionamento interno. **Proposto** é uma decisão para nossa implementação, não uma funcionalidade atribuída à referência.

A Mafagrafos foi acessada em Chrome com perfil temporário separado, após login manual de Marcos. Não foram solicitadas senhas, lidos cookies/tokens, acessadas APIs privadas, baixados bundles para análise, efetuadas compras ou exportações pagas. Foram usados apenas links e controles da própria interface. Edições de texto/forma ficaram em rascunho não salvo e foram descartadas. Não foram copiados modelos, imagens, fontes ou templates da referência.

Foram observadas janelas de 1440 × 1000 e 390 × 844 pixels. A segunda é uma verificação de layout responsivo em Chromium; não equivale a testar gestos em aparelhos Android/iOS reais. Capturas de análise permanecem na pasta local ignorada `.local-tests`, fora do Git. Não publicar informações da conta ou capturas com dados pessoais.

O editor investigado em profundidade foi o Gerador de Bandeja, disponível para personalização na conta. As observações não autorizam afirmar que todos os outros geradores têm o mesmo comportamento. Favoritos e histórico estavam vazios. A biblioteca pessoal apresentou bloqueio comercial; o conteúdo por trás desse bloqueio não foi acessado. O download não foi acionado: não seria adequado arriscar consumir créditos para descobrir se um botão abre diálogo ou gera imediatamente um arquivo.

## Mafagrafos: funcionalidades observadas

| Ambiente | Evidência observada | Limite da verificação |
|---|---|---|
| [Página inicial](https://www.mafagrafos.com/pt) | Navegação lateral persistente; busca em destaque; coleções ilustradas com fotos grandes | Não foram inspecionados conteúdos restritos de coleções |
| [Catálogo](https://www.mafagrafos.com/pt/models) | Grade de quatro cards no desktop observado; foto, título, coração, downloads e custo por créditos; indicação de exclusividade em alguns modelos | Contagens são as apresentadas pela plataforma; não foi auditado seu cálculo |
| Pesquisa/filtros | Busca textual; filtros por categoria, ordenação e tags pesquisáveis; limpar/aplicar | Há muitas tags técnicas semelhantes; não foi testada toda combinação |
| Mobile do catálogo | Sidebar ainda ocupa parte da largura; os cards ficam em uma coluna no recorte observado; painel de filtros parcialmente cortado lateralmente | A ausência de overflow no documento não impede controles internos recortados |
| [Ficha de modelo](https://www.mafagrafos.com/models/tray-generator) | Fotos, ação principal de personalizar, descrição técnica, instruções, exemplos e nomes de arquivos; acesso a packs relacionados; aviso de cobrança somente no download | Os arquivos citados na descrição não foram baixados nem abertos |
| Favoritos | Página própria, estado vazio orientando uso do coração | Não foi alterado o estado dos favoritos da conta |
| Meus Downloads | Página própria para repetir downloads anteriores; estado vazio | Não foi gerado um arquivo para popular o histórico |
| Minha Biblioteca | Propõe reutilizar designs entre modelos/dispositivos; acesso condicionado a assinatura/saldo elegível | Persistência e recuperação atrás do bloqueio não foram verificadas |
| Perfil | Rótulos de conta, créditos, idioma/moeda, planos/pacotes e ações de conta | Dados pessoais não foram transcritos, modificados ou incluídos no relatório |
| [Ferramentas](https://www.mafagrafos.com/tools) | Entradas separadas para conversor de imagens em SVG, QR Code e arquivos de teste; a última informa gratuidade | Nenhum arquivo de teste foi baixado e nenhuma conversão foi enviada |
| [Personalizador](https://www.mafagrafos.com/customize/tray-generator) | Foto/resumo à esquerda; parâmetros; visualizador 3D amplo escuro; ação Download no topo; botão de geração de prévia | Não foi investigado o motor proprietário nem efetuada exportação |

### Editor de design 2D

O comando de criar design abre um ambiente sobre o personalizador. Há ferramentas à esquerda, tela central, camadas/objetos e modelos de design à direita. O design inicial é reutilizável e a ação de aplicar retorna ao modelo 3D. Cancelar descarta a edição desse ambiente. A aplicação de uma arte nova ao modelo não foi concluída nesta análise; a prévia inicial tridimensional foi observada.

| Recurso | O que foi verificado |
|---|---|
| Texto/fontes | Inserção local de texto; seletor de fonte, tamanho em mm, espaçamento, engrossamento, rotação e indicação de edição por duplo clique. Não foi auditado o catálogo/licenciamento das fontes |
| Transformações | Controles de dimensões, proporção, rotação, espelhamento, duplicação e exclusão foram observados na seleção. Não há teste exaustivo de precisão de cada controle |
| Alinhamento | Controle de alinhamento aparece para texto; não foi demonstrada uma grade de guias inteligentes equivalente a CAD |
| Imagem | Entrada declara SVG/PNG/JPG; seletor também aceita WebP. Não foi enviado arquivo nem verificada a qualidade da vetorização |
| QR Code | Diálogo com modalidades de link, Wi-Fi, WhatsApp, PIX e redes sociais; orientação sobre tamanho mínimo para leitura. Não foi confirmada geração nem feita leitura física de um QR impresso |
| Ícones | Diálogo apresenta bloqueio comercial na conta; nenhuma tentativa de contorno |
| Formas | Opções de quadrado, círculo, estrela, coração, moldura ondulada e estaca; uma estrela foi inserida em rascunho local |
| Preenchimento/medição/grade/fundo | Ferramentas identificadas na barra. Não foram verificadas todas as combinações e modos |
| Camadas | Lista expansível de objetos do design; interface instrui arrastar para reordenar ou mudar de camada |
| Cores | Paleta e ordem de exportação separadas da ordem visual dos objetos; a interface esclarece que reordenar cores não move a arte |
| Desfazer/refazer | Comandos disponíveis na barra; não foi medido o tamanho do histórico nem sua persistência |
| Linhas finas | Alternância e alerta visual com referência a detalhes de 0,38 mm; não foi validado o algoritmo interno |
| Validação do gerador | Uma composição desconectada mostrou aviso exigindo contorno externo conectado; a regra depende do tipo de modelo, não deve ser generalizada para nosso porta-foto |
| Templates | Lista de designs iniciais e aba pessoal com bloqueio; salvar template disponível como ação, não executado |
| Emojis | Não foi confirmado um seletor específico nem suporte geométrico a todos os emojis. Não confundir a existência de ícones com suporte a qualquer emoji |

No recorte mobile, partes da barra superior, os avisos e o conteúdo do canvas ficaram recortados, embora o rodapé com aplicar/cancelar estivesse disponível. É uma oportunidade para painel inferior próprio e controles com foco no elemento selecionado, em vez de reproduzir toda a mesa desktop em miniatura.

### Visualizador tridimensional e geração

**Observado:** modelo com relevo e cores; fundo escuro; materiais iluminados; controles de câmera e presets isométrico/frente/topo/lateral; opções de iluminação Estúdio/Suave/Brilhante/Dramática e fundo. A ajuda indica girar por arraste, zoom por rolagem e pan por botão central/direito ou setas. A ajuda expandida chegou a interceptar o acesso ao botão de configurações: evitar sobreposição semelhante em nossa interface.

O gerador oferece seleção de variantes de construção, dimensões de parede e faixa colorida. Há um comando explícito de gerar prévia. Foi solicitada uma prévia gratuita com alteração local de parâmetro; a disponibilidade do controle voltou após vários segundos. Isso não é benchmark do motor: rede, carregamento e ciclo da interface não foram isolados. Não atribuir essa operação a processamento cliente/servidor sem evidência.

**Não verificado:** formatos apresentados em eventual diálogo final, fidelidade do 3MF exportado, preservação de configurações do Bambu, validade/manifold da malha exportada, fluxo pago efetivo e mecanismos internos de créditos. Nomes de `.3mf` na ficha são evidência de oferta, não de integridade desses arquivos.

### Tecnologias publicamente identificáveis

O HTML carregou scripts de Stripe e PostHog, sinais públicos de integração desses fornecedores. Isso não demonstra como pagamentos, créditos, editor ou geometria foram implementados. Não foi identificado sinal suficiente para afirmar que a Mafagrafos usa Three.js, Fabric, Konva, Manifold, WebAssembly ou determinado framework. Nenhum bundle ou modelo proprietário foi analisado.

## AM3DBR: estado real do repositório

| Já existe no código | Onde | Evolução necessária |
|---|---|---|
| Catálogo compacto, filtros, cards, favoritos e dados reais | `StudioCatalogClient`, `DigitalModelCard` | Manter; não reconstruir o catálogo nem home |
| Ficha com galeria, licença, autor e personalização por template | `StudioModelDetailClient`, rotas de modelos | Usar como entrada do Designer |
| Editor por revisão, salvar projeto e histórico de edição | `ProjectEditor`, API de projetos, `model_configurations` | Estender para cena com múltiplos elementos e recuperação local |
| Personalizador real de texto do Polaroid | `polaroid.ts`, `TextModelWorkspace` | Preservar contrato text-only para projetos antigos; adicionar revisão universal separada |
| Importação Bambu com IDs robustos, transformações e modificadores | `project/importer.ts` | Interpretar descritor de pacote preparado, vinculado à geometria real |
| SVG seguro, fontes vetoriais e extrusão real | `project/vector.ts`, `cad/fontVector.ts`, `customize.ts` | Compor vários elementos em milímetros, com ordem/paleta e validação de impressão |
| Worker/WASM e fila que descarta gerações antigas | `project.worker.ts`, `client.ts` | Reutilizar para a cena inteira, mantendo limites e cancelamento |
| Three.js e visualização da placa real | `Model3DViewer` | Manter câmera independente das transformações de impressão |
| Exportação localizada do pacote Bambu | `project/exporter.ts` | Reutilizar, validar remoção/substituição de decoração e múltiplas cores |
| Templates privados versionados, autorização e URLs assinadas | `templates.ts`, APIs Studio, Storage/RLS | Manter; publicação somente pelo administrador |
| Créditos bloqueados e separados da loja física | migration `202612040003`, APIs e painel | Não ativar, criar saldo ou pagamentos nesta etapa |

O motor atual permite uma edição por região; uma edição contém texto ou SVG. Portanto, uma lista visual de elementos sem novo contrato geométrico seria insuficiente. O estado precisa representar uma cena validável e gerar efetivamente as mesmas malhas da prévia e da exportação.

## Arquitetura proposta para nossa implementação

### Contrato de design e compatibilidade

Adicionar uma capacidade opcional e versionada de Designer à mesma `EditableRegion`, sem alterar o significado das regiões text-only existentes. Cada região define plano, polígono permitido, fontes, paleta real de filamentos, relevo fixo, limite de elementos e componentes decorativos substituíveis. Toda geometria funcional continua protegida por identidade e comparação dos arrays/transformações.

A cena contém elementos independentes em mm: texto, formas vetoriais e SVG saneado; posição, tamanho proporcional, rotação, cor e ordem. Elementos originais podem ser mantidos por referência para restauração fiel ou removidos. Não reconstruir as estrelas/texto originais a partir de uma foto. Emojis disponíveis devem ser um conjunto vetorial explícito com licença adequada, sem promessa de reproduzir qualquer emoji do sistema operacional.

Gerar contornos usando a mesma infraestrutura de fontes/SVG; aplicar a transformação de cada elemento; resolver a ordem das cores em 2D; extrudar com Manifold no Worker. Reusar as verificações existentes de apoio real, limite da região, espessura mínima e colisão com componentes protegidos. Não executar booleanas sobre toda a moldura para adicionar decoração. A base e as regiões funcionais permanecem intactas.

### Editor e experiência própria

Desktop: cabeçalho compacto; ferramentas e propriedades contextualizadas; canvas 2D com área autorizada e medidas; alternância para o visualizador 3D amplo/placa; lista de camadas acessível. Mobile: canvas/3D amplo e painel inferior expansível; botões grandes de adicionar/editar/camadas; sem sidebar fixa tomando a tela; gestos separados entre desenho e câmera.

Prioridade de edição: selecionar, mover, redimensionar proporcionalmente, girar, centralizar/alinha​r, duplicar, excluir, ordenar, desfazer/refazer e restaurar. Snap e guias só quando ajudarem; mostrar posição/dimensão física. Fora da área e detalhes finos devem impedir exportações inviáveis e indicar qual elemento requer correção. Prévia 3D deve vir da geometria do Worker; desenhos de tela não equivalem a validação geométrica.

Rascunhos locais por versão, com limite de tamanho e recuperação explícita; separar esse estado do projeto salvo na conta. Não reutilizar rascunho de uma revisão incompatível. Salvar na biblioteca exige usuário autenticado; visualizar/exportar gratuitamente não exige login, conforme política atual. Limpar/restringir rascunhos ao trocar de conta para não misturar trabalho entre usuários de um mesmo dispositivo.

### Pacote preparado e administração simples

Preparar um novo 3MF privado contendo o projeto original e um descritor declarativo AM3DBR; não publicar arquivos privados no Git. O descritor deve referenciar os IDs robustos, registrar uma impressão digital da geometria, regiões, design inicial e formatos autorizados. O importador deve recusar descritor incompatível ou adulterado; nenhum código/script é executado.

Ao importar a origem no assistente existente, reconhecer o descritor e preencher automaticamente os parâmetros protegidos. A publicação continua sujeita à prévia/exportação validadas e autorização administrativa. A interface avançada permanece opcional. Um STL sem contrato geométrico validado não se torna personalizável apenas por marcar uma caixa.

### 3MF e preservação Bambu

Preservar o ZIP original, modelos protegidos, relações, placas, transformações, extrusores, modificadores e configurações. Substituir/remover somente componentes da decoração autorizada. Novas cores ficam limitadas aos canais existentes enquanto não houver implementação segura de reconfiguração de filamentos. Invalidar G-code, dados de fatiamento e miniaturas incompatíveis. Exportar nova cópia, nunca sobrescrever o original.

Comparar hashes ou arrays dos componentes protegidos, XML de configurações regionais e pausa antes/depois. Testar ordem e ausência de sobreposição volumétrica das cores. 3MF é recomendado; STL/ZIP de componentes não preservam cores, perfis ou pausas. Abertura no Bambu e impressão física precisam de homologação separada; integridade ZIP/XML não prova fatiamento.

### Escolha de tecnologias

| Tecnologia | Avaliação para AM3DBR |
|---|---|
| Three.js existente | Manter o visualizador; já atende câmera, placa, geometria e cores. Migrar só para trocar sintaxe seria trabalho sem ganho funcional imediato |
| React Three Fiber | É um renderer React para Three.js, não um novo kernel CAD; candidato se uma necessidade futura justificar migração. [Documentação](https://r3f.docs.pmnd.rs/getting-started/introduction) |
| Fabric.js | Oferece objetos, controles e serialização; importação/exportação SVG não é equivalência perfeita. Exigiria converter seu estado para nosso contrato geométrico seguro. [Documentação](https://www.fabricjs.com/docs/core-concepts/) |
| Konva/React Konva | Transformer oferece alças de escala/rotação e arraste; o estado de aplicação deve ser próprio, não simplesmente serializar a árvore do canvas. [Transformer](https://konvajs.org/docs/react/Transformer.html), [estado](https://konvajs.org/docs/data_and_serialization/Best_Practices.html) |
| SVG/React nativo | Candidato para a primeira superfície restrita e pequena: reaproveita contornos reais e unidades mm, com Pointer Events. Deve ter seleção/alças próprias e nunca inserir SVG não saneado no DOM |
| Manifold/WASM existente | Reusar CrossSection, clipping e extrusão, liberando objetos WASM explicitamente. Não confundir validade manifold com imprimibilidade de traços finos. [API](https://manifoldcad.org/docs/jsapi/classes/manifold.CrossSection.html) |
| Raster → vetores | Importação PNG/JPG precisa de processamento real e limites de pixels/cores; não basta colocar um bitmap sobre a peça. Priorizar logos contrastados, silhueta/limiar e revisão dos contornos. Fotografias complexas não devem ser prometidas como decoração imprimível automática |
| QR | Gerar vetor real; preservar área de silêncio e tamanho mínimo por módulo. Se a região do porta-foto for pequena demais, recusar com explicação, sem oferecer QR ilegível |

Não há motivo para substituir simultaneamente motor 3D, catálogo, autenticação e banco. A decisão de 2D deve minimizar dependências e permitir que a mesma cena seja validada sem navegador nos testes geométricos.

## Supabase, segurança e limites

Reaproveitar `digital_templates`, `digital_template_versions`, `model_configurations` e assets privados. Os dados de cena cabem no contrato versionado de parâmetros/manifesto; avaliar as constraints/RPCs antes de concluir se uma migration é necessária. Não há motivo demonstrado para duplicar tabelas de biblioteca, saldo ou permissões. Créditos continuam `false` e bloqueados por CHECK e API.

Validar parâmetros no servidor e novamente no Worker. A API obtém os limites da revisão autorizada, nunca de um contrato enviado pelo visitante. Limitar número de elementos, tamanho JSON/SVG, comandos, pontos, pixels, malhas e tempo de operação. Rejeitar referências externas, scripts, DTD/entidades, arquivos ZIP excessivos e SVG ativo. Não avaliar JavaScript ou comandos CAD fornecidos por usuário.

Revisar acesso de assets/projetos por titular, RLS, URLs assinadas e publicação administrativa. Rascunhos e dados locais não são fronteira de autorização. Exportação cliente gratuita é compatível com o modo atual, mas não é cobrança protegida; ativação de créditos depende de entrega controlada no servidor e auditoria futura. Geometria entregue ao navegador pode ser copiada: não prometer proteção absoluta.

## Etapas e critérios de aceite

1. Registrar a presente análise antes de mudanças funcionais; preservar home/Auth/loja/ERP.
2. Contrato de cena e geração real no motor atual; testes de cores, ordem, limites, apoio, vazios e elementos inválidos.
3. Revisão universal do Polaroid e pacote preparado privado, com medição da superfície real e proteção dos componentes funcionais. Não migrar automaticamente projetos text-only publicados.
4. Editor responsivo, camadas, histórico, rascunhos e importação segura; prévia real e exportação da mesma cena.
5. Simplificar reconhecimento/cadastro pelo assistente existente; manter revisão imutável e opção avançada.
6. Testar arquivos privados localmente, configurações Bambu, pares de componentes protegidos e restauração; TypeScript, lint, build, segurança/HTTP/SQL e geometria pertinentes.
7. Revisão de segurança documentada, branch e PR sem merge. Informar o que ficou implementado, testado e pendente; não chamar todos os itens propostos de concluídos.

### Homologação posterior

- Abrir cópias personalizadas no Bambu Studio, conferir cores/modificadores/placa/pausa e refatiar.
- Imprimir teste físico: conexão da decoração, traços mínimos e nenhuma mudança nos encaixes/canal/ímãs.
- Usar celular Android/iOS real para texto com acentos, seleção, gestos, rascunho, salvar/reabrir e download.
- Verificar troca de conta, revisão antiga salva, assets privados e tentativa de acessar projeto de outro titular.
- Confirmar que não aparecem créditos e que home/loja/Studio/autenticação/ERP mantêm comportamento anterior.

## Limitações conhecidas da análise

Não houve acesso a funcionalidades bloqueadas, compra, consumo de créditos, download pago, análise do código proprietário ou teste físico da Mafagrafos. Não foi verificado suporte universal a emojis, algoritmo de vetorização raster, implementação interna de camadas, precisão do detector fino nem persistência paga. Essas lacunas não devem ser preenchidas com suposições no produto ou no relatório.

## Implementação desta branch — primeira entrega funcional

### Recursos entregues

- **AM3D Designer** integrado ao mesmo `ProjectEditor`, por capacidade opcional de `EditableRegion`. As revisões text-only continuam usando o editor e contrato anteriores.
- Cena versionada com até 16 elementos: múltiplos textos, SVG de uma cor, silhuetas PNG/JPG e seis primitivas vetoriais próprias (estrela, coração, árvore, círculo, retângulo e sorriso). Não são imagens ou ícones copiados da referência.
- Seleção, arraste por Pointer Events, escala proporcional por alça/campos, rotação, centralização nos dois eixos, guias no centro, duplicação, exclusão, visibilidade, ordem, grade e zoom 2D. Desfazer/refazer reutilizam o histórico de até 49 estados do editor.
- O desenho 2D usa as faces das malhas reais geradas, não texto HTML sobre uma imagem. A aba 3D usa o visualizador existente, com posições originais de impressão, placa e componentes. Enquanto o Worker gera uma alteração, a última geometria válida fica visível e há indicador de processamento; erros bloqueiam exportação.
- Paleta limitada aos três filamentos reais do Polaroid. A ordem das camadas resolve sobreposições do design; não reconfigura a sequência física do AMS. Manifold corta as cores sobrepostas em 2D antes de extrudar, evitando volumes de cores concorrentes.
- Cor, posição e tamanho de cada elemento são editáveis dentro do contrato; base, relevo e impressão permanecem protegidos. O extrusor informado na prévia acompanha a cor realmente exportada.
- Painel inferior expansível no mobile, ferramentas/contexto acessíveis por toque e controles por campos para alternativa às alças. Zoom e câmera são controles de visualização, não transformações da peça impressa.
- Rascunho local limitado e vinculado à conta/revisão/hash da origem, com oferta explícita de recuperação. Trocar de conta limpa o estado de edição anterior e remove seu rascunho aberto. Isso não transforma armazenamento local em proteção contra quem controla o próprio navegador.
- Exportação gratuita sem login; salvar na biblioteca mantém autenticação e propriedade existentes. Cena/SVG são dados privados do projeto, sujeitos aos limites e à validação do servidor. Sem saldo, créditos visíveis, cobrança ou serviço externo novo.
- Um pacote 3MF preparado contém `Metadata/am3d_designer.json`, com contrato declarativo e fingerprint da geometria real. Nenhuma outra entrada do original é alterada ao preparar o pacote. O Worker verifica limites, identificação da geometria, camada decorativa, proteção e paleta antes de reconhecer o pacote.
- O cadastro do modelo oferece **Analisar pacote preparado → conferir prévia → Ativar personalização** na própria página. Uma nova revisão é publicada no template existente, preservando a revisão usada pelos projetos antigos. O assistente avançado também reconhece o descritor e continua disponível.

Foi escolhido SVG/React nativo para o plano 2D restrito, junto do motor CAD/Worker já existente. Não foram adicionadas dependências de aplicação, serviços pagos, Fabric, Konva ou uma segunda arquitetura. Playwright foi usado apenas como ferramenta local temporária de inspeção da referência, fora do projeto e do Git. O Chrome isolado foi encerrado e seu perfil temporário removido ao concluir a análise.

### Região medida e proteção do Porta Polaroid

Origem Feliz Natal privada: SHA-256 `3efee513800e3367c3be66a6b74511b83dc50c43c45e96eba9e160b175ce7b54`. A fábrica universal exige o componente de texto separado, as estrelas e a frente de 100,90 × 120 mm da origem validada; não habilita automaticamente a Árvore ou um STL arbitrário.

- Plano mundial: origem `[71.55, 75.2000002, 3.79999996]`, normal Z+, tangente X+.
- Polígono de 84 × 12 mm com margem de 0,40 mm; caixa útil máxima **83,20 × 11,20 mm**. O apoio é validado contra as faces reais da moldura para cada nova arte, além desse limite dimensional.
- Relevo fixo da origem: aproximadamente **0,40 mm**, entre Z 3,80 e 4,20 mm. Detalhe mínimo autorizado: 0,40 mm.
- Os dois componentes decorativos são substituíveis. Os outros **22 componentes** ficam protegidos: frente, tampa e vinte modificadores. Os oito pinos e furos, o canal da foto e as cavidades dos ímãs fazem parte dessas malhas preservadas.
- As duas decorações originais ficam por referência no design inicial. Restaurar recupera o pacote preparado byte a byte. Excluir apenas uma delas conserva a outra malha original, sem reconstrução. Quando uma cena nova contém parte da arte antiga, seu contorno real é reaproveitado na composição.
- Após remover/adicionar componentes, ordinais da lista de componentes no importador podem mudar. A comparação de proteção usa recurso com caminho + ID + instância de build, e depois compara arrays e transformações reais. Não usa apenas nome, medida nominal ou um ID numérico global.
- `Metadata/project_settings.config`, `Metadata/custom_gcode_per_layer.xml`, a malha da tampa e as configurações individuais protegidas permanecem idênticos. A pausa `M400 U1` em Z = 2,20 mm foi conferida no XML preservado. Não foi executado o motor de fatiamento Bambu nesta etapa.
- Caches de fatiamento, miniaturas e descritor de origem são invalidados quando o design muda. O descritor não pode continuar declarando um fingerprint da malha anterior. A cópia editada continua um projeto Bambu que exige novo fatiamento.

### Cadastrar e publicar

1. Administração → Studio → Modelos: criar ou abrir o modelo, salvar rascunho, enviar fotos reais e o pacote privado `Porta_Polaroid_UNIVERSAL_PACOTE_AM3DBR.3mf`.
2. Na seção **Personalização com pacote preparado**, clicar **Analisar pacote preparado**. Se houver mais de um 3MF, selecionar o pacote correto. Não preencher IDs, regiões, profundidades ou extrusores.
3. Conferir a prévia e clicar **Ativar personalização deste modelo**. O teste gera também uma decoração de teste real e verifica exportação antes de permitir ativação.
4. A personalização fica marcada no formulário. Conferir capa/licença/informações e usar **Salvar e publicar**. Para desativar temporariamente, desligar a personalização e salvar; os projetos e suas revisões não são apagados.
5. Abrir a página do modelo e selecionar **Personalizar este modelo**. A nova revisão abre o Designer; projetos antigos continuam ligados ao contrato de sua própria revisão.

Não houve publicação de modelo ou alteração do Supabase de produção por esta execução. O arquivo privado deve ser enviado pelo administrador, não colocado em `public/` ou no Git.

### Arquivos locais para homologação

Pasta ignorada: `.local-tests/am3d-designer/`.

- `Porta_Polaroid_UNIVERSAL_PACOTE_AM3DBR.3mf`: pacote para cadastrar o template, conservando todas as entradas originais e acrescentando o descritor.
- `Porta_Polaroid_Familia_Silva_DESIGNER.3mf`.
- `Porta_Polaroid_Ana_e_Pedro_DESIGNER.3mf`.
- `Porta_Polaroid_Boas_Festas_DESIGNER.3mf`.
- `Porta_Polaroid_Acao_e_Uniao_DESIGNER.3mf`.
- `validacao-digital.json`: medições e resultados privados, sem envio ao Git.

As quatro cópias demonstram texto vermelho e dois elementos vetoriais verdes em volta, com geometria real. São arquivos de homologação, não substituições dos originais de produção. Os seis exemplos text-only anteriores continuam em `.local-tests/polaroid-homologacao/`.

Para reproduzir os testes privados no PowerShell, apontar `$env:AM3D_POLAROID_DIR` à pasta dos originais e executar `node tests/designer.test.mjs`. O teste produz cópias somente na pasta ignorada e confirma que o original não foi sobrescrito. Sem a variável, o CI executa os testes públicos e marca explicitamente a etapa privada como ignorada.

### Supabase

**Não é necessária migration adicional nesta etapa.** Foram verificadas as tabelas/RPCs existentes: `regions` e `params` são JSONB com limites de 128 KB, revisões imutáveis e propriedade protegida; o contrato novo cabe nessas estruturas. A API limita o corpo e valida a região do banco, campos fixos, cena, fontes, cores, referências originais e SVG, inclusive SVG oculto, antes da RPC. O limite agregado de SVG é 64 KB.

As políticas, o Storage privado, a autorização administrativa, o gate da loja e o CHECK que impede créditos continuam sem alterações. A migration `202612040003_model_customization_credits.sql` já aplicada não deve ser reaplicada por causa desta branch. Seu diagnóstico somente leitura existente continua válido para conferir que os créditos permanecem desativados.

### Validação e limites da entrega

Os testes privados passaram com pacote preparado, restauração exata, quatro exportações de cena real, CRC do ZIP, XML/reimportação, malhas Manifold válidas, cores/extrusores, ausência de sobreposição volumétrica e comparação de todas as geometrias/configurações protegidas. Foram recusados texto vazio, frase impraticável, arte fora da região, detalhes abaixo do mínimo, originais forjados, campos protegidos e descritor com fingerprint inválido. A suíte text-only anterior também passou com os dois originais privados.

TypeScript, lint, build de produção, testes de segurança/negócio/categorias/Studio/Auth, 17 verificações SQL, CAD, SEO e integração HTTP isolada foram executados. O HTTP verifica ainda salvamento de cena válida e recusa de alteração de relevo, referência funcional forjada e SVG ativo oculto antes da persistência. Não houve enfraquecimento dos testes: os adaptadores da suíte foram atualizados para carregar as novas dependências.

Limitações explícitas:

- PNG/JPG viram **silhueta de uma cor**, com limiar ajustável e limites de 4 MB/4 milhões de pixels; não há vetorização automática multicolorida de fotografias. SVG deve ter uma cor e conter caminhos preenchidos. Cores diferentes podem ser importadas como elementos separados.
- O conjunto de símbolos é vetorial e restrito aos desenhos fornecidos; não é um teclado universal de emojis. Novas frases usam fontes disponíveis licenciadas, não uma fonte proprietária recuperada da malha.
- Não foi adicionado um QR minúsculo ao Polaroid. Mantendo o mínimo físico de 0,40 mm por módulo, o menor QR padrão, de 21 módulos mais quatro de margem em cada lado, exigiria 11,60 mm: mais que os 11,20 mm disponíveis. Este é um cálculo do nosso contrato, baseado nas [versões](https://www.qrcode.com/en/about/version.html) e [margens](https://www.qrcode.com/en/howto/code.html) documentadas pela DENSO WAVE. QR para outros modelos requer região apropriada e homologação própria.
- O histórico de desfazer/refazer é da sessão; a recuperação local guarda o design atual, não um histórico completo de auditoria entre dispositivos.
- A análise visual foi feita somente na Mafagrafos. Não houve automação visual da AM3DBR, homologação em aparelhos físicos, abertura real no Bambu Studio, fatiamento Bambu nem nova impressão física. Os arquivos exigem essa conferência antes de produção.
- Não há publicação automática ou merge. O PR será entregue para revisão; homologa-se primeiro o fluxo no cadastro, no desktop/mobile e no Bambu Studio.
