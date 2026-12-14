export type StudySource={label:string;url:string};
type StudySection={passage:string;explanation:string};
type StudyWord={form:string;reference:string;meaning:string};

export type EditorialChapterStudy={
 title:string;
 overview:string;
 exegesis:StudySection[];
 language:StudyWord[];
 hermeneutics:string[];
 theology:string[];
 practice:string;
 questions:string[];
 sources:StudySource[];
};

const hebrew=(chapter:number):StudySource=>({label:"Texto hebraico de Gênesis "+chapter+" · Sefaria",url:"https://www.sefaria.org/Genesis."+chapter});
const greek=(chapter:number):StudySource=>({label:"Gênesis "+chapter+" em grego · Septuaginta",url:"https://www.septuagint.bible/-/genesis-"+chapter});

export const editorialChapterStudies:Readonly<Partial<Record<string,EditorialChapterStudy>>>={
 "1:1":{
  title:"Deus cria e dá forma ao mundo",
  overview:"Gênesis abre a Bíblia com Deus como sujeito da criação. Pela sua palavra, surgem distinções, espaços habitáveis e seres vivos. O capítulo culmina na responsabilidade humana diante de uma criação declarada muito boa.",
  exegesis:[
   {passage:"1:1–5 · Princípio, águas e luz",explanation:"A menção dos céus e da terra abrange o conjunto da criação. O segundo versículo descreve a terra ainda sem forma habitável, sob trevas e águas. Deus ordena que haja luz, distingue luz e trevas e lhes dá nomes. Esse padrão de fala, realização e avaliação orienta a leitura do capítulo."},
   {passage:"1:6–13 · Espaço, terra e plantas",explanation:"O firmamento aparece na descrição da separação das águas. Em seguida, as águas se ajuntam, surge a terra seca e a terra produz vegetação. A palavra divina também atribui à terra uma participação no que se desenvolve nela."},
   {passage:"1:14–25 · Tempos e seres vivos",explanation:"Os luminares regulam os tempos e marcam os dias e as estações. O relato dá funções aos astros dentro do mundo criado. Peixes, aves e animais terrestres preenchem os ambientes preparados, e a bênção aos seres vivos favorece sua multiplicação."},
   {passage:"1:26–31 · Imagem, bênção e responsabilidade",explanation:"O relato passa do plural de 1:26 aos verbos singulares de 1:27. A imagem de Deus é afirmada igualmente do homem e da mulher. A bênção inclui fecundidade e governo sobre outras criaturas. O capítulo termina com a avaliação do conjunto como muito bom, preparando o descanso de 2:1–3."},
  ],
  language:[
   {form:"בְּרֵאשִׁית · bereshit",reference:"1:1",meaning:"Expressão de abertura que significa ‘no princípio’ na leitura tradicional. Algumas traduções ligam a abertura ao que vem depois, com sentido aproximado de ‘quando Deus começou a criar’. A Septuaginta abre com ἐν ἀρχῇ (en archē), expressão retomada em João 1:1."},
   {form:"בָּרָא · bara | אֱלֹהִים · Elohim",reference:"1:1",meaning:"Bara é o verbo ‘criar’ nesta frase. Elohim tem forma plural, mas aqui concorda com um verbo singular ao designar Deus. A doutrina da criação a partir do nada envolve a leitura do cânon como um todo, além do significado desse verbo."},
   {form:"תֹהוּ וָבֹהוּ · tohu vavohu | רוּחַ · ruach",reference:"1:2",meaning:"A primeira expressão descreve a condição desolada e não preenchida da terra. Ruach admite sentidos como vento, sopro e espírito. A Septuaginta traduz a expressão com πνεῦμα θεοῦ (pneuma theou); a leitura cristã tradicional reconhece aqui o Espírito de Deus."},
   {form:"צֶלֶם · tselem | דְּמוּת · demut",reference:"1:26–27",meaning:"O texto usa ‘imagem’ e ‘semelhança’ para descrever a humanidade em relação a Deus. Compare com κατ᾽ εἰκόνα (kat’ eikona), ‘segundo a imagem’, na Septuaginta. A proximidade da comissão de governar esclarece a responsabilidade ligada à imagem."},
  ],
  hermeneutics:[
   "Leia primeiro as repetições e as relações entre as partes. A correspondência entre a preparação de ambientes nos dias iniciais e seu preenchimento nos dias seguintes ajuda a entender o desenho literário.",
   "As notas enviadas levantam a hipótese de um intervalo e de um juízo anterior entre 1:1 e 1:2. É uma proposta interpretativa. Gênesis 1:2 descreve a condição da terra sem narrar uma catástrofe anterior. A palavra yom (‘dia’) deve ser lida com seus marcadores e com a função que cumpre na narrativa.",
   "Os paralelos com João 1:1–5 são claros na abertura, na criação, na vida e na luz. Em João, a luz ganha um sentido ligado à revelação de Cristo. Essa relação pode ser explorada sem atribuir um significado simbólico fixo a cada elemento de Gênesis.",
  ],
  theology:[
   "Criação e providência. Tudo o que existe depende de Deus e recebe dele existência, ordem e valor. A criação é boa e permanece distinta do Criador (Gênesis 1:31; Salmos 33:6–9; Hebreus 11:3).",
   "Imagem de Deus. A dignidade humana antecede o mérito e acompanha o dever de cuidar do mundo. A leitura conjunta com Gênesis 2:15 orienta o exercício responsável da autoridade.",
   "O Deus Criador à luz do Novo Testamento. João 1:1–3 explicita a atuação da Palavra na criação. A leitura trinitária se apoia no testemunho conjunto das Escrituras; o plural de 1:26, tomado isoladamente, não resolve a questão.",
  ],
  practice:"Escolha um cuidado concreto com uma pessoa ou com o ambiente que você usa diariamente. Ao fazê-lo, volte a Gênesis 1:26–31 e reflita sobre o vínculo entre dignidade, responsabilidade e bondade.",
  questions:["Como as falas e avaliações de Deus organizam o capítulo?","O que os luminares fazem em 1:14–18?","Que responsabilidade acompanha a imagem de Deus em 1:26–28?","Qual aspecto João retoma de Gênesis, e como ele o desenvolve?"],
  sources:[hebrew(1),greek(1),{label:"Justin Michael Reed · Comentário sobre Gênesis 1:1–2:4a",url:"https://www.workingpreacher.org/commentaries/narrative-lectionary/creation-by-the-word/commentary-on-genesis-11-24a-8"}],
 },
 "1:2":{
  title:"Descanso, vocação e comunhão no jardim",
  overview:"O capítulo começa com o descanso de Deus e aproxima o leitor da vida humana no jardim. O trabalho, o limite e a companhia aparecem no contexto de uma criação abençoada.",
  exegesis:[
   {passage:"2:1–3 · O sétimo dia",explanation:"Deus cessa sua obra, abençoa o sétimo dia e o separa. Esses versículos dão o desfecho à narrativa iniciada em 1:1 e oferecem o fundamento criacional que Êxodo 20:8–11 retoma ao tratar do sábado."},
   {passage:"2:4–14 · Da terra para o jardim",explanation:"O foco se volta para o ser humano, formado do pó e vivificado pelo sopro de Deus. O jardim é apresentado como lugar recebido e abastecido, com árvores boas para alimento, a árvore da vida e a árvore do conhecimento do bem e do mal."},
   {passage:"2:15–17 · Tarefa e limite",explanation:"Deus coloca o ser humano no jardim para cultivar e guardar. A ordem começa com uma ampla permissão e estabelece uma restrição específica. Essa ordem será retomada e distorcida no diálogo do capítulo 3."},
   {passage:"2:18–25 · Companhia e união",explanation:"Em contraste com as avaliações de Gênesis 1, a solidão é declarada ‘não boa’. O encontro entre homem e mulher culmina no reconhecimento de parentesco e na união descrita como uma só carne. A ausência de vergonha em 2:25 prepara o contraste com 3:7–10."},
  ],
  language:[
   {form:"שָׁבַת · shavat",reference:"2:2–3",meaning:"O verbo descreve cessar a obra. A Septuaginta emprega uma forma de καταπαύω (katapauō), descansar ou cessar."},
   {form:"אָדָם · adam | אֲדָמָה · adamah",reference:"2:7",meaning:"O som aproxima o ser humano da terra de que foi formado. O ser humano torna-se נֶפֶשׁ חַיָּה (nefesh chayyah), um ser vivo; a expressão também aparece para criaturas de Gênesis 1."},
   {form:"עֵזֶר כְּנֶגְדּוֹ · ezer kenegdo",reference:"2:18",meaning:"A expressão designa auxílio correspondente, adequado à pessoa que está diante dela. Merece ser lida junto da insuficiência da solidão e do reconhecimento mútuo em 2:23. O termo ezer também pode descrever o auxílio de Deus, como em Salmos 121:1–2."},
  ],
  hermeneutics:[
   "Leia 2:1–3 junto de Gênesis 1 e observe a mudança de foco em 2:4. A primeira abertura apresenta o mundo; a segunda concentra a narrativa na vida humana e nas relações do jardim.",
   "A fala de 2:23 usa o jogo sonoro entre ish e ishah. Leia esse recurso literário como parte do reconhecimento de parentesco no relato, com atenção a 2:24 e ao uso desse versículo por Jesus em Mateus 19:4–6.",
   "As notas enviadas chamam a fase do jardim de ‘inocência’. O rótulo organiza o relato numa linha teológica posterior. O texto dá a base para falar da ausência de vergonha em 2:25 e mostra a perda dessa condição em 3:7–10.",
  ],
  theology:[
   "Criação, trabalho e descanso. Cultivar e guardar antecedem a queda; o sofrimento associado ao trabalho vem depois (3:17–19). O descanso tem lugar na ordem boa da criação.",
   "Criatura e dependência. Pó e sopro colocam a fragilidade humana ao lado da vida recebida de Deus. O mandamento chama a pessoa a exercer liberdade com confiança e responsabilidade.",
   "Comunhão. Homem e mulher compartilham dignidade (1:27). A união de 2:24 fornece uma base bíblica para a teologia do matrimônio; o chamado a cuidar do próximo alcança também quem vive fora do casamento.",
  ],
  practice:"Nomeie uma responsabilidade que você recebeu, um limite que a protege e uma pessoa com quem pode compartilhá-la de modo saudável.",
  questions:["Que diferença há entre o descanso do sétimo dia e a tarefa no jardim?","Como 2:16–17 apresenta a liberdade e o limite?","Como 2:25 prepara a leitura de Gênesis 3?"],
  sources:[hebrew(2),greek(2),{label:"Luther Seminary · Comentário sobre Gênesis 2:4b–25",url:"https://www.workingpreacher.org/commentaries/narrative-lectionary/garden-of-eden-2/commentary-on-genesis-24b-25-3"}],
 },
 "1:3":{
  title:"Desconfiança, ruptura e esperança",
  overview:"A desobediência fratura a relação com Deus, entre as pessoas e com a terra. O relato mantém juntas a responsabilidade humana, a seriedade do juízo e a iniciativa de Deus.",
  exegesis:[
   {passage:"3:1–7 · A palavra contestada",explanation:"Compare a permissão de 2:16 com a pergunta da serpente em 3:1. O diálogo desloca a atenção para a restrição e põe sob suspeita a intenção de Deus. Os dois comem e passam a perceber a nudez em situação de vergonha."},
   {passage:"3:8–13 · A pergunta e a fuga",explanation:"Deus procura os seres humanos, que se escondem e repartem a culpa. A sequência de perguntas traz à luz o que cada pessoa fez, revelando a ruptura de confiança."},
   {passage:"3:14–19 · Consequências",explanation:"O relato aborda inimizade, dor, relações marcadas por tensão e uma terra difícil de cultivar. A volta ao pó retoma a matéria de que o ser humano foi formado em 2:7."},
   {passage:"3:20–24 · Cuidado e expulsão",explanation:"Deus veste os dois, e a saída do jardim bloqueia o acesso à árvore da vida. Cuidado e juízo convivem no mesmo desfecho."},
  ],
  language:[
   {form:"עָרוּם · arum | עֲרוּמִּים · arummim",reference:"2:25–3:1",meaning:"Há uma aproximação de som entre ‘nus’ em 2:25 e ‘astuta’ em 3:1. A Septuaginta usa γυμνοί (gymnoi, nus) e φρονιμώτατος (phronimōtatos, muito astuta), comunicando os sentidos com formas de som diferente."},
   {form:"זֶרַע · zera",reference:"3:15",meaning:"Significa semente ou descendência e pode ter sentido coletivo. A oposição entre a serpente e a descendência da mulher é o ponto de partida para leituras cristãs posteriores."},
  ],
  hermeneutics:[
   "Leia as consequências narradas como descrição de um mundo ferido. A dominação em 3:16 deve ser lida no conjunto do relato, distinguindo o efeito da ruptura do ideal de parceria de 2:18–24.",
   "A leitura cristã costuma chamar 3:15 de primeiro anúncio do evangelho à luz da vitória de Cristo sobre o mal. Distinga a inimizade expressa no versículo de seu desdobramento canônico (Romanos 16:20; Apocalipse 12:9).",
  ],
  theology:[
   "Pecado e responsabilidade. A desobediência inclui desconfiança, ato voluntário e ruptura. Romanos 5:12–21 desenvolve a relação entre Adão e Cristo no argumento de Paulo sobre pecado, morte e graça.",
   "Juízo e graça. Deus confronta a desobediência e ainda toma a iniciativa de procurar e vestir os seres humanos. A narrativa oferece base para refletir sobre responsabilidade, misericórdia e esperança.",
  ],
  practice:"Pense em uma situação em que você tende a se esconder ou a transferir a culpa. Escolha um passo honesto e seguro para assumir sua parte.",
  questions:["Como a pergunta da serpente altera o foco do mandamento?","Onde aparecem sinais de ruptura e de cuidado no mesmo capítulo?","O que pertence à leitura imediata de 3:15 e o que depende da leitura cristã do cânon?"],
  sources:[hebrew(3),greek(3)],
 },
 "19:1":{
  title:"Dois caminhos e uma vida enraizada",
  overview:"O Salmo 1 abre o Saltério como um poema de sabedoria. Ele convida a escolher a instrução do Senhor como fonte de orientação para toda a vida.",
  exegesis:[
   {passage:"1:1–2 · Influência e meditação",explanation:"Andar, deter-se e sentar-se compõem um retrato de adesão a um caminho. O prazer na instrução do Senhor e a meditação diária descrevem a orientação alternativa."},
   {passage:"1:3–6 · Árvore, palha e destino",explanation:"A árvore recebe água e produz fruto no tempo certo. A palha é carregada pelo vento. As imagens ganham seu peso no contraste final entre o caminho que o Senhor conhece e o caminho que perece."},
  ],
  language:[
   {form:"תּוֹרָה · torah",reference:"1:2",meaning:"Pode ser traduzida como lei, instrução ou ensino. Aqui descreve aquilo em que o leitor se deleita e medita."},
   {form:"הָגָה · hagah",reference:"1:2",meaning:"O verbo pode evocar murmurar, recitar ou meditar. A imagem sugere um encontro repetido com o ensino recebido."},
  ],
  hermeneutics:["A poesia usa imagens de sabedoria e direção. O fruto vindo no tempo certo orienta a leitura da prosperidade, sem transformá-la em promessa de sucesso imediato para cada fiel."],
  theology:["A instrução divina estrutura uma vida de fidelidade. O Senhor conhece o caminho do justo (1:6); a imagem final une responsabilidade humana e cuidado divino."],
  practice:"Escolha um versículo, releia-o em voz baixa em dois momentos do dia e escreva uma decisão em que ele oferece orientação.",
  questions:["O que aproxima a instrução do Senhor da água que alimenta a árvore?","O que significa dar fruto no tempo certo?"],
  sources:[{label:"Texto hebraico do Salmo 1 · Sefaria",url:"https://www.sefaria.org/Psalms.1"}],
 },
 "43:1":{
  title:"O Verbo que dá vida e revela o Pai",
  overview:"O prólogo dá ao leitor a chave para o restante do Evangelho. O capítulo passa da identidade eterna do Verbo ao testemunho de João Batista e aos primeiros encontros com Jesus.",
  exegesis:[
   {passage:"1:1–5 · O princípio",explanation:"O Verbo já existia, estava com Deus e era Deus. O evangelista atribui ao Verbo participação em toda a criação; nele está a vida apresentada como luz das pessoas."},
   {passage:"1:6–18 · Testemunho, recepção e encarnação",explanation:"João Batista testemunha da luz. O prólogo contrapõe rejeição e recepção e liga tornar-se filho de Deus ao novo nascimento. O Verbo assume a condição humana, habita entre nós e dá a conhecer o Pai."},
   {passage:"1:19–51 · O Cordeiro e os primeiros discípulos",explanation:"O testemunho apresenta Jesus como o Cordeiro de Deus. Os encontros com André, Simão, Filipe e Natanael acumulam títulos e convites. Em 1:51, a imagem de anjos que sobem e descem evoca Gênesis 28:12, agora em torno do Filho do Homem."},
  ],
  language:[
   {form:"ἐν ἀρχῇ · en archē | λόγος · logos",reference:"1:1",meaning:"‘No princípio’ ecoa a abertura grega de Gênesis 1:1. Logos é traduzido como Verbo ou Palavra; o prólogo desenvolve seu sentido ao apresentar sua relação com Deus, a criação e a encarnação."},
   {form:"ἦν · ēn | ἐγένετο · egeneto",reference:"1:1–3,14",meaning:"João usa ‘era’ ou ‘estava’ para o Verbo no princípio e uma forma de ‘vir a existir’ para as coisas criadas. Em 1:14, a forma descreve o Verbo que se tornou carne, isto é, entrou na vida humana."},
   {form:"ἐσκήνωσεν · eskēnōsen",reference:"1:14",meaning:"O verbo tem o sentido de habitar. A associação com tenda, somada à menção da glória, permite reconhecer um eco do tabernáculo e da presença de Deus (Êxodo 40:34–38)."},
  ],
  hermeneutics:["Leia os ecos do Antigo Testamento com suas próprias referências. A criação esclarece a abertura de João; o tabernáculo ilumina a presença divina; o encontro com Natanael retoma a cena de Jacó com uma aplicação própria."],
  theology:[
   "Cristologia. O Verbo é distinto do Pai em relação pessoal e é apresentado como plenamente divino. Assumir a carne indica humanidade real, com continuidade da identidade do Verbo.",
   "Graça e fé. Deus revela o Filho e concede o novo nascimento. Receber e crer são a resposta descrita em 1:12–13, em dependência da iniciativa divina.",
  ],
  practice:"Escolha um dos testemunhos de João 1 e explique em suas palavras o que ele revela sobre Jesus. Compartilhe com alguém se houver ocasião.",
  questions:["Qual é o contraste entre o Verbo e as coisas criadas?","Como o capítulo liga testemunho, fé e novo nascimento?","Que relação o próprio texto sugere entre a visão de Jacó e João 1:51?"],
  sources:[{label:"John Wesley · Notas sobre João 1",url:"https://ccel.org/ccel/wesley/notes.i.v.ii.html"},{label:"Sarah Henrich · Comentário sobre João 1:1–18",url:"https://www.workingpreacher.org/commentaries/narrative-lectionary/word-made-flesh-2/commentary-on-john-11-18-4"},{label:"João 1:1 · Texto grego interlinear, dados STEP Bible",url:"https://www.bible.studio/vers/john-1-1"}],
 },
};
