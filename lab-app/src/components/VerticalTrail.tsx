import {useId,useState,type ComponentPropsWithoutRef,type ReactNode} from "react";
import {BookOpen,Check,CheckCircle2,ChevronDown,LockKeyhole} from "lucide-react";
import type {GameDay} from "../domain/game-plan";
import {weekWindow} from "../domain/journey-atlas";
import {CLOCK_RULES} from "../domain/journey-clock-next";
import {FIRST_WEEK_STUDIES} from "../domain/first-week-studies";
import {literaryBlockFor} from "../domain/literary-blocks";
import {JourneyTimer,type JourneyTiming} from "./JourneyTimer";
import "./vertical-trail.css";

type Props={
 plan:ReadonlyArray<GameDay>;
 stage:number;
 completedStages:number;
 readingAvailable:boolean;
 onRead:()=>void;
 onReread?:(day:number)=>void;
 completedMessage?:string;
 timing?:JourneyTiming|null;
 simple:boolean;
 preview?:boolean;
 timedRules?:boolean;
 readLabel?:string;
 contextAction?:ReactNode;
};

function TrailButton(props:ComponentPropsWithoutRef<"button">){
 const [pressed,setPressed]=useState(false);
 return <button {...props} type="button" data-pressed={pressed||undefined}
  onPointerDown={event=>{if(event.isPrimary&&event.pointerType!=="mouse")setPressed(true)}}
  onPointerUp={()=>setPressed(false)}
  onPointerCancel={()=>setPressed(false)}
  onLostPointerCapture={()=>setPressed(false)}/>;
}

function dayTitle(item:GameDay){
 const first=item.chapters[0];
 return FIRST_WEEK_STUDIES[item.day-1]?.title??(first&&literaryBlockFor(first.book)?.name)??"Leitura diária";
}
function references(item:GameDay){
 return item.chapters.map(ch=>ch.book+" "+ch.chapter).join(" · ");
}

export function VerticalTrail({plan,stage,completedStages,readingAvailable,onRead,onReread,completedMessage,timing,simple,preview,timedRules,readLabel,contextAction}:Props){
 const [pastDay,setPastDay]=useState<number|null>(null);
 const pastDaySelect=useId();
 const current=plan[stage-1];
 if(!current||current.day!==stage||!current.chapters.length){
  return <section className="vertical-trail" aria-label="Trilha de leitura"><p role="status">A etapa ainda não está disponível.</p></section>;
 }
 const {days,start}=weekWindow(plan,stage);
 const week=1+Math.floor(start/7);
 const complete=completedStages>=stage;
 const canRead=readingAvailable&&!complete;
 const pastStages=onReread?plan.slice(0,Math.min(completedStages,simple?plan.length:start)):[];
 const chosenPastDay=pastStages.find(item=>item.day===pastDay)?.day??pastStages.at(-1)?.day;
 const notice=completedMessage||(completedStages>=plan.length?"Plano concluído.":complete?"Etapa concluída. Aguarde a próxima liberação.":"Aguarde a liberação da leitura.");
 return <section className="vertical-trail" aria-label="Trilha de leitura">
  <div className="vt-today">
   {contextAction?<div className="vt-context-heading"><span className="vt-eyebrow">Semana {week} · Dia {stage} de {plan.length}</span>{contextAction}</div>
    :<span className="vt-eyebrow">Semana {week} · Dia {stage} de {plan.length}</span>}
   <h2>Leitura de hoje</h2>
   <p className="vt-references">{references(current)}</p>
   {canRead?<TrailButton className="vt-read" data-testid="trail-read" onClick={onRead}>
    <span className="vt-face"><BookOpen aria-hidden="true" size={23}/>{readLabel||"Ler agora"}</span>
   </TrailButton>:<p className="vt-notice" role="status">{complete?<CheckCircle2 aria-hidden="true"/>:<LockKeyhole aria-hidden="true"/>}{notice}</p>}
   {canRead&&stage===1&&!timing&&<p className="vt-tip">{preview
    ?"Toque em Ler agora para testar sua primeira conquista."
    :timedRules?"O prazo começa ao ativar a leitura. Confirme cada capítulo ao terminar."
    :"Abra a leitura e confirme cada capítulo ao terminar."}</p>}
   {timing&&<JourneyTimer timing={timing}/>}
   {timing?.kind==="grace"&&<p className="vt-tip">Você ainda pode concluir a etapa. A carência reduz o XP desta leitura.</p>}
   <details className="vt-guide">
    <summary>Como funciona a trilha? <ChevronDown size={19} aria-hidden="true"/></summary>
    <ol>
     <li>Toque em <strong>{readLabel||"Ler agora"}</strong> para abrir a etapa disponível.</li>
     <li>Leia e confirme cada capítulo. A etapa termina quando todos estiverem confirmados.</li>
     <li>A próxima etapa abre quando for liberada. Quando houver uma contagem regressiva, ela aparece aqui.</li>
    </ol>
    {timedRules&&<p>Você tem {CLOCK_RULES.normalHours} horas por etapa ativada e {CLOCK_RULES.graceHours} horas de carência com desconto no XP. Depois da carência, o jogo usa as vidas disponíveis. Você recebe {CLOCK_RULES.monthlyLives} por mês.</p>}
   </details>
  </div>
  {onReread&&chosenPastDay!==undefined&&<details className="vt-today vt-past">
   <summary><BookOpen size={18} aria-hidden="true"/> Reler etapas anteriores</summary>
   <div className="vt-past-choice">
    <label htmlFor={pastDaySelect}>Escolha a etapa</label>
    <select id={pastDaySelect} value={chosenPastDay} onChange={event=>setPastDay(Number(event.target.value))}>
     {[...pastStages].reverse().map(item=><option key={item.day} value={item.day}>Etapa {item.day} · {references(item)}</option>)}
    </select>
   </div>
   <button type="button" onClick={()=>onReread(chosenPastDay)}>Reler etapa {chosenPastDay}</button>
  </details>}
  {!simple&&<ol className="vt-week" aria-label={"Semana "+week} start={start+1}>
   {days.map(item=>{
    const done=item.day<=completedStages;
    const today=item.day===stage;
    const active=today&&canRead;
    const reread=done&&onReread?()=>onReread(item.day):undefined;
    const Icon=done?Check:active?BookOpen:LockKeyhole;
    const face=<span className="vt-face" aria-hidden="true"><Icon/></span>;
    return <li key={item.day} data-trail-day={item.day} aria-current={today?"step":undefined}
     className={done?"vt-done":active?"vt-current":"vt-locked"}>
     {active||reread?<TrailButton className="vt-node" aria-label={reread?`Reler etapa ${item.day}`:`Abrir leitura da etapa ${item.day}`} onClick={reread??onRead}>{face}</TrailButton>:<span className="vt-node">{face}</span>}
     <div className="vt-info">
      <span className="vt-eyebrow">Etapa {item.day} · {done?"Concluída":active?"Atual":"Bloqueada"}</span>
      <h3>{dayTitle(item)}</h3>
      <p>{references(item)}</p>
      {reread&&<button type="button" className="vt-reread" onClick={reread}>Reler capítulos</button>}
      {today&&done&&<p className="vt-notice"><CheckCircle2 size={18} aria-hidden="true"/>{notice}</p>}
     </div>
    </li>;
   })}
  </ol>}
 </section>;
}
