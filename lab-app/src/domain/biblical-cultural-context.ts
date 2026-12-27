import {CHAPTERS} from './canon';

/**
 * Supplementary references, not a chronology calculator. The chapter keys are
 * the same canonical identifiers as the existing reader and historical plan.
 * The wording is original; references point to Scripture, not copied editions.
 */
export type CulturalReference={chapterId:string;citation:string};
type Reference=CulturalReference;
const ref=(chapterId:string,citation:string):Reference=>({chapterId,citation});

/** First verse of a curated citation, or the chapter heading for a chapter-only reference. */
export function culturalReferenceStartVerse(reference:CulturalReference):number|null{
 const match=/ (\d+)\.(\d+)(?:[–,].*)?$/.exec(reference.citation);
 return match&&Number(match[1])===Number(reference.chapterId.split(':')[1])?Number(match[2]):null;
}

type BiblicalMonth={
 number:number; name:string; gregorianApproximation:string; note:string; references:readonly Reference[];
};

/** Numbering begins with the month of Exodus 12:2, not the modern civil New Year. */
export const BIBLICAL_MONTHS:readonly BiblicalMonth[]=[
 {number:1,name:'Nisã / Abibe',gregorianApproximation:'março–abril',note:'Abibe é o nome usado no relato do Êxodo; Nisã aparece na narrativa persa de Ester.',references:[ref('2:12','Êx 12.2'),ref('2:13','Êx 13.4'),ref('17:3','Et 3.7')]},
 {number:2,name:'Iyar / Zive',gregorianApproximation:'abril–maio',note:'Zive é chamado de segundo mês na construção do templo.',references:[ref('11:6','1Rs 6.1')]},
 {number:3,name:'Sivã',gregorianApproximation:'maio–junho',note:'A carta que autorizava os judeus a se defender foi escrita no terceiro mês.',references:[ref('17:8','Et 8.9')]},
 {number:4,name:'Tamuz',gregorianApproximation:'junho–julho',note:'Nome tradicional do quarto mês. Jeremias registra a abertura de uma brecha na cidade no quarto mês; o texto não o chama de Tamuz.',references:[ref('24:39','Jr 39.2')]},
 {number:5,name:'Av',gregorianApproximation:'julho–agosto',note:'Nome tradicional do quinto mês. A destruição de Jerusalém é narrada nesse mês, sem nomeá-lo Av.',references:[ref('12:25','2Rs 25.8–10')]},
 {number:6,name:'Elul',gregorianApproximation:'agosto–setembro',note:'A reconstrução do muro de Jerusalém foi concluída em Elul.',references:[ref('16:6','Ne 6.15')]},
 {number:7,name:'Tisri / Etanim',gregorianApproximation:'setembro–outubro',note:'Etanim aparece como o sétimo mês na dedicação do templo.',references:[ref('11:8','1Rs 8.2')]},
 {number:8,name:'Hesvã / Bul',gregorianApproximation:'outubro–novembro',note:'Bul, oitavo mês, é o mês em que terminou a construção do templo.',references:[ref('11:6','1Rs 6.38')]},
 {number:9,name:'Quisleu',gregorianApproximation:'novembro–dezembro',note:'Neemias recebe notícias de Jerusalém nesse mês.',references:[ref('16:1','Ne 1.1–4')]},
 {number:10,name:'Tebete',gregorianApproximation:'dezembro–janeiro',note:'Ester é levada ao rei no décimo mês.',references:[ref('17:2','Et 2.16')]},
 {number:11,name:'Sebate',gregorianApproximation:'janeiro–fevereiro',note:'O primeiro conjunto de visões de Zacarias tem uma data no décimo primeiro mês.',references:[ref('38:1','Zc 1.7')]},
 {number:12,name:'Adar',gregorianApproximation:'fevereiro–março',note:'Em Ester, o livramento celebrado em Purim é situado em Adar.',references:[ref('17:9','Et 9.20–32')]},
];

export const BIBLICAL_CALENDAR_CAUTION='A numeração segue Êxodo 12.2. O calendário hebraico (judaico) é lunissolar; na forma atual, anos intercalares incluem Adar I e Adar II. Os períodos gregorianos são aproximados, não uma conversão de datas antigas nem a data da etapa do LABGAME. Alguns nomes pertencem à tradição posterior.';

