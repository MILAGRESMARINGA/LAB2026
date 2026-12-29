import {DiscoverySettings,PeopleSearch} from "./GroupDiscovery";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {BadgeCheck,BarChart3,ChevronLeft,ClipboardList,Download,Settings,Share2,TrendingUp,Trophy,Users} from "lucide-react";
import {readingCommunity,type GroupRosterPerson,type WorkspaceGroup} from "../features/reading-community";
import {
 filledGroupHierarchy,groupDate,groupHierarchyFields,groupStatus,groupTrend,percentage,renderGroupShareCard,
 type GroupDashboard,type GroupHierarchy,type GroupIdentity as GroupIdentityInfo,type GroupTrendPeriod,
} from "../features/group-dashboard";
import {GroupPushControl,GroupReaders,ReaderReminder} from "./GroupReaders";
import {GroupRequests} from "./GroupRequests";
import {GroupInviteActions} from "./GroupInviteActions";
import {GroupCohorts} from "./GroupCohorts";
import "./group-leader-dashboard.css";

const describe=(error:unknown)=>error instanceof Error?error.message:"Tente novamente.";

export function GroupHierarchyFields({value,onChange}:{value:GroupHierarchy;onChange:(fields:GroupHierarchy)=>void}){
 return <div className="leader-hierarchy-fields">
  {groupHierarchyFields.map(([key,label])=><label key={key}>{label}
   <input value={value[key]??""} maxLength={120} onChange={e=>onChange({...value,[key]:e.target.value})}/>
  </label>)}
 </div>;
}

