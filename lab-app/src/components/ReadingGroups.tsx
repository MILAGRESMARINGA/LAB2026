import "./rankings-mobile.css";
import {GlobalRanking} from "./GlobalRanking";
import {ChurchJourney} from "./ChurchJourney";
import {PersonalInvites} from "./GroupDiscovery";
import {useEffect,useRef,useState} from "react";
import {BookOpen,Church,ChevronLeft,ChevronRight,LogOut,Mail,Plus,Search,Trophy,Users} from "lucide-react";
import {currentCupInvite,finishCupInvite} from "../features/cup";
import {readingCommunity,type ChurchStandings,type CommunityGroup,type GroupsHome,type GroupResult,type GroupStandings,type PendingGroupInvite,type WorkspaceGroup} from "../features/reading-community";
import {ReaderPerformancePanel} from "./ReadingPerformance";
import {GroupLeaderDashboard,GroupStatus} from "./GroupLeaderDashboard";
import {GroupCohorts} from "./GroupCohorts";
import {GroupPushControl,GroupReaders} from "./GroupReaders";
import {percentage} from "../features/group-dashboard";
import {CreateReadingGroup,groupKindLabel} from "./CreateReadingGroup";
import {RankingPosition} from "./RankingPosition";
import "./cup.css";
import "./reading-community.css";
import "./groups-workspace.css";

const describe=(error:unknown)=>error instanceof Error?error.message:"Tente novamente.";
const format=(n:number)=>n.toLocaleString("pt-BR");
const pageSize=12;

