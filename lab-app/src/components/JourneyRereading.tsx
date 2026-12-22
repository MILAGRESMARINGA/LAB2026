import {useEffect,useId,useRef,useState} from "react";
import {ArrowLeft} from "lucide-react";
import type {Chapter} from "../domain/canon";
import {BibleReader} from "./BibleReader";
import "./journey-rereading.css";

type Props={day:number;chapters:readonly Chapter[];onClose:()=>void};

export function JourneyRereading({day,chapters,onClose}:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 const chapterSelect=useId();
 const [chapterId,setChapterId]=useState(chapters[0]?.id);
 const selected=chapters.find(chapter=>chapter.id===chapterId)??chapters[0];

 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  const previous=document.activeElement as HTMLElement|null;
  element.showModal();
  return()=>{
   element.close();
   if(previous?.isConnected)previous.focus({preventScroll:true});
  };
 },[]);

 return <dialog ref={dialog} className="journey-rereading" aria-label={`Reler etapa ${day}`}
  onCancel={event=>{event.preventDefault();onClose()}}>
  <header className="journey-rereading-header">
   <button type="button" className="secondary-cta" autoFocus onClick={onClose}><ArrowLeft size={18}/> Voltar à jornada</button>
   <div className="journey-rereading-context">
    <h2>Reler etapa {day}</h2>
    <p>Releitura livre, sem XP ou avanço na Jornada.</p>
   </div>
   {chapters.length>1&&<div className="journey-rereading-choice">
    <label htmlFor={chapterSelect}>Capítulo</label>
    <select id={chapterSelect} value={selected?.id} onChange={event=>setChapterId(event.target.value)}>
     {chapters.map(chapter=><option key={chapter.id} value={chapter.id}>{chapter.book} {chapter.chapter}</option>)}
    </select>
   </div>}
  </header>
  {selected&&<div className="journey-rereading-text">
   <BibleReader key={selected.id} chapterId={selected.id} journeyMode/>
  </div>}
 </dialog>;
}
