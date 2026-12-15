import {useEffect,useState} from "react";
import {GCReaderFollowup} from "./GCReaderFollowup";
import {cup} from "../features/cup";
import "./cup-dashboard.css";

type Option={id:string;name:string;size?:number};
type Filters={church:string;coord:string;group:string};
type Report={
 churches:Option[];sectors:Option[];groups:Option[];
 count:number;league:number;members:number;
 totals:null|{today:number;full:number;readings:number;studies:number};
};
const blank:Filters={church:"",coord:"",group:""};
const format=new Intl.NumberFormat("pt-BR");

export function CupDashboard({initialGroup=""}:{initialGroup?:string}={}){
 const [filters,setFilters]=useState<Filters>(()=>({...blank,group:initialGroup}));
 const [page,setPage]=useState(0);
 const [report,setReport]=useState<Report|null>(null);
 const [failed,setFailed]=useState(false);
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  let live=true;
  cup<Report>("dashboard_home",filters)
   .then(data=>{if(live)setReport(data)})
   .catch(()=>{if(live)setFailed(true)});
  return ()=>{live=false};
 },[filters,reload]);
 function select(next:Filters){
  setReport(null);setPage(0);setFilters(next);
 }
 if(failed)return <div><p role="alert">Não foi possível carregar o painel.</p>
  <button type="button" onClick={()=>{setFailed(false);setReload(value=>value+1)}}>Tentar novamente</button></div>;
 if(!report)return <p role="status">Consultando os grupos sob sua gestão…</p>;
 if(!report.churches.length)return <p role="status">Este painel fica disponível quando você assume a liderança de uma igreja, coordenação ou GC.</p>;
 const {churches,sectors,groups,members,totals}=report;
 function picker(key:keyof Filters,label:string,all:string,items:Option[],change:(id:string)=>void){
  return <label>{label}
   <select value={filters[key]} onChange={e=>change(e.target.value)}>
    <option value="">{all}</option>
    {items.map(item=><option key={item.id} value={item.id}>{item.name}{item.size!=null?" ("+item.size+")":""}</option>)}
   </select>
  </label>;
 }
 const captions=["Participação de hoje","Atividade no ano","Escolha a equipe"];
 const stats:[number,string,string?][]=page===0?
  [[members,"Inscritos"],[report.count,"GCs"],...(totals?[
   [totals.today,"Leram hoje"],[Math.round(100*totals.today/members),"Participação","%"]
  ] as [number,string,string?][]:[])]:
  [[report.league,"GCs na liga"],...(totals?[
   [totals.full,"GCs com 100% hoje"],[totals.readings,"Dias de leitura"],[totals.studies,"Dias de estudo"]
  ] as [number,string][]:[])];
 const find=(options:Option[],id:string)=>options.find(item=>item.id===id)?.name;
 const title=find(groups,filters.group)??find(sectors,filters.coord)??find(churches,filters.church)??(churches.length===1?churches[0].name:"Todas as minhas equipes");
 return <section className="cup-leaders" aria-label="Painel da liderança">
  <h2 aria-live="polite">{captions[page]}</h2>
  {page===2?<div className="cup-leaders-fields">
   {picker("church","Igreja","Todas as minhas equipes",churches,church=>{setFilters({...blank,church});setReport(null)})}
   {sectors.length>0&&picker("coord","Coordenação","Todas as coordenações",sectors,coord=>{setFilters({...filters,coord,group:""});setReport(null)})}
   {groups.length>0&&picker("group","Grupo de crescimento","Todos os GCs",groups,group=>select({...filters,group}))}
   <button type="button" className="cup-primary" onClick={()=>setPage(0)}>Ver resultados</button>
   <button type="button" onClick={()=>setPage(0)}>Voltar ao painel</button>
  </div>:<>
   <button type="button" className="cup-leaders-filter" onClick={()=>setPage(2)}>{title} · Filtrar</button>
   <dl>{stats.map(([value,label,suffix])=><div key={label}><dt>{label}</dt><dd>{format.format(value)}{suffix}</dd></div>)}</dl>
   <p>{!totals?"Os resultados ficam visíveis a partir de três inscritos.":page===0?
    "Cada inscrito ativo conta uma vez, mesmo em mais de um GC.":
    "Dias por pessoa desde a adesão neste ano. A meta de 100% considera GCs com ao menos três inscritos."}</p>
   {page===0&&filters.group&&<GCReaderFollowup key={filters.group} groupId={filters.group}/>}
   <nav aria-label="Páginas do painel">
    <button type="button" disabled={page===0} onClick={()=>setPage(0)}>Anterior</button>
    <span>{page+1} de 2</span>
    <button type="button" disabled={page===1} className="cup-primary" onClick={()=>setPage(1)}>Próxima</button>
   </nav>
  </>}
 </section>;
}
