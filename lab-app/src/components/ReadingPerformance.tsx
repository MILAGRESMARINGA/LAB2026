import {useEffect,useRef,useState} from "react";
import {ChevronLeft,ChevronRight,ShieldCheck,Trophy} from "lucide-react";
import {earnedTalentMilestones} from "../domain/journey-rewards";
import {individualMilestone} from "../domain/progression-v3";
import {readingCommunity,type CommunityGroup,type LeadershipOverview,type LeadershipReport,type PerformancePeriod,type ReaderPerformance} from "../features/reading-community";

const number=(value:number)=>value.toLocaleString("pt-BR");
const message=(error:unknown)=>error instanceof Error?error.message:"Tente novamente.";
const periods:{value:PerformancePeriod;label:string}[]=[
 {value:"week",label:"Esta semana"},{value:"month",label:"Este mês"},{value:"all",label:"Todo o histórico"},
];

export function PerformancePeriods({value,onChange,history=false}:{value:PerformancePeriod;onChange:(period:PerformancePeriod)=>void;history?:boolean}){
 return <div className="community-actions" role="group" aria-label="Período da classificação">
  {periods.slice(0,history?3:2).map(period=><button type="button" key={period.value} aria-pressed={period.value===value}
   onClick={()=>onChange(period.value)}>{period.label}</button>)}
 </div>;
}

function Metrics({rows}:{rows:[string,number|string][]}){
 return <dl className="performance-metrics">
  {rows.map(([label,value])=><div key={label}>
   <dt>{label}</dt><dd>{typeof value==="number"?number(value):value}</dd>
  </div>)}
 </dl>;
}

export function ReaderPerformancePanel({reader,group,initialPeriod="month",onBack}:{reader?:string;group?:string;initialPeriod?:PerformancePeriod;onBack:()=>void}){
 const [period,setPeriod]=useState(initialPeriod);
 const [retry,reload]=useState(0);
 const [data,setData]=useState<ReaderPerformance>();
 const [error,setError]=useState("");
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus()},[]);
 useEffect(()=>{
  let live=true;
  setData(undefined);setError("");
  void readingCommunity<ReaderPerformance>("reader_performance",{group,reader,period})
   .then(value=>{if(live)setData(value)}).catch(e=>{if(live)setError(message(e))});
  return()=>{live=false};
 },[group,reader,period,retry]);
 return <section className="cup reading-community" aria-label="Desempenho individual">
  <button type="button" className="community-back" onClick={onBack}><ChevronLeft aria-hidden="true"/>Voltar</button>
  <h1 tabIndex={-1} ref={heading}><Trophy aria-hidden="true"/>{data?.name??"Desempenho individual"}</h1>
  {data?.group&&<p>{data.group} · Desempenho individual</p>}
  <PerformancePeriods value={period} onChange={setPeriod} history/>
  {error?<><p role="alert">{error}</p><button type="button" onClick={()=>reload(n=>n+1)}>Tentar de novo</button></>
  :!data?<p role="status">Carregando desempenho…</p>:<>
   <h2>Neste período</h2>
   <Metrics rows={[["Pontos da Jornada",data.score],["Dias lidos",data.days],["Estudos concluídos",data.studies],
    ["Vídeos concluídos",data.videos],["Duelos concluídos",data.duels],["Vitórias",data.wins],["Derrotas",data.losses]]}/>
   <h2>{data.mine?"Minha trajetória":"Trajetória de leitura"}</h2>
   <Metrics rows={[["Nível",individualMilestone(data.xp)?.metal??"Iniciante"],["XP",data.xp],
    ["Maior sequência",number(data.best)+" dias"],["Vidas disponíveis neste mês",data.lives??"Indisponível"],
    ["Bíblias completas",data.bibles],["Galardões",data.galardoes],["Talentos",earnedTalentMilestones(data.best)]]}/>
   {data.legacy_awards_missing&&<p>As leituras completas antigas estão no histórico. O total de galardões considera os prêmios registrados.</p>}
   <h2>Conquistas do período</h2>
   {data.awards.length?<><ul className="performance-awards">{data.awards.map((award,index)=><li key={index}>{award}</li>)}</ul>
    {data.achievements>data.awards.length&&<p>{number(data.achievements)} conquistas no total. A lista mostra as mais recentes.</p>}</>
    :<p>Nenhuma conquista registrada neste período.</p>}
  </>}
 </section>;
}

