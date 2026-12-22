import {useEffect,useState} from "react";
import {BookOpen} from "lucide-react";
import {CANON} from "../domain/canon";
import {bibleReferenceById} from "../domain/bible-navigation";
import {loadDailyBread,type DailyBreadResult} from "../features/daily-bread";
import {DAILY_BREAD_SOURCES,type ChapterExposition,type DailyBread as DailyBreadContent,type VerseComment} from "../../supabase/functions/study-generate/daily-bread-schema.mjs";
import {StudyReadingScreen} from "./StudyReadingScreen";
import "./daily-bread.css";

const modes=[
 {key:"exposition",label:"Exposição"},
 {key:"devotional",label:"Devocional"},
 {key:"group",label:"Roteiro para GC"},
 {key:"sermon",label:"Esboço de pregação"},
] as const;
type Mode=typeof modes[number]["key"];

export function ExegeticalComment({comment}:{comment:VerseComment}){
 return <dl className="exposition-comment">
  <dt>Observação textual</dt><dd>{comment.observation}</dd>
  <dt>Interpretação no contexto</dt><dd>{comment.interpretation}</dd>
  <dt>Limites da leitura</dt><dd>{comment.limit}</dd>
 </dl>;
}

function VerseGuide({exposition}:{exposition:ChapterExposition}){
 const [verse,setVerse]=useState(exposition.comments[0].verse);
 const selected=exposition.comments.find(comment=>comment.verse===verse)??exposition.comments[0];
 return <details>
  <summary>Exegese versículo por versículo</summary>
  <label className="exposition-verse-select">Versículo
   <select value={selected.verse} onChange={event=>setVerse(Number(event.target.value))}>
    {exposition.comments.map(comment=><option key={comment.verse} value={comment.verse}>{comment.verse}</option>)}
   </select>
  </label>
  <ExegeticalComment comment={selected}/>
 </details>;
}

function Devotional({study}:{study:DailyBreadContent}){
 return <dl><dt>Reflexão</dt><dd>{study.reflection}</dd><dt>Ponto de tensão</dt><dd>{study.tension}</dd>
  <dt>Aprendizado atual</dt><dd>{study.learning}</dd>
  <dt>Aplicação real</dt><dd><ol>{study.applications.map(item=><li key={item}>{item}</li>)}</ol></dd>
  <dt>Oração</dt><dd>{study.prayer}</dd>
 </dl>;
}

function Study({study,editorial,mode}:{study:DailyBreadContent;editorial?:boolean;mode:Mode}){
 const context=study.literary_context;
 const exposition=study.exposition;
 const applications=<ul>{study.applications.map(item=><li key={item}>{item}</li>)}</ul>;
 return <article className="study-detail daily-bread-content reader-study-sections" lang="pt-BR">
  {mode==="exposition"&&<>
   {exposition?<section className="exposition-opening"><h3>Mensagem central</h3><p>{exposition.thesis}</p><h3>Resumo do capítulo</h3><p>{exposition.summary}</p></section>:
    <p className="exposition-opening">Estudo introdutório de capítulo</p>}
   <details open>
    <summary>Contexto hermenêutico, exegético e teológico</summary>
    <dl><dt>Autor</dt><dd>{context.author}</dd><dt>Audiência</dt><dd>{context.audience}</dd>
     <dt>Gênero literário</dt><dd>{context.genre}</dd><dt>Contexto literário e histórico</dt><dd>{context.setting}</dd>
     {exposition&&<><dt>Como ler este texto</dt><dd>{exposition.reading_method}</dd></>}
     <dt>Estrutura do texto</dt><dd>{study.exegesis.structure}</dd>
    </dl>
   </details>
   {exposition&&<details>
    <summary>Exposição por trechos</summary>
    {exposition.movements.map(item=><section key={item.start}><h3>{item.title} · v. {item.start}{item.end!==item.start?`–${item.end}`:""}</h3><p>{item.explanation}</p></section>)}
   </details>}
   {exposition&&<VerseGuide key={exposition.chapter_id} exposition={exposition}/>}
   <details>
    <summary>Termos e análise linguística</summary>
    <dl>{study.exegesis.terms.map(term=><div key={term.term}><dt>{term.term}</dt><dd>{term.explanation}</dd></div>)}</dl>
   </details>
   <details>
    <summary>Teologia bíblica e doutrinas</summary>
    <h3>Significado teológico</h3><p>{study.theology}</p>
    {exposition&&<>
     <h3>Lugar na história bíblica</h3><p>{exposition.biblical_theology}</p>
     <h3>O que aprendemos sobre Deus e sobre nós</h3>
     <ul>{exposition.observations.map(item=><li key={item.insight}>v. {item.verse} · {item.insight}</li>)}</ul>
     <h3>Doutrinas presentes</h3>
     <dl>{exposition.doctrines.map(item=><div key={item.title}>
      <dt>{item.title} · v. {item.verse}</dt><dd>{item.teaching}</dd><dd><strong>Limite da passagem</strong> {item.limit}</dd>
     </div>)}</dl>
     <h3>Cuidados de interpretação</h3><p>{exposition.interpretive_care}</p>
    </>}
   </details>
   <details>
    <summary>Fontes e conexões-chave bíblicas</summary>
    <ul>{study.connections.map(ref=><li key={`${ref.book_id}:${ref.chapter}:${ref.start}:${ref.end}`}>
     <strong>{CANON[ref.book_id-1][0]} {ref.chapter}:{ref.start}{ref.end!==ref.start?`–${ref.end}`:""}</strong><p>{ref.explanation}</p>
    </li>)}</ul>
    <h3>Fontes e leituras complementares</h3>
    {study.historical_sources.map(source=>{
     const item=DAILY_BREAD_SOURCES[source.source_id];
     return <div key={source.source_id}><p>{source.insight}</p><p>{item.authors}. <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></p></div>;
    })}
   </details>
   <details><summary>Devocional e aplicação</summary><Devotional study={study}/></details>
   {exposition&&<details>
    <summary>Revisão do estudo</summary><ol>{exposition.questions.map(question=><li key={question}>{question}</li>)}</ol>
    <h3>Aprenda a estudar</h3><p>{exposition.exercise}</p>
   </details>}
  </>}
  {mode==="devotional"&&<section><h3>Devocional</h3><Devotional study={study}/></section>}
  {mode==="group"&&<section><h3>Roteiro para grupo</h3>
   <p>Leiam o capítulo e descrevam o que cada pessoa observou antes de propor uma aplicação.</p>
   <h4>Conversem sobre a tensão da passagem</h4><p>{study.tension}</p>
   {exposition&&<ol>{exposition.questions.map(question=><li key={question}>{question}</li>)}</ol>}
   <h4>Escolham uma prática para a semana</h4>{applications}<h4>Oração</h4><p>{study.prayer}</p>
  </section>}
  {mode==="sermon"&&<section><h3>Esboço de pregação</h3>
   <h4>Ideia central</h4><p>{exposition?.thesis??study.theology}</p>
   <h4>Desenvolvimento a partir do texto</h4>
   {exposition?<ol>{exposition.movements.map(item=><li key={item.start}><strong>{item.title} · v. {item.start}{item.end===item.start?"":`–${item.end}`}</strong><p>{item.explanation}</p></li>)}</ol>:<p>{study.exegesis.structure}</p>}
   <h4>Ponte com os ouvintes</h4><p>{study.learning}</p><h4>Convite à prática</h4>{applications}
  </section>}
  <footer>{editorial?"Estudo editorial do LABGAME. Base bíblica":"Estudo gerado por IA, com verificação automática. Base bíblica"} Biblica® Open Nova Bíblia Viva™. Copyright © 2007, 2010 by Biblica, Inc. <a href="/sobre">Atribuição e licença CC BY-SA 4.0</a>.</footer>
 </article>;
}

