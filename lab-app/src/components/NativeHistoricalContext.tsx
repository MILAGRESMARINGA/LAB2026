import {useId,useRef,useState} from "react";
import {BookOpen,Info,X} from "lucide-react";
import {contextsForStage,historicalChapters,historicalPlan} from "../domain/historical-plan";
import {BiblicalCulturalContext} from "./BiblicalCulturalContext";
import {historicalBlocks,historicalReadingFlow} from "./historical-reading-flow";
import "./historical-context-dialog.css";

export function NativeHistoricalContext({day}:{day?:number}){
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const title=useId();
 const chooser=useId();
 const culturalChooser=useId();
 const [culturalChapter,setCulturalChapter]=useState("");
 const [selected,setSelected]=useState(1);
 const flow=day===undefined?undefined:historicalReadingFlow(day);
 const stage=flow&&day!==undefined?historicalPlan[day-1]:undefined;
 const block=flow?.block??historicalBlocks[selected-1]??historicalBlocks[0];
 const milestones=stage?contextsForStage(stage):[];
 const stageChapters=stage?historicalChapters(stage):[];
 const culturalId=stageChapters.find(ch=>ch.id===culturalChapter)?.id??stageChapters[0]?.id;
 return <>
  <button type="button" className="historical-context-trigger" ref={trigger} aria-haspopup="dialog"
   onClick={()=>dialog.current?.showModal()}>
   {flow?<><Info size={18} aria-hidden="true"/> Guia do bloco</>:<><BookOpen size={18} aria-hidden="true"/> O Fio da História</>}
  </button>
  <dialog className="historical-context-dialog" ref={dialog} aria-labelledby={title}
   onClose={()=>trigger.current?.focus({preventScroll:true})}>
   <header>
    <p className="eyebrow">O Fio da História · Bloco {block.id} de {historicalBlocks.length}</p>
    <button type="button" className="historical-context-x" aria-label="Fechar guia" autoFocus
     onClick={()=>dialog.current?.close()}><X size={20} aria-hidden="true"/></button>
   </header>
   {!flow&&<div className="historical-block-select">
    <label htmlFor={chooser}>Escolher bloco da Jornada Histórica</label>
    <select id={chooser} value={selected} onChange={event=>setSelected(Number(event.target.value))}>
     {historicalBlocks.map(phase=><option key={phase.id} value={phase.id}>{phase.id}. {phase.title}</option>)}
    </select>
   </div>}
   <h2 id={title}>{block.title}</h2>
   <p className="historical-block-range">Etapas {block.first}–{block.last}</p>
   {flow&&stage&&<section className="historical-day-context" aria-label="Contexto da etapa atual">
    <p className="eyebrow">Etapa {day} · {historicalChapters(stage).map(ch=>ch.book+" "+ch.chapter).join(" · ")}</p>
    <h3>Onde estamos?</h3><p>{flow.context}</p>
    <h3>{flow.relation==="single"?"Por que ler sozinho?":"Como estas leituras se conectam?"}</h3><p>{flow.connection}</p>
    {milestones.map(note=><details key={note.chapterId} className="historical-block-details">
     <summary>{note.label}</summary><p>{note.body}</p>
    </details>)}
   </section>}
   <details className="historical-block-details" open={!flow||undefined}>
    <summary>O caminho deste bloco</summary>
    <p>{block.body}</p>
    <p>{block.bridge}</p>
    {!flow&&<><p className="historical-guide-note">Datas de referência para início em 1º de janeiro de 2027.</p>
      <ul>{block.marks.map(mark=><li key={mark}>{mark}</li>)}</ul></>}
   </details>
   {culturalId&&<details className="historical-block-details historical-culture">
    <summary>Contexto cultural dos capítulos</summary>
    <div className="historical-block-select">
     <label htmlFor={culturalChooser}>Capítulo da etapa</label>
     <select id={culturalChooser} value={culturalId} onChange={event=>setCulturalChapter(event.target.value)}>
      {stageChapters.map(ch=><option key={ch.id} value={ch.id}>{ch.book} {ch.chapter}</option>)}
     </select>
    </div>
    <BiblicalCulturalContext key={culturalId} chapterId={culturalId}/>
   </details>}
   <button type="button" className="secondary-cta historical-context-back" onClick={()=>dialog.current?.close()}>Voltar à leitura de hoje</button>
  </dialog>
 </>;
}
