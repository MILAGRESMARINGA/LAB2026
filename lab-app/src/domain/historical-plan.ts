import {CHAPTERS, type Chapter} from "./canon";
import raw from "./historical-plan-2027.json";

export const HISTORICAL_PLAN_ID="historica-2027-v1";
export const DEFAULT_HISTORICAL_START="2027-01-01";

const chaptersById=new Map(CHAPTERS.map(chapter=>[chapter.id,chapter]));
const toChapter=(id:string):Chapter=>{
 const found=chaptersById.get(id);
 if(!found)throw new Error("Capítulo inválido no plano histórico: "+id);
 return found;
};

export const historicalPlan=raw.map(([old,poetry,newTestament],index)=>({
 day:index+1,
 old:old.map(toChapter),
 poetry:poetry.map(toChapter),
 newTestament:newTestament.map(toChapter)
}));

export type HistoricalStage=(typeof historicalPlan)[number];
export const historicalChapters=(stage:HistoricalStage)=>[...stage.old,...stage.poetry,...stage.newTestament];

// Dates are civil calendar days, not elapsed 24-hour spans or session timestamps.
// Simulation never reads or mutates a participant's real scheduled journey.
export function historicalReadingDate(start:string,day:number):Date|null{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||start.startsWith("0000")||!Number.isInteger(day)||day<1||day>historicalPlan.length)return null;
 const date=new Date(start+"T00:00:00Z");
 if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==start)return null;
 date.setUTCDate(date.getUTCDate()+day-1);
 return date.getUTCFullYear()>9999?null:date;
}

export const historicalContext=[
 {chapterId:"1:1",label:"Criação e nova criação",body:"Gênesis começa com a criação; João abre seu Evangelho retomando a expressão «no princípio». O Salmo 1 introduz a meditação na Palavra. As leituras conversam por tema, não por data."},
 {chapterId:"9:31",label:"O fim do reinado de Saul",body:"1 Samuel 31 e 1 Crônicas 10 narram a morte de Saul. Ler os dois lado a lado ajuda a perceber o que cada livro destaca antes da ascensão de Davi."},
 {chapterId:"10:7",label:"A promessa a Davi",body:"Compare 2 Samuel 7 com 1 Crônicas 17. Davi pensa em construir uma casa para Deus, mas Deus promete estabelecer a casa, isto é, a dinastia, de Davi."},
 {chapterId:"10:24",label:"Do recenseamento ao altar",body:"2 Samuel 24 e 1 Crônicas 21 contam o recenseamento de Davi e a construção de um altar. Crônicas segue o fio dessa história até o local do templo (1 Crônicas 22:1)."},
 {chapterId:"11:12",label:"Dois reinos, duas histórias",body:"1 Reis 12 e 2 Crônicas 10 contam a divisão após o reinado de Salomão. Israel é o reino do Norte; Judá é o reino do Sul. Distinguir os dois ajuda a situar os reis e os profetas.",visual:["Norte · Israel","Sul · Judá"]},
 {chapterId:"42:24",label:"De Lucas para Atos",body:"Lucas termina com Jesus ressuscitado e a promessa de poder do alto. Atos retoma a promessa e acompanha as testemunhas de Jesus. A próxima etapa começa em Atos 1, sem pausa.",visual:["Lucas 24","Atos 1"]},
 {chapterId:"12:17",label:"Samaria cai",body:"2 Reis 17 narra a tomada de Samaria pela Assíria. É a queda do reino do Norte; a história de Judá e Jerusalém continua."},
 {chapterId:"12:19",label:"Ezequias e a ameaça assíria",body:"2 Reis 19 e Isaías 37 retomam a mesma crise em Jerusalém. 2 Crônicas 29–32 amplia o retrato do reinado de Ezequias."},
 {chapterId:"12:25",label:"A queda de Jerusalém",body:"2 Reis 25 e Jeremias 39 mostram a queda de Jerusalém diante dos babilônios. As leituras seguintes em Crônicas e Lamentações ajudam a acompanhar o exílio e a escutar o lamento da cidade."},
 {chapterId:"23:40",label:"Consolo depois da perda",body:"Isaías 40 abre com consolo ao povo. O plano aproxima essa mensagem do exílio e do retorno pelo tema; isso não significa que todos os textos da etapa foram escritos na mesma época."},
 {chapterId:"15:5",label:"O templo volta a ser construído",body:"Esdras 5 cita Ageu e Zacarias como profetas que encorajaram a retomada da obra. É por isso que os três livros aparecem juntos neste ponto."},
 {chapterId:"17:1",label:"Ester entre Esdras 6 e 7",body:"Esdras 6 termina o relato da reconstrução do templo sob Dario. Ester mostra os judeus que viviam na Pérsia sob Assuero, geralmente identificado com Xerxes I. Esdras 7 volta a Jerusalém sob Artaxerxes.",visual:["Esdras 6 · Templo","Ester · Pérsia","Esdras 7 · Jerusalém"]},
 {chapterId:"66:22",label:"O fim da trilha",body:"Malaquias encerra o fio profético deste roteiro. Apocalipse 21–22 fecha o plano com a nova criação e a presença de Deus com seu povo."},
] satisfies {chapterId:string;label:string;body:string;visual?:string[]}[];

const contextByChapter=new Map(historicalContext.map(context=>[context.chapterId,context]));
export const contextsForStage=(stage:HistoricalStage)=>historicalChapters(stage).flatMap(chapter=>{
 const context=contextByChapter.get(chapter.id);
 return context?[context]:[];
});
