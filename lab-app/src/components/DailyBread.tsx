import {useEffect,useState} from "react";
import {BookOpen} from "lucide-react";
import {CANON} from "../domain/canon";
import {bibleReferenceById} from "../domain/bible-navigation";
import {loadDailyBread,type DailyBreadResult} from "../features/daily-bread";
import {DAILY_BREAD_SOURCES,type DailyBread as DailyBreadContent} from "../../supabase/functions/study-generate/daily-bread-schema.mjs";
import {StudyReadingScreen} from "./StudyReadingScreen";
import "./daily-bread.css";

function Study({study,editorial}: {study:DailyBreadContent;editorial?:boolean}) {
 const context=study.literary_context;
 return <article className="study-detail daily-bread-content reader-study-sections" lang="pt-BR">
  <details open>
   <summary>Contexto hermenêutico, exegético e teológico</summary>
   <dl><dt>Autor</dt><dd>{context.author}</dd><dt>Audiência</dt><dd>{context.audience}</dd>
    <dt>Gênero literário</dt><dd>{context.genre}</dd><dt>Contexto literário e histórico</dt><dd>{context.setting}</dd>
    <dt>Estrutura do texto</dt><dd>{study.exegesis.structure}</dd>
    {study.exegesis.terms.map((term,index)=><div key={index}><dt>{term.term}</dt><dd>{term.explanation}</dd></div>)}
    <dt>Significado teológico</dt><dd>{study.theology}</dd>
   </dl>
  </details>
  <details>
   <summary>Fontes e conexões-chave bíblicas</summary>
   <ul>{study.connections.map(ref=><li key={`${ref.book_id}:${ref.chapter}:${ref.start}:${ref.end}`}>
    <strong>{CANON[ref.book_id-1][0]} {ref.chapter}:{ref.start}{ref.end!==ref.start?`–${ref.end}`:""}</strong><p>{ref.explanation}</p>
   </li>)}</ul>
   <h4>Contexto histórico e leituras complementares</h4>
   {study.historical_sources.map((source,index)=>{
    const item=DAILY_BREAD_SOURCES[source.source_id];
    return <div key={index}><p>{source.insight}</p><p>{item.authors}. <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></p></div>;
   })}
  </details>
  <details>
   <summary>Devocional</summary>
   <dl><dt>Reflexão</dt><dd>{study.reflection}</dd><dt>Ponto de tensão</dt><dd>{study.tension}</dd>
    <dt>Aprendizado atual</dt><dd>{study.learning}</dd>
    <dt>Aplicação real</dt><dd><ol>{study.applications.map((item,index)=><li key={index}>{item}</li>)}</ol></dd>
    <dt>Oração</dt><dd>{study.prayer}</dd>
   </dl>
  </details>
  <details>
   <summary>Roteiro para grupo</summary>
   <ol>
    <li>Leiam o capítulo em voz alta. Depois, cada pessoa compartilha uma observação do texto.</li>
    <li><strong>Conversem sobre a tensão da passagem</strong><p>{study.tension}</p>Que versículos deixam essa tensão mais clara?</li>
    <li><strong>Escolham uma prática para a semana</strong><ul>{study.applications.map(item=><li key={item}>{item}</li>)}</ul></li>
   </ol>
   <p>{study.prayer}</p>
  </details>
  <details>
   <summary>Esboço de pregação</summary>
   <dl>
    <dt>Ideia central</dt><dd>{study.theology}</dd>
    <dt>Desenvolvimento a partir do texto</dt><dd>{study.exegesis.structure}</dd>
    <dt>Ponte com os ouvintes</dt><dd>{study.learning}</dd>
    <dt>Convite à prática</dt><dd><ul>{study.applications.map(item=><li key={item}>{item}</li>)}</ul></dd>
   </dl>
  </details>
  <footer>{editorial?"Estudo editorial do LABGAME. Base bíblica":"Estudo preparado com IA a partir da"}  Biblica® Open Nova Bíblia Viva™. Copyright © 2007, 2010 by Biblica, Inc. <a href="/sobre">Atribuição e licença CC BY-SA 4.0</a>.</footer>
 </article>;
}

export function DailyBread({chapterId,onStudyVerses}: {chapterId:string;onStudyVerses?:()=>void}) {
 const reference=bibleReferenceById(chapterId);
 const title=`Pão Diário · ${reference.book} ${reference.chapter}`;
 const [open,setOpen]=useState(false);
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
  <button type="button" className="daily-bread-trigger" onClick={()=>{retry();setOpen(true)}}>
   <BookOpen size={16} aria-hidden="true"/> Estudo do capítulo
  </button>
  <StudyReadingScreen title={title} eyebrow="Estudo do capítulo" backLabel="Voltar à leitura" open={open} onClose={()=>setOpen(false)}>
   {onStudyVerses&&<button type="button" className="reader-study-tool chapter-study-verse-link" onClick={()=>{setOpen(false);onStudyVerses()}}>Estudar versículo por versículo</button>}
   {result?.kind==="ready" ? <Study study={result.study} editorial={result.editorial}/> : error ? <div className="daily-bread-status">
    <p role="alert">{error}</p><button type="button" className="secondary-cta" onClick={retry}>Tentar novamente</button>
   </div> : result?.kind==="sign-in" ? <div className="daily-bread-status">
    <p>Este capítulo ainda não tem um estudo salvo. Entre no LABGAME para preparar o primeiro estudo.</p>
    <a href="/">Entrar no LABGAME</a>
   </div> : <div className="daily-bread-status">
    <p role="status">{result?.kind==="pending"?"O estudo já está sendo preparado. Aguarde alguns instantes e confira.":"Buscando ou preparando o estudo deste capítulo…"}</p>
    <div className="daily-bread-skeleton" aria-hidden="true"><span/><span/><span/></div>
    {result?.kind==="pending"&&<button type="button" className="secondary-cta" onClick={retry}>Conferir novamente</button>}
   </div>}
  </StudyReadingScreen>
 </>;
}
