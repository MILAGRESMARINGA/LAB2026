import {useLayoutEffect,useRef,type ReactNode} from "react";
import {FormationSourceNotes} from "./FormationSourceNotes";
import {lessonSections} from "../domain/discipleship-lessons";

// The curriculum uses a small editorial subset: plain text, links with HTTPS,
// emphasis, paragraphs, lists and quotes. Render React nodes, never raw HTML.
const inlinePattern=/(\[[^\]\n]+\]\(https:\/\/[^\s)]+\)|\*\*[^\n]+?\*\*|\*[^*\n]+\*)/g;
function inline(text:string):ReactNode[]{
 return text.split(inlinePattern).filter(Boolean).map((part,i)=>{
  const link=/^\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part);
  if(link)return <a key={i} href={link[2]} target="_blank" rel="noreferrer">{inline(link[1])}</a>;
  if(part.startsWith("**")&&part.endsWith("**"))return <strong key={i}>{inline(part.slice(2,-2))}</strong>;
  if(part.startsWith("*")&&part.endsWith("*"))return <em key={i}>{part.slice(1,-1)}</em>;
  return part;
 });
}
function block(text:string){
 const lines=text.split("\n");
 if(lines.every(line=>/^>\s/.test(line)))return <blockquote>{inline(lines.map(line=>line.replace(/^>\s+/,"")).join(" "))}</blockquote>;
 if(lines.every(line=>/^\d+\.\s/.test(line)))return <ol>{lines.map((line,i)=><li key={i}>{inline(line.replace(/^\d+\.\s+/,""))}</li>)}</ol>;
 if(lines.every(line=>/^-\s/.test(line)))return <ul>{lines.map((line,i)=><li key={i}>{inline(line.replace(/^-\s+/,""))}</li>)}</ul>;
 return <p>{inline(lines.join(" "))}</p>;
}
export function FormationLessonText({markdown,lessonId,position,total,onPrevious,onNext}:{markdown:string;lessonId?:string;position:number;total:number;onPrevious?:()=>void;onNext?:()=>void}){
 const root=useRef<HTMLElement>(null);
 useLayoutEffect(()=>{
  const dialog=root.current?.closest("dialog");
  // The native dialog may still be opening on the first render; subsequent
  // lessons share it and return to its heading without changing the background.
  if(dialog?.open){dialog.scrollTop=0;root.current?.querySelector<HTMLElement>(".formation-lesson-position")?.focus({preventScroll:true});}
 },[markdown]);
 return <article ref={root} className="formation-lesson-text">
  <p className="formation-lesson-position" tabIndex={-1}>Encontro {position} de {total}</p>
  {lessonSections(markdown).map(section=><section key={section.heading}>
   <h3>{section.heading}</h3>{section.blocks.map((value,i)=><div key={i}>{block(value)}</div>)}
  </section>)}
  {lessonId&&<FormationSourceNotes lessonId={lessonId}/>}
  <nav className="formation-lesson-nav" aria-label="Navegação entre encontros">
   {onPrevious&&<button type="button" className="secondary-cta" onClick={onPrevious}>Estudo anterior</button>}
   {onNext&&<button type="button" className="primary-cta" onClick={onNext}>Próximo estudo</button>}
   {!onNext&&<p>Você chegou ao último encontro da trilha.</p>}
  </nav>
 </article>;
}
