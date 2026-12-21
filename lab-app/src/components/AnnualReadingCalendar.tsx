import {useState} from "react";
import {chaptersForDay,readingDate} from "../domain/calendar";
import {createParallelPlan} from "../domain/parallel-plan";
import {useAppearance} from "./Appearance";
import "./annual-reading-calendar.css";

const year=2027;
const months=Array.from({length:12},(_,i)=>{
 const date=new Date(Date.UTC(year,i,1));
 return date.toLocaleDateString("pt-BR",{month:"long",timeZone:"UTC"});
});
const plan=createParallelPlan(year).map(day=>({day, date:readingDate(year,day.day)}));

export default function AnnualReadingCalendar(){
 const [month,setMonth]=useState(0);
 const appearance=useAppearance();
 return <main className="annual-calendar" data-theme={appearance.theme}>
  <header><a href="/">Voltar ao LABGAME</a>{appearance.control}</header>
  <section aria-labelledby="annual-calendar-title">
   <h1 id="annual-calendar-title">Calendário de leitura {year}</h1>
   <p>365 dias, 66 livros e 1.189 capítulos. Este calendário é para consulta: sua Jornada, seu progresso e seu XP não mudam.</p>
   <label>Mês <select value={month} onChange={event=>setMonth(Number(event.target.value))}>
    {months.map((name,i)=><option value={i} key={name}>{name}</option>)}
   </select></label>
   <ol className="annual-calendar-days" aria-label={months[month]}>
    {plan.filter(({date})=>date.getUTCMonth()===month).map(({day,date})=><li key={day.day}>
     <time dateTime={date.toISOString().slice(0,10)}>{date.getUTCDate()} de {months[month]}</time>
     <span>{chaptersForDay(day).map(c=>c.book+" "+c.chapter).join(" · ")}</span>
    </li>)}
   </ol>
  </section>
 </main>;
}