export const CULTURAL_CONTEXT_SOURCES=[
 {label:'Hebrew Union College — Editorial Style Guide, seção VI (calendário hebraico)',url:'https://huc.edu/wp-content/uploads/HUC-Style-Guide-October-2026_10.8-ADA.pdf#page=73'},
 {label:'The Agricultural Background of the Harvest Logion in Matthew 9.37–8 and Luke 10.2 — New Testament Studies',url:'https://www.cambridge.org/core/journals/new-testament-studies/article/agricultural-background-of-the-harvest-logion-in-matthew-9378-and-luke-q-102/F2A63FE16129AD792AECE6AEFCBA5EB2'},
] as const;

type Feast={
 id:string;name:string;timing:string;biblicalContext:string;
 old:readonly Reference[];new:readonly Reference[];
 evidence:'explicit'|'contextual'|'open';newTestamentNote:string;
};

/** The seven annual observances in Leviticus 23; the weekly Sabbath is distinct. */
export const BIBLICAL_FEASTS:readonly Feast[]=[
 {id:'passover',name:'Páscoa',timing:'14º dia do primeiro mês',biblicalContext:'Memória da libertação do Egito e da preservação das famílias israelitas.',old:[ref('2:12','Êx 12.1–14'),ref('3:23','Lv 23.5')],new:[ref('46:5','1Co 5.7')],evidence:'explicit',newTestamentNote:'Paulo identifica Cristo com o sacrifício pascal.'},
 {id:'unleavened',name:'Pães Asmos',timing:'15º dia do primeiro mês; sete dias',biblicalContext:'Celebração da saída do Egito com pão sem fermento.',old:[ref('2:12','Êx 12.15–20'),ref('3:23','Lv 23.6–8')],new:[ref('46:5','1Co 5.8')],evidence:'explicit',newTestamentNote:'Paulo emprega a imagem do pão sem fermento para ensinar sinceridade e verdade.'},
 {id:'firstfruits',name:'Primícias',timing:'Dia seguinte ao sábado, conforme Lv 23.11',biblicalContext:'Oferta do primeiro feixe da colheita ao Senhor.',old:[ref('3:23','Lv 23.9–14')],new:[ref('46:15','1Co 15.20–23')],evidence:'explicit',newTestamentNote:'Paulo apresenta o Cristo ressuscitado como primícias, uma imagem explícita da colheita; o texto não determina uma data gregoriana ou resolve as interpretações do sábado em Levítico.'},
 {id:'weeks',name:'Semanas / Pentecostes',timing:'Cinquenta dias contados conforme Lv 23.15–16',biblicalContext:'Oferta de grãos e gratidão pela colheita; também chamada Festa das Semanas.',old:[ref('3:23','Lv 23.15–22'),ref('5:16','Dt 16.9–12')],new:[ref('44:2','At 2.1–4')],evidence:'explicit',newTestamentNote:'Atos situa o derramamento do Espírito Santo no dia de Pentecostes.'},
 {id:'trumpets',name:'Trombetas',timing:'1º dia do sétimo mês',biblicalContext:'Descanso e convocação sagrada marcada por toque de trombetas.',old:[ref('3:23','Lv 23.23–25'),ref('4:29','Nm 29.1–6')],new:[ref('52:4','1Ts 4.16')],evidence:'open',newTestamentNote:'O Novo Testamento usa a imagem da trombeta em contextos escatológicos; não identifica explicitamente esta festa com um acontecimento futuro. Não estabelecer datas com essa analogia.'},
 {id:'atonement',name:'Dia da Expiação',timing:'10º dia do sétimo mês',biblicalContext:'Ritos de expiação e purificação descritos em Levítico 16; dia de descanso e humilhação.',old:[ref('3:16','Lv 16'),ref('3:23','Lv 23.26–32')],new:[ref('58:9','Hb 9.7–14'),ref('58:10','Hb 10.10–14')],evidence:'explicit',newTestamentNote:'Hebreus compara o ministério anual do sumo sacerdote com a obra definitiva de Cristo.'},
 {id:'booths',name:'Tabernáculos / Cabanas',timing:'15º dia do sétimo mês; sete dias, com assembleia no oitavo',biblicalContext:'Celebração após a colheita que recorda a habitação em cabanas no deserto.',old:[ref('3:23','Lv 23.33–43'),ref('5:16','Dt 16.13–15')],new:[ref('43:7','Jo 7.2,37–39')],evidence:'explicit',newTestamentNote:'João situa o ensino de Jesus sobre a água viva nessa festa e relaciona sua fala ao Espírito.'},
];

