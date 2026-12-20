import {useEffect,useRef,useState,type FormEvent} from "react";
import {BadgeCheck,ChevronLeft,Download,Share2,ShieldCheck,TrendingUp} from "lucide-react";
import {readingCommunity,type CommunityGroup} from "../features/reading-community";
import {
 filledGroupHierarchy,groupDate,groupHierarchyFields,groupStatus,groupTrend,percentage,renderGroupShareCard,
 type GroupDashboard,type GroupHierarchy,type GroupIdentity as GroupIdentityInfo,type GroupReaderActivity,type GroupTrendPeriod,
} from "../features/group-dashboard";
import "./group-leader-dashboard.css";

const describe=(error:unknown)=>error instanceof Error?error.message:"Tente novamente.";

export function GroupHierarchyFields({value,onChange}:{value:GroupHierarchy;onChange:(fields:GroupHierarchy)=>void}){
 return <div className="leader-hierarchy-fields">
  {groupHierarchyFields.map(([key,label])=><label key={key}>{label}
   <input value={value[key]??""} maxLength={120} onChange={e=>onChange({...value,[key]:e.target.value})}/>
  </label>)}
 </div>;
}

export function GroupStatus({official}:{official:boolean}){
 return <span className="leader-status" data-official={official}>
  {official&&<BadgeCheck size={18} aria-hidden="true"/>}{groupStatus(official)}
 </span>;
}

export function GroupIdentity({group}:{group:Pick<GroupIdentityInfo,"hierarchy"|"participants">}){
 const hierarchy=filledGroupHierarchy(group.hierarchy);
 return <>
  {!!hierarchy.length&&<dl className="leader-hierarchy">
   {hierarchy.map(({key,label,name})=><div key={key}><dt>{label}</dt><dd>{name}</dd></div>)}
  </dl>}
  {!!group.participants.length&&<details className="leader-participants">
   <summary>Participantes ativos ({group.participants.length})</summary>
   <ul>{group.participants.map((name,i)=><li key={i}>{name}</li>)}</ul>
  </details>}
 </>;
}

function GroupTrend({report,period,onChange}:{report:GroupDashboard;period:GroupTrendPeriod;onChange:(period:GroupTrendPeriod)=>void}){
 const trend=groupTrend(report,period);
 const value=period==="week"?report.week:report.month;
 const previous=period==="week"?report.previous_week:report.previous_month;
 const days=period==="week"?7:30;
 const delta=value-previous;
 return <section className="leader-section">
  <h2><TrendingUp size={21} aria-hidden="true"/> Evolução da leitura</h2>
  <div className="community-actions" role="group" aria-label="Período do gráfico">
   <button type="button" aria-pressed={period==="week"} onClick={()=>onChange("week")}>7 dias</button>
   <button type="button" aria-pressed={period==="month"} onClick={()=>onChange("month")}>30 dias</button>
  </div>
  <p><strong>{percentage(value)}</strong> nos últimos {days} dias · <strong>{percentage(previous)}</strong> nos {days} anteriores.</p>
  <p>{delta>0?"+":""}{delta.toLocaleString("pt-BR",{maximumFractionDigits:1})} {Math.abs(delta)===1?"ponto percentual":"pontos percentuais"}</p>
  <figure className="leader-chart">
   <ol aria-label={`Percentual de leitura por dia nos últimos ${days} dias`}>
    {trend.map(point=><li key={point.date} aria-label={`${groupDate(point.date)} · ${percentage(point.percent)}`}
     title={`${groupDate(point.date)} · ${percentage(point.percent)}`}>
     <span style={{height:point.percent+"%"}}/>
    </li>)}
   </ol>
   {!!trend.length&&<figcaption><span>{groupDate(trend[0].date)}</span><span>{groupDate(trend[trend.length-1].date)}</span></figcaption>}
  </figure>
 </section>;
}

