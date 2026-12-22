import {useEffect,useState} from "react";
import {ArrowRight,BookOpen,LockKeyhole} from "lucide-react";
import type {GameDay} from "../domain/game-plan";
import {FIRST_WEEK_GUIDES,FIRST_WEEK_STUDIES} from "../domain/first-week-studies";
import {historicalReadingFlow} from "./historical-reading-flow";
import {literaryBlockFor} from "../domain/literary-blocks";
import {loadDayStudies,type GeneratedStudy} from "../features/study-generate";
import {HistoricalStudyReward} from "./HistoricalStudyReward";
import {StudyReadingScreen} from "./StudyReadingScreen";
import "./editorial-studies.css";
import "./reader-study-tools.css";

export function DailyJourneyStudy({plan,completedDays,initialDay,onRead,includePublished=false,historical=false,studyRunId,onStudyAward}: {
 plan:readonly GameDay[];
 completedDays:number;
 initialDay?:number|null;
 onRead:()=>void;
 includePublished?:boolean;
 historical?:boolean;
 studyRunId?:string;
 onStudyAward?:()=>void;
}){
 const last=Math.max(0,Math.min(plan.length,completedDays));
 const [selected,setSelected]=useState<number|null>(null);
 const day=selected!==null&&selected<=last?selected:last||1;
 const current=plan[day-1];
 const next=plan[last];
 const [openDay,setOpenDay]=useState(initialDay??null);
 const readingDay=openDay!==null&&openDay>=1&&openDay<=last?openDay:null;
 const unit=readingDay!==null?plan[readingDay-1]:undefined;
 const authored=readingDay!==null&&(!historical||readingDay===1)?FIRST_WEEK_STUDIES[readingDay-1]:undefined;
 const psalm119=historical&&unit?.chapters.length===1&&unit.chapters[0].id==="19:119";
 const blockStudy=historical&&readingDay!==null?historicalReadingFlow(readingDay)?.block:undefined;
 const [published,setPublished]=useState<GeneratedStudy[]|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
  if(readingDay===null||!unit||(!includePublished&&authored))return;
  let active=true;
  void loadDayStudies({journeyDay:readingDay,layer:1,chapterRefs:unit.chapters.map(({id})=>id)},{generateIfMissing:false})
   .then(result=>{if(active)setPublished(result)})
   .catch(()=>{if(active)setError(true)});
  return()=>{active=false};
 },[readingDay,authored,includePublished,unit]);
 const titleFor=(entry:GameDay)=>historical
  ?entry.chapters.length===1&&entry.chapters[0].id==="19:119"?"Salmo 119":historicalReadingFlow(entry.day)?.block.title??"Leitura histórica"
  :FIRST_WEEK_STUDIES[entry.day-1]?.title??(entry.chapters[0]&&literaryBlockFor(entry.chapters[0].book)?.name)??"Leitura diária";
 return <section className="daily-journey-study" aria-labelledby="daily-bread-day">
  <h2 id="daily-bread-day">Estudo da etapa</h2>
  {last>1&&<label className="daily-study-day-picker">Leituras concluídas
   <select value={day} onChange={event=>{
    const choice=Number(event.target.value);
    setSelected(choice===last?null:choice);
   }}>
    {plan.slice(0,last).reverse().map(item=><option value={item.day} key={item.day}>Dia {item.day} · {titleFor(item)}</option>)}
   </select>
  </label>}
  {current&&<article className="daily-study-card">
   <span className="daily-study-icon">{last>0?<BookOpen aria-hidden="true"/>:<LockKeyhole aria-hidden="true"/>}</span>
   <div><p className="daily-study-kicker">Dia {day} · {last>0?"Leitura concluída":"Leitura pendente"}</p><h3>{titleFor(current)}</h3>
    <p>{current.chapters.map(ch=>ch.book+" "+ch.chapter).join(" · ")}</p></div>
   {last>0?<button type="button" className="primary-cta" onClick={()=>{setPublished(null);setError(false);setOpenDay(day)}}>Abrir estudo da etapa <ArrowRight size={18} aria-hidden="true"/></button>:
    <div><p>Confirme a leitura do dia para liberar o estudo da etapa.</p><button type="button" className="secondary-cta" onClick={onRead}>Ir para a Jornada</button></div>}
   {last>0&&next&&<p className="daily-study-next"><LockKeyhole size={16} aria-hidden="true"/> Dia {next.day} libera após confirmar toda a leitura.</p>}
  </article>}
  {unit&&<StudyReadingScreen key={unit.day} title={titleFor(unit)} eyebrow={`Estudo da etapa · Dia ${unit.day}`} open onClose={()=>setOpenDay(null)}>
   {psalm119&&<article className="study-detail editorial-study" aria-label="Estudo guiado do Salmo 119">
    <h3>Salmo 119 · A Palavra amada em meio à aflição</h3>
    <p>O poema reúne 22 estrofes, uma para cada letra do alfabeto hebraico. Ao longo delas, o salmista alterna declarações de amor pela instrução de Deus com pedidos de ajuda. A confiança na Palavra não apaga a aflição; dá ao salmista palavras para orar dentro dela.</p>
    <section><h4>Para refletir sobre a leitura de hoje</h4><p>Compare Salmo 119:97 com 119:105–107. O que muda quando quem ama e medita na Palavra também reconhece que está aflito e precisa de socorro?</p></section>
    <section><h4>Exercício de leitura</h4><p>Releia Salmo 119:105–114. Escolha um verso de confiança e um pedido de ajuda. Em suas próprias palavras, transforme os dois numa oração para uma situação concreta da sua semana.</p></section>
   </article>}
   {blockStudy&&!psalm119&&<article className="study-detail editorial-study" aria-label="Estudo guiado do bloco">
    <h3>Estudo guiado · Bloco {blockStudy.id}</h3>
    <p>{unit.chapters.map(ch=>ch.book+" "+ch.chapter).join(" · ")}</p>
    <section><h4>Para refletir sobre o bloco</h4><p>{blockStudy.study[0]}</p></section>
    <section><h4>Exercício para aprofundar o bloco</h4><p>{blockStudy.study[1]}</p></section>
   </article>}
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
    !published.length?(!authored&&<p role="status">{blockStudy?"Ainda não há estudo temático complementar publicado para esta etapa.":"O estudo temático deste dia ainda está em preparação."}</p>):
    <div className="reader-study-sections">{published.map(({study_key,title,content})=><details key={study_key} open={published.length===1}>
     <summary>{title}</summary><p>{content.summary}</p><h3>Contexto</h3><p>{content.context}</p>
     <h3>Exegese</h3><p>{content.exegesis}</p>
     {content.theological_connection&&<><h3>Conexão bíblica</h3><p>{content.theological_connection}</p></>}
     <h3>Teologia · perspectiva pentecostal arminiana</h3><p>{content.pentecostal_arminian_lens}</p>
     <h3>Aplicação</h3><p>{content.application}</p>
     <h3>Reflexão</h3><ol>{content.reflection_questions.map(question=><li key={question}>{question}</li>)}</ol>
     <h3>Oração</h3><p>{content.prayer}</p>
     {historical&&studyRunId&&onStudyAward&&<HistoricalStudyReward key={studyRunId+":"+study_key} runId={studyRunId} studyKey={study_key} onRecorded={onStudyAward}/>}
    </details>)}</div>)}
  </StudyReadingScreen>}
 </section>;
}