export function DailyBread({chapterId,compact=false,onStudyVerses}: {chapterId:string;compact?:boolean;onStudyVerses?:()=>void}){
 const reference=bibleReferenceById(chapterId);
 const title=`Pão Diário · ${reference.book} ${reference.chapter}`;
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState<Mode>("exposition");
 const [attempt,setAttempt]=useState(0);
 const [result,setResult]=useState<DailyBreadResult|null>(null);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!open)return;
  const controller=new AbortController();
  const {signal}=controller;
  void loadDailyBread(chapterId,signal).then(value=>{
   if(!signal.aborted)setResult(value);
  }).catch(reason=>{
   if(!signal.aborted)setError(reason instanceof Error?reason.message:"Não foi possível preparar o estudo.");
  });
  return()=>controller.abort();
 },[chapterId,open,attempt]);
 function retry(){
  setResult(null);
  setError("");
  setAttempt(previous=>previous+1);
 }
 return <>
  <button type="button" className="daily-bread-trigger" aria-label="Pão Diário do capítulo" onClick={()=>{retry();setMode("exposition");setOpen(true)}}>
   <BookOpen size={16} aria-hidden="true"/> {compact?"Pão Diário":"Pão Diário do capítulo"}
  </button>
  <StudyReadingScreen title={title} eyebrow="Estudo do capítulo" backLabel="Voltar à leitura" open={open} onClose={()=>setOpen(false)}>
   {onStudyVerses&&<button type="button" className="reader-study-tool chapter-study-verse-link" onClick={()=>{setOpen(false);onStudyVerses()}}>Abrir exegese no texto bíblico</button>}
   {result?.kind==="ready"?<>
    <div className="reader-study-tabs exposition-modes" role="group" aria-label="Modo de aprofundamento">
     {modes.map(item=><button key={item.key} type="button" aria-pressed={item.key===mode} onClick={()=>setMode(item.key)}>{item.label}</button>)}
    </div>
    <Study study={result.study} editorial={result.editorial} mode={mode}/>
   </>:error?<div className="daily-bread-status">
    <p role="alert">{error}</p><button type="button" className="secondary-cta" onClick={retry}>Tentar novamente</button>
   </div>:result?.kind==="sign-in"?<div className="daily-bread-status">
    <p>Entre no LABGAME para acessar o estudo liberado na sua Jornada.</p><a href="/">Entrar no LABGAME</a>
   </div>:result?.kind==="provider-unavailable"?<div className="daily-bread-status">
    <p role="status">O estudo deste capítulo está em preparação. A geração automática está indisponível neste momento.</p>
   </div>:<div className="daily-bread-status">
    <p role="status">{result?.kind==="pending"?"O estudo já está sendo preparado. Aguarde alguns instantes e confira.":"Buscando ou preparando o estudo deste capítulo…"}</p>
    <div className="daily-bread-skeleton" aria-hidden="true"><span/><span/><span/></div>
    {result?.kind==="pending"&&<button type="button" className="secondary-cta" onClick={retry}>Conferir novamente</button>}
   </div>}
  </StudyReadingScreen>
 </>;
}