function ShareGroupCard({report,period}:{report:GroupDashboard;period:GroupTrendPeriod}){
 const [image,setImage]=useState<{file:File;url:string}>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const url=useRef<string>();
 const request=useRef(0);
 useEffect(()=>{
  setImage(undefined);setBusy(false);setError("");
  return ()=>{
   request.current++;
   if(url.current){URL.revokeObjectURL(url.current);url.current=undefined}
  };
 },[report,period]);

 async function generate(){
  const generation=++request.current;
  setBusy(true);setError("");
  try{
   const file=await renderGroupShareCard(report,period);
   if(generation!==request.current)return;
   if(url.current)URL.revokeObjectURL(url.current);
   const nextUrl=URL.createObjectURL(file);
   url.current=nextUrl;setImage({file,url:nextUrl});
  }catch(e){if(generation===request.current)setError(describe(e))}
  finally{if(generation===request.current)setBusy(false)}
 }
 async function share(){
  if(!image)return;
  try{await navigator.share({files:[image.file],title:report.name})}
  catch(e){if(!(e instanceof DOMException&&e.name==="AbortError"))setError("Use Baixar imagem para enviar pelo WhatsApp.")}
 }
 const canShare=Boolean(image&&typeof navigator.share==="function"&&navigator.canShare?.({files:[image.file]}));
 return <section className="leader-section leader-share">
  <h2><Share2 size={20} aria-hidden="true"/> Compartilhar com o grupo</h2>
  <button type="button" className="cup-primary" onClick={()=>void generate()} disabled={busy}>
   {busy?"Gerando imagem…":"Gerar imagem para WhatsApp"}
  </button>
  {error&&<p role="alert">{error}</p>}
  {image&&<div className="leader-share-result">
   <img src={image.url} alt={`Card de ${report.name} com os percentuais e o gráfico de leitura`}/>
   <div className="community-actions">
    {canShare&&<button type="button" onClick={()=>void share()}><Share2 size={18} aria-hidden="true"/>Compartilhar imagem</button>}
    <a className="leader-download" download={image.file.name} href={image.url}><Download size={18} aria-hidden="true"/>Baixar imagem</a>
   </div>
  </div>}
 </section>;
}

