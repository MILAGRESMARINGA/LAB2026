import {useState} from "react";
import {BookOpen,CheckCircle2,Trophy} from "lucide-react";
import type {GameDay} from "../domain/game-plan";

export function FirstConquestDemo({day,onFinish}:{day:GameDay;onFinish:()=>void}){
 const [confirmed,setConfirmed]=useState(0);
 const chapter=day.chapters[confirmed];
 return <section className="game-panel lesson-feedback" aria-label="Primeira conquista simulada">
  {chapter?<><BookOpen aria-hidden="true"/><h1>Experimente a primeira etapa</h1>
   <p role="status">{confirmed} de {day.chapters.length} capítulos confirmados</p>
   <h2>{chapter.book} {chapter.chapter}</h2>
   <p>Na sua jornada, você confirma cada capítulo depois de ler. Experimente o gesto nesta prévia.</p>
   <button type="button" className="primary-cta" onClick={()=>setConfirmed(n=>Math.min(n+1,day.chapters.length))}>Simular confirmação</button>
  </>:<><Trophy aria-hidden="true" size={42}/><h1>Primeira conquista!</h1>
   <p role="status"><CheckCircle2 aria-hidden="true"/> Primeira etapa concluída na simulação.</p>
   <p>Sua jornada começa em Gênesis 1. Você pode ler sozinho e escolher o ranking individual depois.</p>
   <button type="button" className="primary-cta" onClick={onFinish}>Começar minha leitura</button>
   <button type="button" className="subtle-button" onClick={()=>setConfirmed(0)}>Repetir a simulação</button>
  </>}
 </section>;
}
