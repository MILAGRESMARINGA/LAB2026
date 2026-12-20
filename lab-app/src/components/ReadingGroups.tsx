import {useEffect,useRef,useState} from "react";
import {BookOpen,Church,ChevronLeft,ChevronRight,Mail,Search,ShieldCheck,Trophy,Users} from "lucide-react";
import {currentCupInvite,finishCupInvite} from "../features/cup";
import {readingCommunity,type ChurchStandings,type CommunityGroup,type GroupPoints,type GroupRequest,type GroupResult,type GroupStandings,type PendingGroupInvite} from "../features/reading-community";
import {LeadershipOverviewPanel,ReaderPerformancePanel} from "./ReadingPerformance";
import {GroupIdentity,GroupLeaderDashboard,GroupStatus} from "./GroupLeaderDashboard";
import {RankingPosition} from "./RankingPosition";
import "./cup.css";
import "./reading-community.css";

const describe=(error:unknown)=>error instanceof Error?error.message:"Tente novamente.";
const format=(n:number)=>n.toLocaleString("pt-BR");
const pageSize=12;

export function ReadingInvite({onJoin}:{onJoin:()=>void}){
 const [token,setToken]=useState(currentCupInvite);
 const [invite,setInvite]=useState<PendingGroupInvite>();
 const [expanded,expand]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [revision,reload]=useState(0);
 useEffect(()=>{
  if(!token)return;
  let live=true;
  setInvite(undefined);setError("");
  void readingCommunity<PendingGroupInvite>("invite",{token}).then(data=>{
   if(!live)return;
   if(data.joined||data.dismissed){
    finishCupInvite(token);
    const next=currentCupInvite();
    setToken(next===token?null:next);
   }else{setInvite(data);expand(true)}
  }).catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[token,revision]);
 if(!token)return null;
 async function respond(action:"accept"|"decline"){
  if(!token||busy)return;
  setBusy(true);setError("");
  try{
   const response=await readingCommunity<PendingGroupInvite>(action,{token});
   finishCupInvite(token);
   const next=currentCupInvite();
   setInvite(undefined);
   setToken(next===token?null:next);
   if(action==="accept"&&response.joined)onJoin();
  }catch(e){setError(describe(e))}finally{setBusy(false)}
 }
 return <section className="cup reading-invite community-card" aria-label="Convite para grupo de leitura">
  <header><Mail aria-hidden="true"/><strong>{invite?.name?"Convite para "+invite.name:"Convite para grupo de leitura"}</strong></header>
  {error&&<p role="alert">{error}</p>}
  {!invite?<div className="community-actions">
   {error?<><button type="button" onClick={()=>reload(n=>n+1)}>Tentar de novo</button><button type="button" onClick={()=>{
    finishCupInvite(token);const next=currentCupInvite();setToken(next===token?null:next);
   }}>Fechar convite</button></>:<p role="status">Carregando convite…</p>}
  </div>:expanded?<><p>{invite.church??"Grupo independente"} · Sua leitura conta para o grupo depois que você entrar.</p>
   <div className="community-actions"><button type="button" className="cup-primary" disabled={busy} onClick={()=>void respond("accept")}>Aceitar convite</button>
    <button type="button" disabled={busy} onClick={()=>expand(false)}>Agora não</button>
    <button type="button" className="community-subtle" disabled={busy} onClick={()=>void respond("decline")}>Recusar convite</button></div>
  </>:<button type="button" className="cup-primary" onClick={()=>expand(true)}>Responder ao convite</button>}
 </section>;
}

type RankingPeriod="week"|"month";
type GroupSelection={id:string;name:string};

function PeriodButtons({value,onChange}:{value:RankingPeriod;onChange:(period:RankingPeriod)=>void}){
 return <div className="community-actions" role="group" aria-label="Período da classificação">
  <button type="button" aria-pressed={value==="week"} onClick={()=>onChange("week")}>Esta semana</button>
  <button type="button" aria-pressed={value==="month"} onClick={()=>onChange("month")}>Este mês</button>
 </div>;
}

function RankingPages({page,total,onChange}:{page:number;total:number;onChange:(page:number)=>void}){
 if(total<=pageSize)return null;
 return <nav className="community-actions" aria-label="Páginas da classificação">
  <button type="button" disabled={!page} onClick={()=>onChange(page-1)}><ChevronLeft aria-hidden="true"/>Anterior</button>
  <span>{page+1} de {Math.ceil(total/pageSize)}</span>
  <button type="button" disabled={(page+1)*pageSize>=total} onClick={()=>onChange(page+1)}>Próxima<ChevronRight aria-hidden="true"/></button>
 </nav>;
}

function PrivateGroupRanking({group,initialPeriod,onBack}:{group:GroupSelection;initialPeriod:RankingPeriod;onBack:()=>void}){
 const [period,setPeriod]=useState(initialPeriod);
 const [page,setPage]=useState(0);
 const [revision,reload]=useState(0);
 const [board,setBoard]=useState<GroupStandings>();
 const [selected,setSelected]=useState<string>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{if(!selected)heading.current?.focus()},[selected]);
 useEffect(()=>{
  let live=true;
  setBoard(undefined);setError("");
  void readingCommunity<GroupStandings>("performance_group_board",{group:group.id,period,page}).then(data=>{if(live)setBoard(data)})
   .catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[group.id,period,page,revision]);
 async function toggleScore(hidden:boolean){
  if(busy)return;
  setBusy(true);setError("");
  try{await readingCommunity("leader_visibility",{group:group.id,hidden});reload(n=>n+1)}
  catch(e){setError(describe(e))}finally{setBusy(false)}
 }
 if(selected)return <ReaderPerformancePanel group={group.id} reader={selected} initialPeriod={period} onBack={()=>setSelected(undefined)}/>;
 return <div className="cup reading-community">
  <button type="button" className="community-back" onClick={onBack}><ChevronLeft aria-hidden="true"/>Voltar</button>
  <h1 ref={heading} tabIndex={-1}><Trophy aria-hidden="true"/>{board?.name??group.name}</h1>
  <p>Lista de integrantes. Toque em um nome para ver o desempenho compartilhado com o grupo.</p>
  <PeriodButtons value={period} onChange={next=>{setPeriod(next);setPage(0)}}/>
  {error&&<p role="alert">{error}</p>}
  {!board?error?<button type="button" onClick={()=>reload(n=>n+1)}>Tentar de novo</button>:<p role="status">Carregando integrantes…</p>:<>
   {board.can_hide&&<label className="cup-check">
    <input type="checkbox" checked={board.hidden} disabled={busy} onChange={e=>void toggleScore(e.target.checked)}/>
    Ocultar meus pontos do placar deste grupo
   </label>}
   {board.can_hide&&board.hidden&&<p>Você continua na lista como liderança. Seus pontos ficam no seu painel pessoal.</p>}
   {board.total===0?<p>Nenhum integrante neste grupo.</p>:<>
    <ol className="community-standing" aria-label="Classificação dos integrantes">
     {board.entries.map((row,index)=>{
      const text=<strong>{row.name}<small>{row.mine?"Você · ":""}{row.days===null?(row.leader?"Liderança":"Integrante"):
       `${format(row.days)} ${row.days===1?"dia lido":"dias lidos"}`}</small></strong>;
      return <li key={row.reader??index} value={row.place??undefined} data-mine={row.mine} data-openable={Boolean(row.can_view&&row.reader)}>
       {row.place!==null?<span aria-label={row.place+"º lugar"}>{row.place}º</span>:<span aria-hidden="true">·</span>}
       {row.can_view&&row.reader?<button type="button" onClick={()=>setSelected(row.reader)} aria-label={`Ver desempenho de ${row.name}`}>{text}</button>:text}
       {row.points!==null&&<b>{format(row.points)} <small>pontos</small></b>}
      </li>;
     })}
    </ol>
    <RankingPages page={page} total={board.total} onChange={setPage}/>
   </>}
  </>}
 </div>;
}

export function ChurchRanking({onGroups}:{onGroups:()=>void}){
 const [period,setPeriod]=useState<RankingPeriod>("month");
 const [page,setPage]=useState(0);
 const [revision,reload]=useState(0);
 const [board,setBoard]=useState<ChurchStandings>();
 const [selected,setSelected]=useState<GroupSelection>();
 const [error,setError]=useState("");
 useEffect(()=>{
  let live=true;
  setBoard(undefined);setError("");
  void readingCommunity<ChurchStandings>("board",{period,page}).then(data=>{if(live)setBoard(data)})
   .catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[period,page,revision]);
 if(selected)return <PrivateGroupRanking group={selected} initialPeriod={period} onBack={()=>setSelected(undefined)}/>;
 const openMyGroup=()=>{
  if(board?.my_group_id&&board.mine)setSelected({id:board.my_group_id,name:board.mine.name});
 };
 return <div className="cup reading-community">
  <h1><Trophy aria-hidden="true"/> Ranking da igreja</h1>
  {error?<><p role="alert">{error}</p><button type="button" onClick={()=>reload(n=>n+1)}>Tentar de novo</button></>
  :!board?<p role="status">Carregando a classificação…</p>
  :!board.church?<><p>Veja a disputa entre os grupos da sua igreja quando vincular sua igreja ou entrar em um grupo dela.</p>
   <button type="button" className="cup-primary" onClick={onGroups}>Encontrar meu grupo</button></>
  :<>
   <p className="community-church"><Church size={20} aria-hidden="true"/>{board.church}</p>
   <PeriodButtons value={period} onChange={next=>{setPeriod(next);setPage(0)}}/>
   {board.mine&&<RankingPosition label="Seu grupo" place={board.mine.place} name={board.mine.name} score={format(board.mine.points)+" pontos"}/>}
   {board.my_group_id&&!board.entries.some(row=>row.mine)&&<button type="button" onClick={openMyGroup}>Ver classificação do meu grupo</button>}
   {board.total===0?<p>Sua igreja ainda não tem grupos de leitura.</p>:<>
    <ol className="community-standing" aria-label="Classificação dos grupos">
     {board.entries.map((row,index)=>{
      const opens=Boolean(row.mine&&board.my_group_id);
      return <li key={index} value={row.place} data-mine={row.mine} data-openable={opens}>
       <span aria-label={row.place+"º lugar"}>{row.place}º</span>
       {opens?<button type="button" onClick={openMyGroup} aria-label={row.name+" · Ver classificação do grupo"}>
        <strong>{row.name}<small>Ver classificação do grupo</small></strong>
       </button>:<strong>{row.name}{row.mine&&<small>Seu grupo</small>}</strong>}
       <b>{format(row.points)} <small>pontos</small></b>
      </li>;
     })}
    </ol>
    <RankingPages page={page} total={board.total} onChange={setPage}/>
   </>}
   <details><summary>Como o grupo ganha pontos?</summary><p>Conclua a leitura da Jornada. Cada dia de leitura vale 100 pontos, mais 20 dentro do prazo. Seus pontos da Jornada no período valem uma vez em cada grupo de que você participa.</p></details>
  </>}
 </div>;
}

function useCommunityGroups(revision:number){
 const [groups,setGroups]=useState<CommunityGroup[]>();
 const [error,setError]=useState("");
 const [retry,reload]=useState(0);
 useEffect(()=>{
  let live=true;
  setError("");
  void readingCommunity<CommunityGroup[]>("my_groups").then(items=>{if(live)setGroups(items)})
   .catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[revision,retry]);
 return {groups,error,reload:()=>reload(n=>n+1)};
}

export function ReadingRankings({onGroups}:{onGroups:()=>void}){
 const [view,setView]=useState<"groups"|"church">("groups");
 const [selected,setSelected]=useState<GroupSelection>();
 const {groups,error,reload}=useCommunityGroups(0);
 if(selected)return <PrivateGroupRanking group={selected} initialPeriod="month" onBack={()=>setSelected(undefined)}/>;
 const memberships=groups?.filter(group=>group.is_member);
 return <div className="cup reading-community">
  {view==="groups"&&<h1><Trophy aria-hidden="true"/> Ranking</h1>}
  <div className="community-actions" role="group" aria-label="Placar que você quer ver">
   <button type="button" aria-pressed={view==="groups"} onClick={()=>setView("groups")}>Meus grupos</button>
   <button type="button" aria-pressed={view==="church"} onClick={()=>setView("church")}>Minha igreja</button>
  </div>
  {view==="church"?<ChurchRanking onGroups={onGroups}/>:<>
   {error?<><p role="alert">{error}</p><button type="button" onClick={reload}>Tentar de novo</button></>
    :!memberships?<p role="status">Carregando seus grupos…</p>
    :memberships.length===0?<><p>Quando você entrar em um grupo de leitura, a classificação aparece aqui.</p>
     <button type="button" className="cup-primary" onClick={onGroups}>Encontrar meu grupo</button></>
    :<ul className="community-group-picker" aria-label="Meus grupos de leitura">
     {memberships.map(group=><li key={group.id}><button type="button" onClick={()=>setSelected(group)}>
      <Users aria-hidden="true"/><span><strong>{group.name}</strong><small>{group.church??"Grupo independente"}</small></span>
      <ChevronRight aria-hidden="true"/>
     </button></li>)}
    </ul>}
  </>}
 </div>;
}

export function ReadingGroups({revision,joined,onCreate,onChurch,onManage,onLeave}:{revision:number;joined:boolean;onCreate:()=>void;onChurch:()=>void;onManage:(id:string)=>void;onLeave:(id:string)=>Promise<void>}){
 const {groups,error,reload}=useCommunityGroups(revision);
 const [search,showSearch]=useState(false);
 const [selected,setSelected]=useState<GroupSelection>();
 const [tracking,setTracking]=useState<string>();
 const [overview,setOverview]=useState(false);
 const isLeader=(group:CommunityGroup)=>group.can_invite&&(group.role==="Líder"||group.role==="Colíder");
 const leading=groups?.filter(isLeader)??[];
 const otherGroups=groups?.filter(group=>(group.is_member||group.can_manage)&&!isLeader(group))??[];
 const leave=async(id:string)=>{await onLeave(id);reload()};
 const tracked=leading.find(group=>group.id===tracking);
 if(tracked)return <GroupLeaderDashboard key={tracked.id} group={tracked} revision={revision}
  onBack={()=>{setTracking(undefined);reload()}} onManage={()=>onManage(tracked.id)}/>;
 if(overview&&leading.length)return <LeadershipOverviewPanel onGroup={setTracking} onBack={()=>setOverview(false)}/>;
 if(selected)return <PrivateGroupRanking group={selected} initialPeriod="month" onBack={()=>setSelected(undefined)}/>;
 return <div className="cup reading-community">
  <h1><Users aria-hidden="true"/> Grupos de leitura</h1>
  {joined&&<p className="community-success" role="status">Você entrou no grupo!</p>}
  <div className="community-actions">
   <button type="button" className="cup-primary" aria-expanded={search} onClick={()=>showSearch(show=>!show)}><Search aria-hidden="true"/>Encontrar um grupo</button>
   <button type="button" onClick={onCreate}>Criar grupo</button>
   <button type="button" onClick={onChurch}><Church aria-hidden="true"/>Minha igreja</button>
  </div>
  {search&&<FindGroup key={revision}/>}
  {leading.length>0&&<section className="community-leadership" aria-label="Painel de liderança">
   <h2><ShieldCheck aria-hidden="true"/> Painel do Líder</h2>
   <button type="button" onClick={()=>setOverview(true)}>Ver desempenho dos meus grupos</button>
   {leading.map(group=><MyGroup key={group.id} group={group} onManage={onManage} onLeave={leave} onRanking={()=>setSelected(group)} onTrack={()=>setTracking(group.id)}/>)}
  </section>}
  <h2>{leading.length?"Outros grupos":"Meus grupos"}</h2>
  {error?<><p role="alert">{error}</p><button type="button" onClick={reload}>Tentar de novo</button></>
   :groups?otherGroups.length?otherGroups.map(group=><MyGroup key={group.id} group={group} onManage={onManage} onLeave={leave} onRanking={()=>setSelected(group)}/>)
    :<p>{leading.length?"Você ainda não participa de outros grupos.":"Você ainda não participa de nenhum grupo."}</p>
   :<p role="status">Carregando seus grupos…</p>}
 </div>;
}

function MyGroup({group,onManage,onLeave,onRanking,onTrack}:{group:CommunityGroup;onManage:(id:string)=>void;onLeave:(id:string)=>Promise<void>;onRanking:()=>void;onTrack?:()=>void}){
 const [points,setPoints]=useState<GroupPoints>();
 const [error,setError]=useState("");
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const leader=group.can_manage;
 useEffect(()=>{
  if(!open)return;
  let live=true;
  void readingCommunity<GroupPoints>("my_points",{group:group.id}).then(data=>{if(live)setPoints(data)})
   .catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[open,group.id]);
 return <article className="community-card" data-leader={leader}>
  <header>{leader?<ShieldCheck aria-hidden="true"/>:<Users aria-hidden="true"/>}<div><h3>{group.name}</h3><p>{group.church?"Grupo da igreja":"Grupo independente"}</p></div>
   {leader&&<strong className="community-role">{group.role}</strong>}</header>
  {group.official!==undefined&&<GroupStatus official={group.official}/>}
  <GroupIdentity group={{hierarchy:group.hierarchy??{},participants:group.participants??[]}}/>
  <div className="community-actions">
   {leader&&<button className="cup-primary" type="button" onClick={()=>onManage(group.id)}>{group.can_invite?"Convidar e ver pedidos":"Gerenciar grupo"}</button>}
   {onTrack&&<button type="button" onClick={onTrack}>Abrir Painel do Líder</button>}
   {group.is_member&&<><button type="button" onClick={onRanking}><Trophy aria-hidden="true"/>Ver classificação do grupo</button>
   <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><BookOpen aria-hidden="true"/>Minha leitura no grupo</button></>}
  </div>
  {open&&<div className="community-actions">
   {points?<p><strong>{format(points.points)} pontos</strong> · {points.days} {points.days===1?"dia lido":"dias lidos"} neste mês.</p>
    :!error&&<p role="status">Carregando sua leitura…</p>}
   {group.role!=="Líder"&&<button type="button" disabled={busy} onClick={async()=>{
    if(!window.confirm("Quer sair deste grupo? Sua Jornada continua normalmente."))return;
    setBusy(true);setError("");
    try{await onLeave(group.id)}catch(e){setError(describe(e))}finally{setBusy(false)}
   }}>Sair do grupo</button>}
  </div>}
  {error&&<p role="alert">{error}</p>}
 </article>;
}

function FindGroup(){
 const [name,setName]=useState("");
 const [query,setQuery]=useState({name:"",page:0});
 const [results,setResults]=useState<GroupResult[]>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!query.name)return;
  let live=true;
  setResults(undefined);setError("");
  void readingCommunity<GroupResult[]>("search",query).then(groups=>{if(live)setResults(groups)})
   .catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[query]);
 async function request(group:GroupResult){
  if(busy)return;
  setBusy(true);setError("");
  try{
   const {state}=await readingCommunity<{state:GroupResult["status"]}>("request",{group:group.id});
   setResults(previous=>previous?.map(item=>item.id===group.id?{...item,status:state}:item));
  }catch(e){setError(describe(e))}finally{setBusy(false)}
 }
 return <section className="community-card" aria-label="Buscar grupos">
  <form className="cup-stack" onSubmit={e=>{e.preventDefault();setQuery({name:name.trim(),page:0})}}>
   <label>Nome do grupo, igreja ou cidade<input value={name} onChange={e=>setName(e.target.value)} maxLength={100} autoComplete="off"/></label>
   <button type="submit" disabled={name.trim().length<2||busy}>Buscar</button>
  </form>
  {error&&<p role="alert">{error}</p>}
  {query.name&&!results&&!error&&<p role="status">Buscando grupos…</p>}
  {results?.length===0&&<p>Nenhum grupo encontrado. Tente outro nome.</p>}
  {!!results?.length&&<p>Ao pedir para entrar, a liderança do grupo verá seu nome no LABGAME.</p>}
  {results?.slice(0,pageSize).map(group=><div className="community-search-result" key={group.id}>
   <strong>{group.name}</strong><p>{[group.church??"Grupo independente",group.city,group.state].filter(Boolean).join(" · ")}</p>
   {group.status?<p role="status">{{member:"Você já participa",pending:"Pedido enviado",declined:"Pedido recusado"}[group.status]}</p>:
    <button type="button" disabled={busy} onClick={()=>void request(group)}>Pedir para entrar</button>}
  </div>)}
  {results&&(query.page>0||results.length>pageSize)&&<nav className="community-actions" aria-label="Páginas da busca">
   <button type="button" disabled={!query.page||busy} onClick={()=>setQuery({...query,page:query.page-1})}>Anterior</button>
   <button type="button" disabled={results.length<=pageSize||busy} onClick={()=>setQuery({...query,page:query.page+1})}>Próxima</button>
  </nav>}
 </section>;
}

export function GroupRequests({group,onChange}:{group:string;onChange?:()=>void}){
 const [open,setOpen]=useState(false);
 const [requests,setRequests]=useState<GroupRequest[]>();
 const [retry,reload]=useState(0);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 useEffect(()=>{
  if(!open)return;
  let live=true;
  setRequests(undefined);setError("");
  void readingCommunity<GroupRequest[]>("requests",{group}).then(items=>{if(live)setRequests(items)})
   .catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[group,open,retry]);
 async function review(reader:string,approve:boolean){
  if(busy)return;
  setBusy(true);setError("");setNotice("");
  try{
   await readingCommunity("review",{group,reader,approve});
   reload(n=>n+1);setNotice(approve?"Pedido aceito. O leitor entrou no grupo.":"Pedido recusado.");
   onChange?.();
  }catch(e){setError(describe(e))}finally{setBusy(false)}
 }
 return <div className="cup-stack">
  <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Pedidos para entrar</button>
  {open&&<>
   {notice&&<p role="status">{notice}</p>}
   {error&&<><p role="alert">{error}</p><button type="button" onClick={()=>reload(n=>n+1)}>Atualizar pedidos</button></>}
   {!requests&&!error&&<p role="status">Carregando pedidos…</p>}
   {requests?.length===0&&<p>Nenhum pedido aguardando resposta.</p>}
   {requests?.map(p=><div className="community-search-result" key={p.reader}><strong>{p.name}</strong>
    <div className="community-actions">
     <button type="button" disabled={busy} onClick={()=>void review(p.reader,true)}>Aceitar pedido</button>
     <button type="button" disabled={busy} onClick={()=>void review(p.reader,false)}>Recusar pedido</button>
    </div>
   </div>)}
  </>}
 </div>;
}