export const FEAST_EVIDENCE_LABELS:Record<Feast['evidence'],string>={
 explicit:'Conexão explícita no Novo Testamento',
 contextual:'Paralelo temático',
 open:'Interpretação aberta, não cumprimento explícito',
};

type AgriculturalContext={
 id:string;label:string;season:string;description:string;references:readonly Reference[];
};
export const AGRICULTURAL_CYCLE:readonly AgriculturalContext[]=[
 {id:'sowing',label:'Chuvas e sementeira',season:'Outono e inverno',description:'A água após o período seco e o preparo do solo ajudam a entender a dependência das chuvas no cultivo de cereais.',references:[ref('5:11','Dt 11.10–15'),ref('29:2','Jl 2.23'),ref('40:13','Mt 13.3–9')]},
 {id:'barley',label:'Colheita de cevada',season:'Primavera, geralmente março–abril',description:'A cevada amadurece antes do trigo. Rute chega a Belém no começo de sua colheita.',references:[ref('2:9','Êx 9.31–32'),ref('8:1','Rt 1.22'),ref('8:2','Rt 2.23')]},
 {id:'wheat',label:'Colheita de trigo',season:'Primavera tardia, geralmente abril–maio',description:'O trigo vem depois da cevada; o período de colheita ajuda a situar a Festa das Semanas.',references:[ref('2:34','Êx 34.22'),ref('8:2','Rt 2.23'),ref('9:12','1Sm 12.17')]},
 {id:'grapes',label:'Vindima e cuidado das vinhas',season:'Verão, conforme a região',description:'A produção de uvas permite compreender a linguagem das vinhas e dos lagares nos relatos e parábolas.',references:[ref('4:13','Nm 13.20,23'),ref('23:5','Is 5.1–7'),ref('40:21','Mt 21.33–46')]},
 {id:'summer-fruit',label:'Frutos de verão',season:'Verão tardio',description:'Amós usa a imagem de um cesto de frutos maduros no anúncio profético.',references:[ref('30:8','Am 8.1–2')]},
 {id:'olives',label:'Azeitonas',season:'Fim do verão e outono',description:'A colheita e a produção de azeite sustentavam a vida doméstica e certos usos do culto. A lei previa deixar parte dos frutos para pessoas vulneráveis.',references:[ref('2:27','Êx 27.20'),ref('5:24','Dt 24.20'),ref('7:9','Jz 9.8–9')]},
];
export const AGRICULTURAL_CAUTION='Ciclos aproximados da antiga Palestina: altitude, clima, região e variedade da planta mudavam a maturação. A estação da colheita não fixa o dia exato de um acontecimento bíblico.';

type ChapterSynchronism={
 id:string;title:string;evidence:'textual'|'related'|'uncertain';description:string;references:readonly Reference[];
};
/**
 * Fine-grained anchors complement existing book-level timeline.
 * No king is assigned to chapters outside the listed references.
 */