export function LeadershipPerformancePanel({groups,initialGroup,onBack}:{groups:CommunityGroup[];initialGroup:string;onBack:()=>void}){
 const [group,setGroup]=useState(initialGroup);
 const [period,setPeriod]=useState<PerformancePeriod>("month");
 const [report,setReport]=useState<LeadershipReport>();
 const [page,setPage]=useState(0);
 const [retry,reload]=useState(0);
 const [error,setError]=useState("");
 useEffect(()=>{
  let live=true;
  setReport(undefined);setError("");
  void readingCommunity<LeadershipReport>("leadership",{group,period,page}).then(data=>{if(live)setReport(data)})
   .catch(e=>{if(live)setError(message(e))});
  return()=>{live=false};
 },[group,period,page,retry]);
 return <section className="cup reading-community" aria-label="Acompanhamento da liderança">
  <button type="button" className="community-back" onClick={onBack}><ChevronLeft aria-hidden="true"/>Voltar</button>
  <h1><ShieldCheck aria-hidden="true"/> Acompanhar leitores</h1>
  <label>Grupo <select value={group} onChange={e=>{setGroup(e.target.value);setPage(0)}}>
   {groups.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
  </select></label>
  {error?<><p role="alert">{error}</p><button type="button" onClick={()=>reload(n=>n+1)}>Tentar de novo</button></>
  :!report?<p role="status">Carregando acompanhamento…</p>:<>
   <h2>Leitura nos últimos 7 dias</h2>
   <Metrics rows={[["Integrantes",report.member_count],["Leram 4 dias ou mais",report.active],
    ["Leram de 1 a 3 dias",report.support],["Sem leitura concluída",report.inactive]]}/>
   <h2>Jornadas e saídas</h2>
   <PerformancePeriods value={period} onChange={value=>{setPeriod(value);setPage(0)}}/>
   <Metrics rows={[["Leitores com tentativa encerrada",report.failed],["Com vidas esgotadas registradas",report.exhausted],["Saídas registradas",report.departures]]}/>
   <h2>Leitores que compartilham atividade</h2>
   {report.entries.length?<ul className="performance-readers">
    {report.entries.map(row=><li key={row.reader}>
     <strong>{row.name}</strong>
     <label><span>{row.days} de 7 dias · {number(row.points)} pontos {row.status==="inactive"?"· Incentivar a retomar":row.status==="support"?"· Incentivar a continuar":""}</span>
      <progress max={7} value={row.days}/></label>
    </li>)}
   </ul>:<p>Nenhum leitor compartilha a atividade neste grupo.</p>}
   {report.private_total>12&&<nav className="community-actions" aria-label="Páginas de leitores">
    <button type="button" disabled={!page} onClick={()=>setPage(n=>n-1)}><ChevronLeft aria-hidden="true"/>Anterior</button>
    <span>{page+1} de {Math.ceil(report.private_total/12)}</span>
    <button type="button" disabled={(page+1)*12>=report.private_total} onClick={()=>setPage(n=>n+1)}>Próxima<ChevronRight aria-hidden="true"/></button>
   </nav>}
  </>}
 </section>;
}

export function LeadershipOverviewPanel({onGroup,onBack}:{onGroup:(id:string)=>void;onBack:()=>void}){
 const [items,setItems]=useState<LeadershipOverview[]>();
 const [retry,reload]=useState(0);
 const [error,setError]=useState("");
 useEffect(()=>{
  let live=true;
  setItems(undefined);setError("");
  void readingCommunity<LeadershipOverview[]>("leadership_overview").then(data=>{if(live)setItems(data)})
   .catch(e=>{if(live)setError(message(e))});
  return()=>{live=false};
 },[retry]);
 return <section className="cup reading-community" aria-label="Visão geral de liderança">
  <button type="button" className="community-back" onClick={onBack}><ChevronLeft aria-hidden="true"/>Voltar</button>
  <h1><ShieldCheck aria-hidden="true"/> Visão dos meus grupos</h1>
  <p>Integrantes que concluíram pelo menos um dia de leitura nos últimos 7 dias.</p>
  {error?<><p role="alert">{error}</p><button type="button" onClick={()=>reload(n=>n+1)}>Tentar de novo</button></>
   :!items?<p role="status">Carregando grupos…</p>
   :<ul className="performance-readers">
    {items.map(group=><li key={group.id}>
     <label><strong>{group.name}</strong><span>{number(group.readers)} de {number(group.members)} integrantes</span>
      <progress max={Math.max(group.members,1)} value={group.readers}/></label>
     <button type="button" onClick={()=>onGroup(group.id)}>Acompanhar {group.name}</button>
    </li>)}
   </ul>}
 </section>;
}