export function ReadingInvite({onJoin}:{onJoin:()=>void}){
 const [token,setToken]=useState(currentCupInvite);
 const [invite,setInvite]=useState<PendingGroupInvite>();
 const [inviteNotice,setInviteNotice]=useState("");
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
   if(data.request_state==="pending")setInviteNotice("Pedido enviado. Aguarde a aprovação da liderança.");
   if(data.request_state==="declined")setInviteNotice("A liderança não aprovou este pedido de entrada.");
   if(data.joined||data.dismissed||data.request_state){
    finishCupInvite(token);
    const next=currentCupInvite();
    setToken(next===token?null:next);
   }else{setInvite(data);expand(true)}
  }).catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[token,revision]);
 if(!token)return inviteNotice?<section className="cup reading-invite community-card" aria-label="Pedido de entrada">
  <p role="status">{inviteNotice}</p><button type="button" onClick={()=>setInviteNotice("")}>Fechar aviso</button>
 </section>:null;
 async function respond(action:"request_shared_invite"|"decline"){
  if(!token||busy)return;
  setBusy(true);setError("");
  try{
   const response=await readingCommunity<PendingGroupInvite>(action,{token});
   finishCupInvite(token);
   const next=currentCupInvite();
   setInvite(undefined);
   setToken(next===token?null:next);
   if(action==="request_shared_invite"&&response.joined)onJoin();
   else if(action==="request_shared_invite"&&response.request_state==="pending")setInviteNotice("Pedido enviado. Aguarde a aprovação da liderança.");
   else if(action==="request_shared_invite"&&response.request_state==="declined")setInviteNotice("A liderança não aprovou este pedido de entrada.");
  }catch(e){setError(describe(e))}finally{setBusy(false)}
 }
 return <section className="cup reading-invite community-card" aria-label="Convite para grupo de leitura">
  <header><Mail aria-hidden="true"/><strong>{invite?.name?"Convite para "+invite.name:"Convite para grupo de leitura"}</strong></header>
  {error&&<p role="alert">{error}</p>}
  {!invite?<div className="community-actions">
   {error?<><button type="button" onClick={()=>reload(n=>n+1)}>Tentar de novo</button><button type="button" onClick={()=>{
    finishCupInvite(token);const next=currentCupInvite();setToken(next===token?null:next);
   }}>Fechar convite</button></>:<p role="status">Carregando convite…</p>}
  </div>:expanded?<><p>{invite.church??"Grupo independente"} · A liderança precisa aprovar seu pedido antes da entrada.</p>
   <div className="community-actions"><button type="button" className="cup-primary" disabled={busy} onClick={()=>void respond("request_shared_invite")}>Solicitar entrada</button>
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

function PrivateGroupRanking({group,initialPeriod,onBack}:{group:GroupSelection;initialPeriod:RankingPeriod;onBack?:()=>void}){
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
  {onBack&&<button type="button" className="community-back" onClick={onBack}><ChevronLeft aria-hidden="true"/>Voltar</button>}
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
 const [view,setView]=useState<"groups"|"church"|"world">("groups");
 const [selected,setSelected]=useState<GroupSelection>();
 const {groups,error,reload}=useCommunityGroups(0);
 if(selected)return <PrivateGroupRanking group={selected} initialPeriod="month" onBack={()=>setSelected(undefined)}/>;
 const memberships=groups?.filter(group=>group.is_member);
 return <div className="cup reading-community rankings-mobile">
  {view!=="church"&&<h1><Trophy aria-hidden="true"/> Ranking</h1>}
  <div className="community-actions ranking-sections" role="group" aria-label="Placar que você quer ver">
   <button type="button" aria-pressed={view==="groups"} onClick={()=>setView("groups")}>Meus grupos</button>
   <button type="button" aria-pressed={view==="church"} onClick={()=>setView("church")}>Minha igreja</button>
   <button type="button" aria-pressed={view==="world"} onClick={()=>setView("world")}>Global</button>
  </div>
  {view==="world"?<GlobalRanking/>:view==="church"?<ChurchRanking onGroups={onGroups}/>:<>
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

export function ReadingGroups({revision,joined,onChanged,onRead,onLeave,openingGroup,onOpened}:{
 openingGroup?:string;onOpened?:()=>void;revision:number;joined:boolean;onChanged:()=>void;onRead:()=>void;onLeave:(id:string)=>Promise<void>;
}){
 const [home,setHome]=useState<GroupsHome>();
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [retry,reload]=useState(0);
 const [churchFlow,setChurchFlow]=useState(false);
 const [search,showSearch]=useState(false);
 const [creating,showCreation]=useState(false);
 const [selected,setSelected]=useState<string>();
 const [groupRanking,setGroupRanking]=useState(false);
 const [cohortOpen,setCohortOpen]=useState(false);
 useEffect(()=>{if(openingGroup){setCohortOpen(false);setSelected(openingGroup);onOpened?.()}},[openingGroup,onOpened]);
 const group=home?.groups.find(item=>item.id===selected);
 const back=()=>{setSelected(undefined);setGroupRanking(false);setCohortOpen(false);setError("");window.scrollTo(0,0)};
 const openGroup=(id:string,cohorts=false)=>{showCreation(false);setGroupRanking(false);setCohortOpen(cohorts);setSelected(id);window.scrollTo(0,0)};

 useEffect(()=>{
  let live=true;
  void readingCommunity<GroupsHome>("groups_list").then(data=>{if(live)setHome(data)})
   .catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[revision,retry]);

 async function leave(){
  if(!group||busy||!window.confirm(`Sair de ${group.name}? Suas leituras, vidas e XP serão preservados.`))return;
  setBusy(true);setError("");
  try{await onLeave(group.id);back();onChanged()}
  catch(e){setError(describe(e))}
  finally{setBusy(false)}
 }

 if(churchFlow)return <ChurchJourney onChanged={onChanged} onClose={()=>{setChurchFlow(false);showCreation(false)}} onSkip={()=>{setChurchFlow(false);showCreation(false);onRead()}}/>;
 if(creating&&home)return <CreateReadingGroup onLink={()=>setChurchFlow(true)} church={home.church} onCreated={onChanged} onOpen={openGroup} onBack={()=>showCreation(false)}/>;
 if(selected&&!group&&!error)return <p className="groups-workspace" role="status">Abrindo grupo…</p>;
 if(group?.can_invite&&groupRanking)return <PrivateGroupRanking key={`rank-${group.id}`} group={{id:group.id,name:group.name}} initialPeriod="week" onBack={()=>setGroupRanking(false)}/>;
 if(group?.can_invite)return <GroupLeaderDashboard key={group.id} group={group} revision={revision} initialArea={cohortOpen?"cohorts":"participants"} onBack={back} onChanged={onChanged} onOpenRanking={()=>setGroupRanking(true)}/>;
 if(group)return <section className="cup reading-community groups-workspace">
  <button type="button" className="community-back" onClick={back}><ChevronLeft aria-hidden="true"/>Voltar aos grupos</button>
  <header className="group-detail-header">
   <h1>{group.name}</h1>
   {group.church&&<p>{group.church}</p>}
   <GroupStatus official={Boolean(group.official)} formed={group.formed}/>
  </header>
  <button type="button" className="cup-primary" onClick={onRead}><BookOpen aria-hidden="true"/>Ir para a leitura</button>
  <PrivateGroupRanking group={{id:group.id,name:group.name}} initialPeriod="week"/>
  {group.is_member&&<details className="group-cohort-participant" open={cohortOpen} onToggle={e=>setCohortOpen(e.currentTarget.open)}>
   <summary>Turmas e acompanhamento do grupo</summary>
   <GroupCohorts key={group.id} group={group}/>
  </details>}
  <details className="group-reader-detail"><summary>Lista completa de participantes</summary>
   <GroupReaders key={group.id} group={group.id} revision={revision}/>
  </details>
  <GroupPushControl/>
  {error&&<p role="alert">{error}</p>}
  {group.role!=="Líder"&&<button type="button" className="community-back group-leave" disabled={busy} onClick={()=>void leave()}>
   <LogOut size={17} aria-hidden="true"/>Sair do grupo
  </button>}
 </section>;
 return <section className="cup reading-community groups-workspace" aria-label="Grupos">
  <header className="group-list-header">
   <h1>Grupos</h1>
   <button type="button" className="cup-primary" onClick={()=>showCreation(true)} disabled={!home}><Plus aria-hidden="true"/>Criar grupo</button>
  </header>
  {joined&&<p className="community-success" role="status">Você entrou no grupo!</p>}
  <button type="button" className="community-back" aria-expanded={search} onClick={()=>showSearch(show=>!show)}>
   <Search size={18} aria-hidden="true"/>Encontrar grupo
  </button>
  <button className="community-back" onClick={()=>setChurchFlow(true)}><Church size={18}/>Igreja ou congregação</button>
  <PersonalInvites onChanged={onChanged}/>
  {search&&<FindGroup key={revision}/>}
  {error&&<p role="alert">{error} <button type="button" onClick={()=>{setError("");reload(n=>n+1)}}>Tentar novamente</button></p>}
  {!home&&!error&&<p role="status">Carregando seus grupos…</p>}
  {home?.groups.length===0&&<p className="group-empty">Você ainda não participa de um grupo.</p>}
  {!!home?.groups.length&&<ul className="group-workspace-list" aria-label="Meus grupos">
   {home.groups.map(item=><li key={item.id}>
    <button type="button" className="group-list-card" aria-label={item.name} onClick={()=>openGroup(item.id)}>
     <span className="group-card-mark"><Users size={20} aria-hidden="true"/></span>
     <span className="group-card-body">
      <strong>{item.name}</strong>
      <small>{groupKindLabel(item.kind)} · {item.member_count} {item.member_count===1?"pessoa":"pessoas"}{item.can_invite?` · ${item.role}`:""}</small>
      {item.can_invite&&item.week!==null&&<small className="group-week-score">{percentage(item.week)} de leitura na semana</small>}
     </span>
     <ChevronRight size={18} aria-hidden="true"/>
    </button>
   </li>)}
  </ul>}
 </section>;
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
   const {state}=await readingCommunity<{state:GroupResult["status"]}>("request",{group:group.id,code:query.name});
   setResults(previous=>previous?.map(item=>item.id===group.id?{...item,status:state}:item));
  }catch(e){setError(describe(e))}finally{setBusy(false)}
 }
 return <section className="community-card" aria-label="Buscar grupos">
  <form className="cup-stack" onSubmit={e=>{e.preventDefault();setQuery({name:name.trim(),page:0})}}>
   <label>Nome do grupo, igreja, congregação ou código<input value={name} onChange={e=>setName(e.target.value)} maxLength={100} autoComplete="off"/></label>
   <button type="submit" disabled={name.trim().length<2||busy}>Buscar</button>
  </form>
  {error&&<p role="alert">{error}</p>}
  {query.name&&!results&&!error&&<p role="status">Buscando grupos…</p>}
  {results?.length===0&&<p>Nenhum grupo encontrado. Tente outro nome.</p>}
  {!!results?.length&&<p>Seu nome será mostrado à liderança.</p>}
  {results?.slice(0,pageSize).map(group=><div className="community-search-result" key={group.id}>
   <strong>{group.name}</strong><p>{[groupKindLabel(group.kind),group.church,group.leader].filter(Boolean).join(" · ")}</p>
   {group.status?<p role="status">{{member:"Você já participa",pending:"Aguardando aprovação",declined:"Pedido recusado"}[group.status]}</p>:
    <button type="button" disabled={busy} onClick={()=>void request(group)}>Solicitar entrada</button>}
  </div>)}
  {results&&(query.page>0||results.length>pageSize)&&<nav className="community-actions" aria-label="Páginas da busca">
   <button type="button" disabled={!query.page||busy} onClick={()=>setQuery({...query,page:query.page-1})}>Anterior</button>
   <button type="button" disabled={results.length<=pageSize||busy} onClick={()=>setQuery({...query,page:query.page+1})}>Próxima</button>
  </nav>}
 </section>;
}

export {GroupRequests} from "./GroupRequests";
