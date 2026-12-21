import {BookOpen, Lightbulb} from "lucide-react";
import {contextsForStage,historicalChapters,historicalPlan} from "../domain/historical-plan";
import "./historical-day-guide.css";

import {historicalCardForDay} from "../domain/historical-daily-cards";

const milestoneMap:Record<string,string>={"11:12":"reinos","42:24":"jesus-atos","12:17":"reinos","12:19":"reinos","12:25":"exilio","23:40":"exilio","15:5":"persia","17:1":"persia"};

const questions:Record<string,string>={
 "1:1":"O que João acrescenta à expressão «no princípio»? Como o caminho descrito no Salmo 1 orienta sua maneira de ler a Palavra?",
 "9:31":"Que razão 1 Crônicas 10 apresenta para o fim de Saul? Como essa ênfase complementa o relato de 1 Samuel 31?",
 "10:7":"Quem promete construir uma «casa», e o que essa palavra significa em cada momento do diálogo?",
 "10:24":"O que muda entre o recenseamento e a construção do altar? Por que 1 Crônicas volta a esse lugar no capítulo seguinte?",
 "11:12":"Que pedido o povo faz a Roboão? Compare os dois conselhos e veja como a resposta do rei afeta a unidade do reino.",
 "42:24":"O que Jesus manda os discípulos esperar em Lucas 24? Ao abrir Atos, note como a espera se torna missão.",
 "12:17":"O que o narrador de 2 Reis apresenta como causa da queda de Samaria, além da intervenção militar assíria?",
 "12:19":"Compare a oração de Ezequias nos dois relatos. O que ele pede e por que menciona as outras nações?",
 "12:25":"Como Jeremias 39 mostra a queda pelo lado das pessoas, enquanto 2 Reis 25 acompanha o destino da cidade e do templo?",
 "23:40":"A quem o anúncio de consolo se dirige? Que imagens de Isaías 40 ajudam a entender por que há esperança depois da perda?",
 "15:5":"Em Esdras 5, quem volta a agir e como a palavra profética o encoraja? Compare com a situação descrita por Ageu.",
 "17:1":"O que muda quando a narrativa sai de Jerusalém e chega a Susã? Que aspectos da vida dos judeus o relato de Ester revela?",
 "66:22":"Quais imagens em Apocalipse 22 conversam com o jardim de Gênesis? O que mudou entre o início e a nova criação?"
};

export function HistoricalDayGuide({day}:{day:number}){
 const stage=Number.isInteger(day)?historicalPlan[day-1]:undefined;
 if(!stage)return null;
 const contexts=contextsForStage(stage);
 const card=historicalCardForDay(stage.day);
 if(!card&&!contexts.length)return null;
 const references=historicalChapters(stage).map(c=>c.book+" "+c.chapter).join(" · ");
 return <details className="historical-guide">
  <summary><BookOpen aria-hidden="true" size={19}/> Guia de leitura e estudo · Dia {day}</summary>
  <div className="historical-guide-content">
   <p className="historical-guide-reference">{references}</p>
   {card&&<>
    <p className="historical-guide-reference"><strong>{card.section}</strong></p>
    <p className="historical-guide-label">Onde estamos?</p><p>{card.context}</p>
    <p className="historical-guide-label">{card.relation==="single"?"Por que ler sozinho?":"Por que ler juntos?"}</p><p>{card.connection}</p>
   </>}
   {contexts.map(context=><div key={context.chapterId}>
    <p className="historical-guide-label">{card?"Marco da história":"Onde estamos?"}</p>
    <p><strong>{context.label}.</strong> {context.body}</p>
    {"visual" in context&&context.visual&&<p className="historical-guide-visual" aria-label="Sequência da leitura">{context.visual.join(" → ")}</p>}
    {milestoneMap[context.chapterId]&&<p><a href={"/calendario#mapa-"+milestoneMap[context.chapterId]}>Ver o mapa deste contexto</a></p>}
    {questions[context.chapterId]&&<><p className="historical-guide-label"><Lightbulb aria-hidden="true" size={16}/> Para estudar</p><p>{questions[context.chapterId]}</p></>}
   </div>)}
   <p className="historical-guide-note">Este guia acompanha a etapa. O Pão Diário e os recursos de exegese acompanham o capítulo ou versículo.</p>
  </div>
 </details>;
}
