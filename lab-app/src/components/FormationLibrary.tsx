import {useState} from "react";
import {BookOpen,GraduationCap,HeartHandshake,Layers} from "lucide-react";
import {CHRISTIAN_LIFE_LESSONS} from "../domain/christian-life-lessons";
import {CHRISTIAN_FORMATION} from "../domain/christian-formation";
import {DISCIPLESHIP_LESSONS} from "../domain/discipleship-lessons";
import {SYSTEMATIC_THEOLOGY_LESSONS} from "../domain/systematic-theology-lessons";
import {StudyReadingScreen} from "./StudyReadingScreen";
import {FormationLessonText} from "./FormationLessonText";

export function FormationLibrary(){
 const [trackId,setTrackId]=useState<string>(CHRISTIAN_FORMATION[0].id);
 const [lessonId,setLessonId]=useState<string|null>(null);
 const selected=CHRISTIAN_FORMATION.find(t=>t.id===trackId)??CHRISTIAN_FORMATION[0];
 const index=selected.lessons.findIndex(l=>l.id===lessonId);
 const lesson=selected.lessons[index];
 const texts={discipulado:DISCIPLESHIP_LESSONS,teologia:SYSTEMATIC_THEOLOGY_LESSONS,vida:CHRISTIAN_LIFE_LESSONS}[selected.id];
 const markdown=lesson?texts?.[lesson.id]:undefined;
 const complete=selected.lessons.every(item=>Boolean(texts?.[item.id]));
 const icons={discipulado:HeartHandshake,teologia:GraduationCap,vida:Layers} as const;
 return <section className="lab-formation" aria-label="Formação cristã contínua">
  <div className="lab-formation-intro"><span className="eyebrow">APRENDER · PRATICAR · CONTINUAR</span>
   <h2>Trilhas de formação cristã</h2>
   <p>Discipulado, fundamentos teológicos e aplicações da Palavra para o cotidiano. Os estudos são livres e não alteram a pontuação da leitura anual.</p>
  </div>
  <div className="lab-formation-tracks" role="group" aria-label="Escolha a trilha de formação">
   {CHRISTIAN_FORMATION.map(track=>{
    const Icon=icons[track.id];
    return <button type="button" key={track.id} aria-pressed={track.id===selected.id} className={track.id===selected.id?"active":""} onClick={()=>{setTrackId(track.id);setLessonId(null)}}>
     <Icon size={23} aria-hidden="true"/><strong>{track.title}</strong><small>{track.lessons.length} encontros</small>
    </button>;
   })}
  </div>
  <div className="lab-formation-detail" aria-live="polite">
   <span className="eyebrow">{selected.audience}</span>
   <h3>{selected.title}</h3>
   <p>{selected.intro}</p>
   <ol>{selected.lessons.map((item,i)=><li key={item.id}>
    <span className="lab-formation-number" aria-hidden="true">{String(i+1).padStart(2,"0")}</span>
    <button className="secondary-cta" type="button" onClick={()=>setLessonId(item.id)}>{item.title} · Abrir estudo</button>
   </li>)}</ol>
  </div>
  {lesson&&<StudyReadingScreen title={lesson.title} open onClose={()=>setLessonId(null)}>
   {markdown?<FormationLessonText markdown={markdown} position={index+1} total={selected.lessons.length}
    onPrevious={index>0?()=>setLessonId(selected.lessons[index-1].id):undefined}
    onNext={index<selected.lessons.length-1?()=>setLessonId(selected.lessons[index+1].id):undefined}/>
    :<><p>{lesson.summary}</p><div className="lab-formation-refs">{lesson.references.map(ref=><span key={ref}><BookOpen size={12} aria-hidden="true"/>{ref}</span>)}</div><p>Leia as referências, observe o contexto e reflita sobre como aplicar o ensino à sua vida.</p></>}
  </StudyReadingScreen>}
  {!complete&&<p className="lab-formation-footnote">Roteiro inicial de estudo, não uma exegese concluída. Cada lição aprofundada será publicada após revisão teológica e pastoral; nenhum dom espiritual é concedido por pontos ou etapas.</p>}
 </section>;
}
