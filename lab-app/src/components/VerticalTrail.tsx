import {ArrowRight,BookOpen,Check,CheckCircle2,ChevronDown,Leaf,LockKeyhole} from "lucide-react";
import type {GameDay} from "../domain/game-plan";
import {weekWindow} from "../domain/journey-atlas";
import {literaryBlockFor} from "../domain/literary-blocks";
import {JourneyTimer,type JourneyTiming} from "./JourneyTimer";
import "./vertical-trail.css";

type Props={
 plan:ReadonlyArray<GameDay>;
 stage:number;
 completedStages:number;
 readingAvailable:boolean;
 onRead:()=>void;
 completedMessage?:string;
 timing?:JourneyTiming|null;
 simple:boolean;
 onStudy?:()=>void;
 readLabel?:string;
};

const openingTitles=[
 "A Palavra dá o primeiro passo",
 "Conhecendo a Deus",
 "Vida em comunhão",
 "Obediência na prática",
 "Crescendo na Palavra"
];
function dayTitle(item:GameDay){
 const first=item.chapters[0];
 return openingTitles[item.day-1]??(first&&literaryBlockFor(first.book)?.name)??"Leitura diária";
}
function references(item:GameDay){
 return item.chapters.map(ch=>ch.book+" "+ch.chapter).join(" · ");
}

function StudyStop({onStudy}:Pick<Props,"onStudy">){
 return <aside className="vt-study" aria-label="Estudo complementar">
  <span className="vt-leaf"><Leaf aria-hidden="true"/></span>
  <div>
   <strong>Dons e fruto do Espírito</strong>
   <p>Conheça o ensino bíblico sobre os dons e o caráter cristão.</p>
   <details>
    <summary>Explorar estudo <ArrowRight size={18} aria-hidden="true"/></summary>
    <p>Leia 1 Coríntios 12:4–11 e Gálatas 5:22–23. Que dom você pode usar para servir alguém? Como demonstrar o fruto do Espírito nessa situação?</p>
    {onStudy&&<button type="button" onClick={onStudy}>Abrir estudos <ArrowRight size={18} aria-hidden="true"/></button>}
   </details>
  </div>
 </aside>;
}

export function VerticalTrail({plan,stage,completedStages,readingAvailable,onRead,completedMessage,timing,simple,onStudy,readLabel}:Props){
 const current=plan[stage-1];
 if(!current||current.day!==stage||!current.chapters.length){
  return <section className="vertical-trail" aria-label="Trilha de leitura"><p role="status">A etapa ainda não está disponível.</p></section>;
 }
 const {days,start}=weekWindow(plan,stage);
 const week=1+Math.floor(start/7);
 const complete=completedStages>=stage;
 const canRead=readingAvailable&&!complete;
 const notice=completedMessage||(completedStages>=plan.length?"Plano concluído.":complete?"Etapa concluída. Aguarde a próxima liberação.":"Aguarde a liberação da leitura.");
 return <section className="vertical-trail" aria-label="Trilha de leitura">
  <div className="vt-today">
   <span className="vt-eyebrow">Semana {week} · Dia {stage} de {plan.length}</span>
   <h2>Leitura de hoje</h2>
   <p className="vt-references">{references(current)}</p>
   {canRead?<button type="button" className="vt-read" data-testid="trail-read" onClick={onRead}>
    <BookOpen aria-hidden="true" size={23}/>{readLabel||"Ler agora"}
   </button>:<p className="vt-notice" role="status">{complete?<CheckCircle2 aria-hidden="true"/>:<LockKeyhole aria-hidden="true"/>}{notice}</p>}
   {timing&&<JourneyTimer timing={timing}/>}
   <details className="vt-guide">
    <summary>Como funciona a trilha? <ChevronDown size={19} aria-hidden="true"/></summary>
    <p>Abra a leitura de hoje e confirme cada capítulo depois de ler. A marca de conclusão indica uma etapa registrada. O cadeado indica uma etapa que ainda não foi liberada.</p>
   </details>
  </div>
  {!simple&&<ol className="vt-week" aria-label={"Semana "+week} start={start+1}>
   {days.map((item,index)=>{
    const done=item.day<=completedStages;
    const today=item.day===stage;
    const active=today&&canRead;
    const Icon=done?Check:active?BookOpen:LockKeyhole;
    return <li key={item.day} data-trail-day={item.day} aria-current={today?"step":undefined}
     className={done?"vt-done":active?"vt-current":"vt-locked"}>
     {active?<button className="vt-node" type="button" aria-label={"Abrir leitura da etapa "+item.day} onClick={onRead}><Icon aria-hidden="true"/></button>:<span className="vt-node"><Icon aria-hidden="true"/></span>}
     <div className="vt-info">
      <span className="vt-eyebrow">Etapa {item.day} · {done?"Concluída":active?"Atual":"Bloqueada"}</span>
      <h3>{dayTitle(item)}</h3>
      <p>{references(item)}</p>
      {today&&done&&<p className="vt-notice"><CheckCircle2 size={18} aria-hidden="true"/>{notice}</p>}
      {index===2&&<StudyStop onStudy={onStudy}/>}
     </div>
    </li>;
   })}
  </ol>}
 </section>;
}
