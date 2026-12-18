import {useEffect,useState} from "react";
import {ArrowRight,BookOpen,LockKeyhole} from "lucide-react";
import type {GameDay} from "../domain/game-plan";
import {FIRST_WEEK_GUIDES,FIRST_WEEK_STUDIES} from "../domain/first-week-studies";
import {literaryBlockFor} from "../domain/literary-blocks";
import {loadDayStudies,type GeneratedStudy} from "../features/study-generate";
import {StudyReadingScreen} from "./StudyReadingScreen";
import "./editorial-studies.css";
import "./reader-study-tools.css";

export function DailyJourneyStudy({plan,completedDays,currentDay,initialDay,onRead,includePublished=false}: {
 plan:readonly GameDay[];
 completedDays:number;
 currentDay:number;
 initialDay?:number|null;
 onRead:()=>void;
 includePublished?:boolean;
}){
 const last=Math.min(plan.length,completedDays);
 const latest=Math.min(plan.length,Math.max(last,currentDay));
 const [selected,setSelected]=useState<number|null>(initialDay??null);
 const day=selected!==null&&selected<=last?selected:latest;
 const unit=plan[day-1];
 const ready=!!unit&&day<=last;
 const authored=FIRST_WEEK_STUDIES[day-1];
 const title=authored?.title??(unit?.chapters[0]&&literaryBlockFor(unit.chapters[0].book)?.name)??"Leitura diária";
 const [open,setOpen]=useState(false);
 const [published,setPublished]=useState<GeneratedStudy[]|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
  if(!open||!ready||!unit||(!includePublished&&authored))return;
  let active=true;
  void loadDayStudies({journeyDay:day,layer:1,chapterRefs:unit.chapters.map(({id})=>id)},{generateIfMissing:false})
   .then(result=>{if(active)setPublished(result)})
   .catch(()=>{if(active)setError(true)});
  return()=>{active=false};
 },[open,ready,authored,includePublished,unit,day]);
 return <div className="daily-journey-study">
  {last>0&&latest>1&&<label className="daily-study-day-picker">Dia da Jornada
   <select value={day} onChange={event=>{setSelected(Number(event.target.value));setOpen(false)}}>
    {latest>last&&<option value={latest}>Dia {latest} · leitura pendente</option>}
    {plan.slice(0,last).reverse().map(item=><option value={item.day} key={item.day}>Dia {item.day} · {FIRST_WEEK_STUDIES[item.day-1]?.title??item.chapters[0]?.book}</option>)}
   </select>
  </label>}
  <article className="daily-study-card">
   <span className="daily-study-icon">{ready?<BookOpen aria-hidden="true"/>:<LockKeyhole aria-hidden="true"/>}</span>
   <div><p className="daily-study-kicker">Estudo do dia {day}</p><h2>{title}</h2>
    <p>{unit?.chapters.map(ch=>ch.book+" "+ch.chapter).join(" · ")}</p></div>
   {ready?<button type="button" className="primary-cta" onClick={()=>{setPublished(null);setError(false);setOpen(true)}}>Abrir estudo do dia <ArrowRight size={18} aria-hidden="true"/></button>:
    <div><p>Confirme a leitura do dia para liberar o estudo.</p><button type="button" className="secondary-cta" onClick={onRead}>Ir para a Jornada</button></div>}
  </article>
  <StudyReadingScreen title={title} eyebrow={`Estudo do dia ${day}`} open={open&&ready} onClose={()=>setOpen(false)}>
   {authored&&<article className="study-detail editorial-study">
    <p>{authored.focus}</p>
    <section><h3>Observe as leituras</h3><dl>{unit?.chapters.map(chapter=>{
     const guide=FIRST_WEEK_GUIDES[chapter.id];
     return guide&&<div key={chapter.id}><dt>{guide.reference}</dt><dd>{guide.observation}</dd></div>;
    })}</dl></section>
    <section><h3>Entenda o tema</h3><p>{authored.interpretation}</p></section>
    <section><h3>Pratique hoje</h3><p>{authored.practice}</p></section>
    <section><h3>Reflita</h3><ol>{authored.questions.map(question=><li key={question}>{question}</li>)}</ol></section>
    <section><h3>Ore</h3><p>{authored.prayer}</p></section>
   </article>}
   {(!authored||includePublished)&&(error?<p role="alert">Não foi possível carregar o estudo. Feche esta janela e tente novamente.</p>:
    !published?<p role="status">Consultando os estudos publicados…</p>:
    !published.length?(!authored&&<p role="status">O estudo temático deste dia ainda está em preparação.</p>):
    <div className="reader-study-sections">{published.map(({study_key,title,content})=><details key={study_key} open={published.length===1}>
     <summary>{title}</summary><p>{content.summary}</p><h3>Contexto</h3><p>{content.context}</p>
     <h3>Exegese</h3><p>{content.exegesis}</p>
     {content.theological_connection&&<><h3>Conexão bíblica</h3><p>{content.theological_connection}</p></>}
     <h3>Teologia · perspectiva pentecostal arminiana</h3><p>{content.pentecostal_arminian_lens}</p>
     <h3>Aplicação</h3><p>{content.application}</p>
     <h3>Reflexão</h3><ol>{content.reflection_questions.map(question=><li key={question}>{question}</li>)}</ol>
     <h3>Oração</h3><p>{content.prayer}</p>
    </details>)}</div>)}
  </StudyReadingScreen>
 </div>;
}