export const CHAPTER_SYNCHRONISMS:readonly ChapterSynchronism[]=[
 {id:'ishbosheth-david',title:'Is-Bosete e Davi em Hebrom',evidence:'textual',description:'O texto registra dois anos de reinado de Is-Bosete sobre Israel e sete anos e seis meses de Davi sobre Judá em Hebrom. A duração de um reinado não deve ser atribuída ao outro.',references:[ref('10:2','2Sm 2.10–11')]},
 {id:'ahijah-jeroboam',title:'Aías e Jeroboão',evidence:'textual',description:'Aías anuncia a ruptura de parte do reino e, posteriormente, pronuncia juízo sobre a casa de Jeroboão.',references:[ref('11:11','1Rs 11.29–39'),ref('11:14','1Rs 14.1–16')]},
 {id:'micaiah-ahab',title:'Micaías, Acabe e Josafá',evidence:'textual',description:'Reis e Crônicas narram a consulta a Micaías antes da campanha de Ramote-Gileade. Micaías, filho de Inlá, não deve ser confundido com o profeta Miqueias.',references:[ref('11:22','1Rs 22.1–28'),ref('14:18','2Cr 18.1–27')]},
 {id:'elisha-jehu',title:'Eliseu e Jeú',evidence:'textual',description:'Eliseu envia um discípulo dos profetas para ungir Jeú, numa mudança de dinastia em Israel.',references:[ref('12:9','2Rs 9.1–13')]},
 {id:'amos-hosea',title:'Amós e Oséias no contexto de Jeroboão II',evidence:'textual',description:'Os títulos dos livros situam essas vozes proféticas no tempo de Jeroboão, filho de Joás, e de reis de Judá. A narrativa de Reis oferece o quadro do reinado, sem datar cada oráculo.',references:[ref('12:14','2Rs 14.23–29'),ref('28:1','Os 1.1'),ref('30:1','Am 1.1'),ref('30:7','Am 7.10–17')]},
 {id:'jonah-amittai',title:'Jonas, filho de Amitai',evidence:'related',description:'Reis identifica Jonas, filho de Amitai, no contexto de Jeroboão II; o livro de Jonas abre com o mesmo nome. Isso aproxima os textos, mas não fixa a época de composição nem a data de cada episódio de Jonas.',references:[ref('12:14','2Rs 14.25'),ref('32:1','Jn 1.1')]},
 {id:'isaiah-micah',title:'Isaías e Miqueias: reis nomeados',evidence:'textual',description:'Isaías menciona Uzias, Jotão, Acaz e Ezequias; Miqueias cita Jotão, Acaz e Ezequias. O período é compartilhado, não uma data única de todos os oráculos.',references:[ref('23:1','Is 1.1'),ref('33:1','Mq 1.1'),ref('12:16','2Rs 16'),ref('12:18','2Rs 18.1–8')]},
 {id:'huldah-josiah',title:'Hulda e a reforma de Josias',evidence:'textual',description:'O relato da redescoberta do livro da lei no templo inclui a consulta à profetisa Hulda durante o reinado de Josias.',references:[ref('12:22','2Rs 22.8–20'),ref('14:34','2Cr 34.14–28')]},
 {id:'zephaniah-josiah',title:'Sofonias e Josias',evidence:'textual',description:'O cabeçalho de Sofonias situa a palavra profética durante o reinado de Josias; a narrativa histórica ajuda a entender a realidade de Judá.',references:[ref('36:1','Sf 1.1'),ref('12:22','2Rs 22.1–2')]},
 {id:'ezekiel-exile',title:'Ezequiel entre os exilados',evidence:'related',description:'Ezequiel localiza sua primeira visão entre os deportados e conta o tempo a partir do exílio do rei Joaquim (Jeconias); 2 Reis narra a deportação desse rei.',references:[ref('26:1','Ez 1.1–3'),ref('12:24','2Rs 24.8–16')]},
 {id:'joel-chronology',title:'Joel: datação debatida',evidence:'uncertain',description:'O cabeçalho não identifica o rei nem fornece ano de reinado. Há propostas diferentes de localização histórica; não usar o capítulo para fixar uma data rígida.',references:[ref('29:1','Jl 1.1–4')]},
 {id:'obadiah-chronology',title:'Obadias: identificação histórica debatida',evidence:'uncertain',description:'O texto condena Edom por sua conduta frente à calamidade de Judá. O vínculo com uma invasão ou data específica exige interpretação; o cabeçalho não a determina.',references:[ref('31:1','Ob 1.1,10–14')]},
];

export const SYNCHRONISM_EVIDENCE_LABELS:Record<ChapterSynchronism['evidence'],string>={
 textual:'Vínculo indicado no texto',
 related:'Relação contextual entre passagens',
 uncertain:'Datação discutida',
};

const canonicalChapterIds=new Set(CHAPTERS.map(chapter=>chapter.id));
const hasReference=(references:readonly Reference[],chapterId:string)=>references.some(reference=>reference.chapterId===chapterId);

export function culturalContextForChapter(chapterId:string){
 if(!canonicalChapterIds.has(chapterId))return {months:[],feasts:[],agriculture:[],synchronisms:[]};
 return {
  months:BIBLICAL_MONTHS.filter(item=>hasReference(item.references,chapterId)),
  feasts:BIBLICAL_FEASTS.filter(item=>hasReference(item.old,chapterId)||hasReference(item.new,chapterId)),
  agriculture:AGRICULTURAL_CYCLE.filter(item=>hasReference(item.references,chapterId)),
  synchronisms:CHAPTER_SYNCHRONISMS.filter(item=>hasReference(item.references,chapterId)),
 };
}
