# Bíblia — contexto DOT no leitor original

## Comparação e integração (26/12/2026)

A biblioteca já tinha navegação canônica dos capítulos liberados, seleção de versículos, busca, favoritos, Pão Diário, panorama e configurações tipográficas. O painel existente de contexto bíblico reunia panorama histórico por livro, atlas, medidas e tempo; o ciclo anterior acrescentou 12 meses, sete festas de Levítico 23, agricultura e vínculos localizados entre reis e profetas. Portanto, não foi criada outra biblioteca, cronologia, calculadora ou tela de estudo.

| Antes | Nesta integração |
|---|---|
| Contexto bíblico depois do texto inteiro | Movido, uma única vez, para antes da leitura da Bíblia, recolhido por padrão |
| Longo panorama e conversor aberto no painel | Subseções recolhíveis no leitor livre; os capítulos continuam imediatamente abaixo |
| Esboço disponível na introdução de início de livro | Reutilização do esboço editorial e tema/contexto na seção “Contexto e organização do livro”, inclusive na biblioteca; livros de capítulo único usam esboço por versículos |
| Seletor de livros em lista única | Os mesmos livros liberados, em ordem canônica e agrupados por Antigo/Novo Testamento; o seletor de capítulos e Anterior/Próximo preservam o escopo e a ordem existentes |
| Referências culturais como texto estático | Referências de capítulos liberados são controles de leitura; as não liberadas permanecem texto bibliográfico, sem atalhos para abrir leitura |

## Comportamento e acessibilidade

- `BibleReader` continua usando o leitor, tradução, estudos, Pão Diário e salvamento originais. Novo painel compacto usa `details`/`summary` nativos, tokens de cores existentes, tipografia herdada, targets de 44 px, foco visível e quebra de texto estreito. Não muda a grade das ações.
- Navegação cultural passa exclusivamente pelo conjunto de capítulos autorizado por `ReleasedLibrary`. A camada que recebe a solicitação valida novamente o escopo. Referências ao capítulo aberto recolhem o painel e focam o versículo inicial indicado; referência a outro capítulo liberado usa o mesmo seletor e destaca/foca o versículo. Se uma edição não tiver o versículo indicado, a referência mantém o capítulo como destino. Não há novo endpoint, liberação de conteúdo, crédito, confirmação nem novo início de leitura pontuada.
- A relação cultural está ancorada em capítulos específicos: as referências `Rt 1.22` e `Rt 2.23` permitem distinguir colheitas de cevada e trigo; reis e profetas só aparecem como correspondência de trecho para as referências curadas. O panorama mais amplo é explicitamente do livro, não uma data única do capítulo. Calendário hebraico lunissolar, intercalamento, estações aproximadas e limites históricos permanecem indicados; conexões interpretativas não são cumprimentos proféticos comprovados. O acervo não promete data histórica exata ou atlas cartográfico completo.
- No leitor de Jornada, o painel que já existia em Aa permanece opcional e informativo, sem controles de navegação cultural e sem alterar regras, XP, vidas, confirmação ou scroll pontuado. Organização literária e ordem canônica da biblioteca não substituem o plano histórico.
- Não foram alterados Login, Perfil, grupos, banco, APIs, traduções, plano de 365 dias ou políticas de acesso. O painel reaproveita o conteúdo local existente e o processo anterior de consulta de capítulos liberados.

## Verificação

- `npx vitest run tests/biblical-cultural-context-ui.test.ts tests/biblical-cultural-context.test.ts tests/bible-reader-editions.test.ts tests/released-bible-library.test.ts`: 14 casos aprovados, incluindo referências somente no escopo autorizado, foco no versículo do capítulo aberto, encaminhamento de referência externa liberada, ausência de confirmação/avanço e ausência de controle de navegação na Jornada.
- Smoke em Chromium local, reutilizando `scripts/tests/bible-mobile.html`, com dados de capítulos simulados e texto ONBV local; tema e ancestral `.game-app` originais. Quatro combinações aprovadas: 320×700 noite, 390×844 dia, 1280×800 dia/noite. Validado painel antes do texto e inicialmente recolhido, ausência de overflow horizontal, target de pelo menos 44 px, referência não liberada não clicável, foco em Rute 1.22, transição autorizada para Rute 2.23 com seleção e foco corretos. Capturas inspecionadas nos dois tamanhos móveis.
- Esta é verificação local, não prova de autenticação em produção nem de conteúdo histórico exaustivo. O escopo de capítulos foi simulado no smoke; a aplicação continua aplicando `lab_reader_chapters` e as permissões existentes.
