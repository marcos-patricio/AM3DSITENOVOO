# Fotografias e textos dos modelos

Alteração limitada à ficha individual e à prévia dos textos no painel Studio.

- Galeria com `object-contain`, fundo neutro, miniaturas e setas. Tela cheia acessível com foco contido, Escape, setas do teclado, contador, controles de zoom, duplo clique, arraste com zoom e pinch/swipe por Pointer Events.
- A ampliação carrega diretamente a URL da fotografia original, sem redimensionamento pelo Next Image. A fotografia selecionada permanece ao fechar. O diálogo bloqueia o scroll de fundo e devolve o foco com `preventScroll`.
- Descrição, instruções/perfil sugerido, créditos, licença e histórico usam `react-markdown`, já instalado. HTML é ignorado; elementos permitidos são explícitos, URLs executáveis são bloqueadas pelo transformador padrão do renderizador e imagens/embeds não são aceitos. Links usam `noopener noreferrer`. Títulos Markdown não criam outro H1.
- Prévia recolhível para descrição, instruções, créditos e licença com o mesmo renderizador da página pública. Texto simples conserva quebras internas; parágrafos, listas e seções recebem espaçamento próprio.
- O salvamento dos quatro campos formatáveis mantém espaços e quebras das extremidades, respeitando os limites existentes. Não há alteração de schema, RLS, Storage ou variáveis de ambiente.

Modelos existentes passam a usar a nova apresentação automaticamente. Quebras já removidas dos dados por uma operação anterior não podem ser reconstruídas com segurança.

## Validação

`node tests/model-presentation.test.mjs` (também executado pelo teste Studio existente) cobre renderização, links e XSS, navegação/seleção, zoom, pinch, swipe, Escape, foco e preservação dos textos no handler real com banco isolado. TypeScript, lint e build de produção validam a integração. Não utiliza navegador nem altera o Supabase real.