const readerPageSize=12;
export function GroupLeaderDashboard({group,revision,onBack,onManage}:{
 group:CommunityGroup;revision:number;onBack:()=>void;onManage:()=>void;
}){
 const [report,setReport]=useState<GroupDashboard>();
 const [hierarchy,setHierarchy]=useState<GroupHierarchy>({});
 const [period,setPeriod]=useState<GroupTrendPeriod>("week");
 const [page,setPage]=useState(0);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [refresh,reload]=useState(0);
 const pending=useRef(false);
 const heading=useRef<HTMLHeadingElement>(null);

 useEffect(()=>{heading.current?.focus()},[]);
 useEffect(()=>{
  let live=true;
  setError("");
  void readingCommunity<GroupDashboard>("dashboard",{group:group.id}).then(next=>{
   if(live){setReport(next);setHierarchy(next.hierarchy)}
  }).catch(e=>{if(live){setReport(undefined);setError(describe(e))}});
  return ()=>{live=false};
 },[group.id,revision,refresh]);

 async function update(action:string,data:Record<string,unknown>,feedback:string){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");setNotice("");
  try{
   await readingCommunity(action,{group:group.id,...data});
   const next=await readingCommunity<GroupDashboard>("dashboard",{group:group.id});
   setReport(next);setHierarchy(next.hierarchy);setNotice(feedback);
  }catch(e){setError(describe(e))}
  finally{pending.current=false;setBusy(false)}
 }
 function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  void update("save_group_hierarchy",{hierarchy},"Hierarquia atualizada.");
 }
 function remove(reader:GroupReaderActivity){
  if(!window.confirm(`Remover ${reader.name} deste grupo? O histórico pessoal e o XP serão preservados.`))return;
  void update("remove_group_reader",{reader:reader.id},"Participante removido do grupo.");
 }
 function setColeader(reader:GroupReaderActivity){
  const demote=reader.role==="Colíder";
  if(!window.confirm(demote?`Retirar a co-liderança de ${reader.name}?`:`Definir ${reader.name} como colíder deste grupo?`))return;
  void update("set_group_coleader",{reader:demote?null:reader.id},demote?"Co-liderança retirada.":"Colíder definido.");
 }

 const leader=group.role==="Líder";
 const safePage=Math.min(page,Math.max(0,Math.ceil((report?.members.length??0)/readerPageSize)-1));
 return <section className="cup reading-community leader-dashboard" aria-label="Painel do Líder">
  <button type="button" className="community-back" onClick={onBack}><ChevronLeft aria-hidden="true"/>Voltar aos grupos</button>
  <h1 ref={heading} tabIndex={-1}><ShieldCheck aria-hidden="true"/> Painel do Líder</h1>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {!report?error?<button type="button" onClick={()=>reload(n=>n+1)}>Tentar novamente</button>:<p role="status">Carregando painel…</p>:<>
   <header className="leader-section">
    <h2>{report.name}</h2><GroupStatus official={report.official}/>
    {!report.official&&<p>O selo exige um líder, um colíder e três participantes com leitura concluída nos últimos 7 dias.</p>}
    <GroupIdentity group={report}/>
    <button type="button" onClick={onManage}>Convidar e ver pedidos</button>
   </header>
   <section className="leader-section">
    <h2>Leitura do grupo</h2>
    <dl className="leader-metrics">
     {([["Hoje",percentage(report.day)],["Últimos 7 dias",percentage(report.week)],["Últimos 30 dias",percentage(report.month)],
       ["Leitores ativos",report.active],["Leitores inativos",report.inactive],
       ["Constância média",`${report.consistency.toLocaleString("pt-BR")} / 7 dias`]] as const).map(([label,value])=>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <p>Leitor ativo tem ao menos um dia de leitura concluído nos últimos 7 dias desde que entrou no grupo.</p>
   </section>
   <GroupTrend report={report} period={period} onChange={setPeriod}/>
   <section className="leader-section">
    <h2>Acompanhamento dos participantes</h2>
    <ul className="leader-roster">
     {report.members.slice(safePage*readerPageSize,(safePage+1)*readerPageSize).map(reader=><li key={reader.id}>
      <strong>{reader.name}</strong><span>{reader.role} · {reader.days?"Ativo":"Inativo"}</span>
      <small>{reader.days} de 7 dias · {reader.read_today?"Leu hoje":"Sem leitura hoje"}
       {reader.last_reading&&` · Última leitura em ${groupDate(reader.last_reading)}`}</small>
      {reader.role!=="Líder"&&(leader||reader.role==="Participante")&&<div className="community-actions">
       {leader&&<button type="button" disabled={busy} onClick={()=>setColeader(reader)}>
        {reader.role==="Colíder"?"Retirar co-liderança":"Definir como colíder"}
       </button>}
       <button type="button" disabled={busy} onClick={()=>remove(reader)}>Remover do grupo</button>
      </div>}
     </li>)}
    </ul>
    {report.members.length>readerPageSize&&<nav className="community-actions" aria-label="Páginas de participantes">
     <button type="button" disabled={!safePage} onClick={()=>setPage(safePage-1)}>Anterior</button>
     <button type="button" disabled={(safePage+1)*readerPageSize>=report.members.length} onClick={()=>setPage(safePage+1)}>Próxima</button>
    </nav>}
   </section>
   <details className="leader-section">
    <summary>Configurar hierarquia</summary>
    <form onSubmit={save}>
     <GroupHierarchyFields value={hierarchy} onChange={setHierarchy}/>
     <button type="submit" disabled={busy}>Salvar hierarquia</button>
    </form>
   </details>
   <ShareGroupCard key={period} report={report} period={period}/>
  </>}
 </section>;
}
