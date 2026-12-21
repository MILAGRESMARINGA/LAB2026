import {useState} from "react";
import {DEFAULT_HISTORICAL_START,historicalChapters,historicalPlan,historicalReadingDate} from "../domain/historical-plan";
import {historicalReadingMaps,HistoricalReadingMaps} from "./HistoricalReadingMaps";
import {HistoricalDayGuide} from "./HistoricalDayGuide";
import {useAppearance} from "./Appearance";
import "./annual-reading-calendar.css";

const monthFormat=new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric",timeZone:"UTC"});
const dayFormat=new Intl.DateTimeFormat("pt-BR",{day:"numeric",month:"long",timeZone:"UTC"});
const fullFormat=new Intl.DateTimeFormat("pt-BR",{dateStyle:"long",timeZone:"UTC"});

export default function AnnualReadingCalendar(){
 const [start,setStart]=useState(DEFAULT_HISTORICAL_START);
 const [month,setMonth]=useState(DEFAULT_HISTORICAL_START.slice(0,7));
 const appearance=useAppearance();
 const initialMap=typeof window==="undefined"?undefined:historicalReadingMaps.find(item=>"#mapa-"+item.id===window.location.hash)?.id;
 const first=historicalReadingDate(start,1);
 const last=historicalReadingDate(start,historicalPlan.length);
 const dated=first&&last?historicalPlan.map(stage=>({stage,date:historicalReadingDate(start,stage.day)!})):[];
 const months=new Map(dated.map(({date})=>[date.toISOString().slice(0,7),monthFormat.format(date)]));
 const readMonth=months.has(month)?month:months.keys().next().value;
 return <main className="annual-calendar" data-theme={appearance.theme}>
  <header><a href="/">Voltar ao LABGAME</a>{appearance.control}</header>
  <section aria-labelledby="annual-calendar-title">
   <h1 id="annual-calendar-title">Jornada Histórica 2027</h1>
   <p>365 etapas, 66 livros e 1.189 capítulos. Acompanhe o calendário de janeiro ou simule a trilha a partir da data de início do seu grupo.</p>
   <p><strong>Somente consulta.</strong> Simular outra data não inicia uma jornada, não registra leituras e não altera XP ou vidas.</p>
   <a href="#mapas-da-jornada">Ver os mapas ilustrados</a>
   <div className="annual-calendar-filters">
    <label>Data de início <input type="date" min="2027-01-01" max="2099-12-31" value={start} onChange={event=>{
     setStart(event.target.value);
     setMonth(event.target.value.slice(0,7));
    }}/></label>
    {readMonth&&<label htmlFor="historical-month">Mês <select id="historical-month" value={readMonth} onChange={event=>setMonth(event.target.value)}>
     {[...months].map(([key,name])=><option key={key} value={key}>{name}</option>)}
    </select></label>}
   </div>
   {first&&last?<p className="annual-date-range" role="status">{fullFormat.format(first)} a {fullFormat.format(last)}</p>:<p role="status">Escolha uma data válida para consultar a trilha.</p>}
   {readMonth&&<ol className="annual-calendar-days" aria-label={"Leitura de "+months.get(readMonth)}>
    {dated.filter(({date})=>date.toISOString().slice(0,7)===readMonth).map(({stage,date})=><li key={stage.day}>
     <div><time dateTime={date.toISOString().slice(0,10)}>{dayFormat.format(date)}</time><small> · Dia {stage.day}</small></div>
     <div>
      <span>{historicalChapters(stage).map(c=>c.book+" "+c.chapter).join(" · ")}</span>
      <HistoricalDayGuide day={stage.day}/>
     </div>
    </li>)}
   </ol>}
  </section>
  <div id="mapas-da-jornada" className="annual-maps"><HistoricalReadingMaps initialMap={initialMap} anchorLinks/></div>
 </main>;
}