export function GroupStatus({official,formed=false}:{official:boolean;formed?:boolean}){
 return <span className="leader-status" data-official={official}>
  {official&&<BadgeCheck size={18} aria-hidden="true"/>}{groupStatus(official,formed)}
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
  <p className="competition-subtitle">{delta>0?"Aumento de ":delta<0?"Queda de ":"Sem alteração: "}{Math.abs(delta).toLocaleString("pt-BR",{maximumFractionDigits:1})} {Math.abs(delta)===1?"ponto percentual":"pontos percentuais"} em relação ao período anterior.</p>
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

type Area="dashboard"|"participants"|"settings"|"cohorts";

export function GroupLeaderDashboard({group,revision,onBack,onChanged,onOpenRanking,initialArea,initialCohort}:{
 group:WorkspaceGroup;revision:number;onBack:()=>void;onChanged:()=>void;onOpenRanking?:()=>void;initialArea?:Area;initialCohort?:string;
}){
 const [area,setArea]=useState<Area>(initialArea??"participants");
 const [report,setReport]=useState<GroupDashboard>();
 const [period,setPeriod]=useState<GroupTrendPeriod>("week");
 const [name,setName]=useState(group.name);
 const [hierarchy,setHierarchy]=useState<GroupHierarchy>({});
 const [recipient,setRecipient]=useState("");
 const [coleaders,setColeaders]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [revisionLocal,reload]=useState(0);
 const pending=useRef(false);
 const heading=useRef<HTMLHeadingElement>(null);

 useEffect(()=>{heading.current?.focus()},[]);
 useEffect(()=>{
  let live=true;
  void readingCommunity<GroupDashboard>("group_report",{group:group.id}).then(data=>{
   if(live)setReport(data);
  }).catch(e=>{if(live){setReport(undefined);setError(describe(e))}});
  return ()=>{live=false};
 },[group.id,revision,revisionLocal]);

 function select(next:Area){
  setArea(next);setNotice("");setError("");
  if(next==="settings"){
   setName(report?.name??group.name);setHierarchy(report?.hierarchy??{});setRecipient("");
   setColeaders(report?.members.filter(reader=>reader.role==="Colíder").map(reader=>reader.id)??[]);
  }
 }

 async function update(action:string,data:Record<string,unknown>,feedback:string,close=false){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");setNotice("");
  try{
   await readingCommunity(action,{group:group.id,...data});
   onChanged();
   if(close){onBack();return}
   setNotice(feedback);
  }catch(e){setError(describe(e))}
  finally{pending.current=false;setBusy(false)}
 }

 function remove(reader:GroupRosterPerson){
  if(!window.confirm(`Remover ${reader.name} do grupo? A leitura e o XP pessoais serão preservados.`))return;
  void update("remove_group_reader",{reader:reader.id},"Participante removido.");
 }

 function rename(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  void update("group_rename",{name},"Nome atualizado.");
 }

 function saveHierarchy(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  void update("save_group_hierarchy",{hierarchy},"Hierarquia atualizada.");
 }

 function transfer(){
  const next=report?.members.find(reader=>reader.id===recipient);
  if(next&&window.confirm(`Transferir a liderança para ${next.name}? Você continuará como participante.`))
   void update("group_transfer",{reader:recipient},"",true);
 }

 function deleteGroup(){
  if(window.confirm(`Excluir ${report?.name??group.name}? O grupo sairá da lista de todos. A leitura e o XP de cada pessoa serão preservados.`))
   void update("group_delete",{},"",true);
 }

 const leader=group.role==="Líder";
 return <section className="cup reading-community leader-dashboard groups-workspace" aria-label="Painel do Líder">
  <div className="group-detail-top">
   <button type="button" className="community-back" onClick={onBack}><ChevronLeft aria-hidden="true"/>Voltar aos grupos</button>
   <button type="button" className="group-icon-button" aria-pressed={area==="settings"} aria-label="Configurações" title="Configurações"
    onClick={()=>select("settings")}><Settings aria-hidden="true"/></button>
  </div>
  <header className="group-detail-header">
   <h1 ref={heading} tabIndex={-1}>{report?.name??group.name}</h1>
   <GroupStatus official={report?.official??Boolean(group.official)} formed={(report?.member_count??group.member_count)>=3}/>
  </header>
  {onOpenRanking&&<button type="button" className="community-back group-open-ranking" onClick={onOpenRanking}><Trophy size={18} aria-hidden="true"/>Ver classificação deste grupo</button>}
  {area!=="cohorts"&&<a className="community-back" href="/guia-do-lider" target="_blank" rel="noopener noreferrer">Guia da liderança</a>}
  <div className="group-area-nav" role="group" aria-label="Áreas do grupo">
   <button type="button" aria-pressed={area==="participants"} onClick={()=>select("participants")}><Users aria-hidden="true"/>Participantes</button>
   <button type="button" aria-pressed={area==="dashboard"} onClick={()=>select("dashboard")}><BarChart3 aria-hidden="true"/>Dashboard</button>
   {group.is_member&&<button type="button" aria-pressed={area==="cohorts"} onClick={()=>select("cohorts")}><ClipboardList aria-hidden="true"/>Turmas</button>}
  </div>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {area==="cohorts"?<GroupCohorts key={group.id} group={group} initialCohort={initialCohort}/>:!report?error?<button type="button" onClick={()=>{setError("");reload(n=>n+1)}}>Tentar novamente</button>:<p role="status">Carregando grupo…</p>:<>
   {area==="dashboard"&&<>
    <section className="leader-section">
     <h2>Leitura do grupo</h2>
     <p className="competition-subtitle">Acompanhamento de leitura, não pontos do ranking.</p>
     <dl className="leader-metrics">
      {([["Leitura hoje",percentage(report.day)],["Últimos 7 dias",percentage(report.week)],["Últimos 30 dias",percentage(report.month)],
        ["Leitores ativos",report.active],["Inativos",report.inactive],["Dias lidos em média",`${report.consistency.toLocaleString("pt-BR")} / 7 dias`]] as const).map(([label,value])=>
       <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
     </dl>
    </section>
    <GroupTrend report={report} period={period} onChange={setPeriod}/>
    {report.achievements&&<section className="leader-section">
     <h2>Conquistas dos integrantes</h2>
     <dl className="leader-metrics" data-columns="four">
      {([["Medalhas",report.achievements.medals],["Galardão",report.achievements.galardoes],
        ["Talentos",report.achievements.talents],["XP das contas dos integrantes",report.achievements.xp]] as const).map(([label,value])=>
       <div key={label}><dt>{label}</dt><dd>{value.toLocaleString("pt-BR")}</dd></div>)}
     </dl>
    </section>}
    <ShareGroupCard key={period} report={report} period={period}/>
    {!!filledGroupHierarchy(report.hierarchy).length&&<details className="leader-section">
     <summary>Hierarquia do grupo</summary><GroupIdentity group={report}/>
    </details>}
   </>}
   {area==="participants"&&<>
    <section className="leader-section">
     <GroupInviteActions group={group.id} name={report.name} primaryOnly/>
     <PeopleSearch group={group.id}/>
     <GroupRequests group={group.id} onChange={onChanged}/>
    </section>
    <GroupReaders group={group.id} revision={revision} actions={reader=>{
     const mayManage=reader.role!=="Líder"&&(leader||reader.role==="Participante");
     if(reader.mine||(!mayManage&&reader.read_today))return null;
     return <details>
      <summary className="group-reader-actions" aria-label={`Ações de ${reader.name}`}>Ações</summary>
      <div className="community-actions">
       {!reader.read_today&&<ReaderReminder group={group.id} reader={reader}/>}
       {mayManage&&<button type="button" disabled={busy} onClick={()=>remove(reader)}>Remover do grupo</button>}
      </div>
     </details>;
    }}/>
    <GroupPushControl/>
   </>}
   {area==="settings"&&<section className="leader-section">
    <h2>Configurações</h2>
    <DiscoverySettings group={group.id} church={group.kind==="church"}/>
    <form onSubmit={rename}>
     <label>Nome do grupo <input value={name} required minLength={2} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
     <button type="submit" disabled={busy||name.trim().length<2||name.trim()===report.name}>Salvar nome</button>
    </form>
    <details><summary>Hierarquia opcional</summary>
     <form onSubmit={saveHierarchy}>
      <GroupHierarchyFields value={hierarchy} onChange={setHierarchy}/>
      <button type="submit" disabled={busy}>Salvar hierarquia</button>
     </form>
    </details>
    <details><summary>Links de convite</summary>
     <GroupInviteActions group={group.id} name={report.name} manage/>
    </details>
    {leader&&<>
     <details><summary>Co-liderança</summary>
      <p>O criador do grupo continua como líder. Marque quantas pessoas deste grupo poderão atuar como colíderes.</p>
      {report.members.filter(reader=>reader.role!=="Líder").length?report.members.filter(reader=>reader.role!=="Líder").map(reader=><label key={reader.id}>
       <input type="checkbox" checked={coleaders.includes(reader.id)} disabled={busy} onChange={event=>setColeaders(current=>
        event.target.checked?[...new Set([...current,reader.id])]:current.filter(id=>id!==reader.id))}/>{" "}{reader.name}
      </label>):<p>Convide pessoas para o grupo antes de definir colíderes.</p>}
      <button type="button" disabled={busy} onClick={()=>void update("set_group_coleaders",{readers:coleaders},"Co-liderança atualizada.")}>Salvar colíderes</button>
     </details>
     <details><summary>Transferir liderança</summary>
      <label>Novo líder <select value={recipient} onChange={e=>setRecipient(e.target.value)}>
       <option value="">Selecione um participante</option>
       {report.members.filter(reader=>reader.role!=="Líder").map(reader=><option key={reader.id} value={reader.id}>{reader.name}</option>)}
      </select></label>
      <button type="button" disabled={busy||!recipient} onClick={transfer}>Confirmar transferência</button>
     </details>
     <button type="button" className="group-danger" disabled={busy} onClick={deleteGroup}>Excluir grupo</button>
    </>}
   </section>}
  </>}
 </section>;
}
