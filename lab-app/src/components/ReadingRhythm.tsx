import {useEffect,useState} from "react";
import {CalendarDays,Check,Flame} from "lucide-react";
import {supabase} from "../lib/supabase";
import "./reading-rhythm.css";

type Day={date:string;state:"done"|"today"|"future"|"missed"};
type Rhythm={daily:number;best:number;weekly:number;calendar:Day[]};
const labels=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"];
const status={done:"leitura concluída",today:"leitura disponível hoje",future:"dia futuro",missed:"sem leitura concluída"};

export function ReadingRhythm(){
 const [reading,setReading]=useState<Rhythm|null>(null);
 const [failed,setFailed]=useState(false);
 const [revision,reload]=useState(0);

 useEffect(()=>{
  let current=true;
  if(!supabase){setFailed(true);return;}
  setFailed(false);
  void Promise.resolve(supabase.rpc("lab_reading_rhythm")).then(({data,error})=>{
   if(!current)return;
   if(error||!data||!Array.isArray(data.calendar)||data.calendar.length!==7) setFailed(true);
   else setReading(data as Rhythm);
  }).catch(()=>{if(current)setFailed(true)});
  return()=>{current=false;};
 },[revision]);

 const append=(count:number,singular:string,plural:string)=>count+" "+(count===1?singular:plural);
 return <section className="reading-rhythm" aria-labelledby="reading-rhythm-title">
  <h2 id="reading-rhythm-title">Meu ritmo de leitura</h2>
  {failed?<div><p role="status">Não foi possível abrir sua sequência.</p><button type="button" onClick={()=>reload(n=>n+1)}>Tentar novamente</button></div>:
   !reading?<p role="status">Carregando sua semana…</p>:<>
    <div className="reading-rhythm-totals">
     <div><Flame aria-hidden="true"/><strong>{append(reading.daily,"dia seguido","dias seguidos")}</strong><small>Recorde de {append(reading.best,"dia","dias")}</small></div>
     <div><CalendarDays aria-hidden="true"/><strong>{append(reading.weekly,"semana seguida","semanas seguidas")}</strong><small>Uma leitura concluída já conta para a semana.</small></div>
    </div>
    <ol className="reading-rhythm-week" aria-label="Leituras desta semana">
     {reading.calendar.map((day,index)=><li key={day.date} data-status={day.state}>
      <span aria-hidden="true">{labels[index]}</span>
      <span className="reading-rhythm-day" aria-hidden="true">{day.state==="done"?<Check size={17}/>:day.date.slice(-2)}</span>
      <span className="reading-rhythm-sr">{labels[index]} {day.date.slice(-2)}: {status[day.state]}</span>
     </li>)}
    </ol>
   </>}
 </section>;
}
