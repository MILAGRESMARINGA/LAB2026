import {useState} from "react";
import {BibleReader} from "./BibleReader";
import type {EditorialChapterStudy as Study} from "../domain/editorial-chapter-studies";

const sections=["Exegese","Idiomas bíblicos","Hermenêutica","Teologia sistemática","Aplicação e revisão"] as const;

export function EditorialChapterStudy({study,chapterId}:{study:Study;chapterId:string}){
 const [section,setSection]=useState<(typeof sections)[number]>(sections[0]);
 const [reading,setReading]=useState(false);
 return <div className="editorial-study">
  <p className="editorial-study-title">{study.title}</p>
  <p>{study.overview}</p>
  <details onToggle={event=>setReading(event.currentTarget.open)}>
   <summary>Ler o capítulo na Bíblia</summary>
   {reading&&<BibleReader chapterId={chapterId}/>}
  </details>
  <div className="editorial-study-tabs" role="group" aria-label="Partes do estudo">
   {sections.map(name=><button type="button" key={name} aria-pressed={section===name} onClick={()=>setSection(name)}>{name}</button>)}
  </div>
  <section className="editorial-study-content" aria-label={section}>
   <h4>{section}</h4>
   {section==="Exegese"&&study.exegesis.map(item=><section key={item.passage}><h5>{item.passage}</h5><p>{item.explanation}</p></section>)}
   {section==="Idiomas bíblicos"&&<dl>{study.language.map(word=><div key={word.form}><dt>{word.form} <small>· {word.reference}</small></dt><dd>{word.meaning}</dd></div>)}</dl>}
   {section==="Hermenêutica"&&study.hermeneutics.map(paragraph=><p key={paragraph}>{paragraph}</p>)}
   {section==="Teologia sistemática"&&study.theology.map(paragraph=><p key={paragraph}>{paragraph}</p>)}
   {section==="Aplicação e revisão"&&<><p>{study.practice}</p><ol>{study.questions.map(question=><li key={question}>{question}</li>)}</ol></>}
  </section>
  <details>
   <summary>Fontes para aprofundar</summary>
   <ul>{study.sources.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul>
  </details>
 </div>;
}
