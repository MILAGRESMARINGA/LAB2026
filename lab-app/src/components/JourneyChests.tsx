import {useEffect,useRef} from "react";
import {Gift,Play} from "lucide-react";
import {CANON} from "../domain/canon";
import type {GameDay} from "../domain/game-plan";
import {getBibleProjectVideos,type BibleProjectResource} from "../domain/bibleproject";

// Only fully confirmed stages count. No local awards or extra write paths.
export function completedBooks(days:ReadonlyArray<GameDay>,completedStages:number){
 const chapters=new Map<string,Set<number>>();
 for(const day of days){
  if(!(day.day<=completedStages))continue;
  for(const {book,chapter} of day.chapters){
   if(!chapters.has(book))chapters.set(book,new Set());
   chapters.get(book)!.add(chapter);
  }
 }
 return CANON.filter(([book,count])=>{
  const seen=chapters.get(book);
  if(!seen||seen.size!==count)return false;
  for(let n=1;n<=count;n++)if(!seen.has(n))return false;
  return true;
 }).map(([book])=>book);
}

type Props={
 days:ReadonlyArray<GameDay>;
 completedStages:number;
 onVideo?:(resource:BibleProjectResource,book:string)=>void;
 onClose:()=>void;
};
export function JourneyChests({days,completedStages,onVideo,onClose}:Props){
 const ref=useRef<HTMLDialogElement>(null);
 const books=completedBooks(days,completedStages);
 useEffect(()=>{
  const dialog=ref.current;
  dialog?.showModal();
  return ()=>dialog?.close();
 },[]);
 return <dialog className="journey-chests" ref={ref} aria-label="Meus baús" onCancel={onClose}>
  <header><Gift aria-hidden="true"/><h2>Meus baús</h2><button type="button" autoFocus onClick={onClose}>Fechar</button></header>
  <p>Conclua todas as etapas de um livro para encontrar aqui o seu panorama. Assistir é opcional.</p>
  <strong>{books.length} de {CANON.length} livros completos</strong>
  {books.map(book=><section key={book}><h3>{book}</h3>
   {onVideo&&getBibleProjectVideos(book).map(resource=>
    <button key={resource.url} type="button" onClick={()=>{onClose();onVideo(resource,book)}}>
     <Play size={18}/>{resource.title}
    </button>)}
  </section>)}
 </dialog>;
}
