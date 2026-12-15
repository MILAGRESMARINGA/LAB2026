import {lazy,Suspense,useEffect,useState} from "react";
import type {ReactNode} from "react";
import {ChevronLeft,ChevronRight,Users,UserRound,Trophy,Swords,Church,BarChart3,BookOpen} from "lucide-react";
import {cup,hasCupInvite} from "../features/cup";
import {CupChurch} from "./CupChurch";
import {PlayerSocial} from "./PlayerSocial";
import {ReadingRhythm} from "./ReadingRhythm";
import {CupDashboard} from "./CupDashboard";
import {CupAwards} from "./CupAwards";
import {CupDuels} from "./CupDuels";
import "./cup.css";
import "./demo-reference.css";

const RankingDemo=lazy(()=>import("./RankingDemo").then(({RankingDemo})=>({default:RankingDemo})));

type Area="world"|"community"|"personal";
type View=Area|"my_group"|"menu"|"church"|"dashboard"|"awards"|"duels"|"enroll"|"classic";
type Region={alias:string;country:string;state:string;city:string};
type Team={id:string;name:string};
type ReaderGroup=Team&{church:string|null;can_manage?:boolean};
type Home={me:Region|null;groups:Team[];church:(Team&{role:string})|null;pending:number;manager:boolean};
type Challenge={opponent:string;label:string;scope:string;period:string;context:string|null;start:string;source?:string};
type Entry={name:string;place:number;score:number;days:number;members:number;rate:number;mine:boolean;opponent?:string;source?:string;player?:string;origin?:string;church?:string};
type Board={start:string;entries:Entry[];total:number;page:number;mine:null|{name:string;page:number;place:number;score:number;gap?:number}};
type Progress={start:string;place:number|null;points:number;today:number;days:number;read:boolean;hits:number;questions:number;studies:number;videos:number;previous:number|null;streak:number;best:number};
const periods={day:"Hoje",week:"Esta semana",month:"Este mês",quarter:"Trimestre",year:"Ano",all:"Histórico"};
const uf="AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const message=(e:unknown)=>e instanceof Error?e.message:"Tente novamente.";
const format=(n:number)=>n.toLocaleString("pt-BR",{maximumFractionDigits:2});
function capacity(){
 if(typeof window==="undefined")return 4;
 const h=window.innerHeight;
 return Math.max(1,Math.min(8,Math.floor((h-(window.innerWidth<360?435:405))/92)));
}
function Enrollment({me,done}:{me:Region|null;done:(active:boolean)=>void}){
 const [person,setPerson]=useState(me??{alias:"",country:"BR",state:"",city:""});
 const [agreed,agree]=useState(false);
 const [busy,lock]=useState(false);
 const [error,fail]=useState("");
 const [leave,confirm]=useState(false);
 async function save(active:boolean){
  lock(true);fail("");
  try{await cup(active?"enroll":"withdraw",active?{...person,consent:agreed}:{});done(active)}
  catch(e){fail(message(e))}finally{lock(false)}
 }
 if(leave)return <div className="cup-stack"><h2>Sair das competições?</h2>
  <p>Seu apelido sairá dos placares e os duelos em andamento serão cancelados. Sua leitura, XP e vínculos com o grupo continuam. Para se inscrever novamente, aguarde sete dias. O ranking de leitura do grupo tem permissão separada no Perfil.</p>
  <button onClick={()=>confirm(false)}>Continuar inscrito</button>
  <button disabled={busy} onClick={()=>void save(false)}>Confirmar saída</button>{error&&<p role="alert">{error}</p>}</div>;
 return <form className="cup-stack" onSubmit={e=>{e.preventDefault();void save(true)}}>
  <h2>{me?"Minha inscrição":"Entrar no campeonato"}</h2>
  <p>Escolha como quer aparecer no ranking. Você pode participar com ou sem igreja ou grupo.</p>
  <label>Apelido público único<input value={person.alias} autoComplete="off" required minLength={2} maxLength={32} placeholder="Como quer aparecer?" onChange={e=>setPerson({...person,alias:e.target.value})}/></label>
  <label>País · sigla de 2 letras<input value={person.country} required maxLength={2} pattern="[A-Z]{2}" onChange={e=>setPerson({...person,country:e.target.value.toUpperCase(),state:"",city:""})}/></label>
  <label>Estado (opcional){person.country==="BR"?<select value={person.state} onChange={e=>setPerson({...person,state:e.target.value,city:""})}>
   <option value="">Selecionar estado</option>{uf.map(s=><option key={s}>{s}</option>)}</select>:<input maxLength={60} value={person.state} onChange={e=>setPerson({...person,state:e.target.value,city:""})}/>}</label>
  {person.state&&<label>Cidade (opcional)<input maxLength={80} value={person.city} onChange={e=>setPerson({...person,city:e.target.value})}/></label>}
  <label className="cup-check"><input type="checkbox" required checked={agreed} onChange={e=>agree(e.target.checked)}/>
   Autorizo exibir meu apelido, pontos e dias lidos, incluindo o histórico anterior à inscrição, aos participantes do aplicativo, inclusive nos placares da região informada e das minhas comunidades. Posso sair quando quiser.</label>
  <p>O apelido não pode se repetir e pode conter letras e números. Use um nome sem dados pessoais.</p>
  {error&&<p role="alert">{error}</p>}
  <button className="cup-primary" disabled={!agreed||busy}>{me?"Salvar inscrição":"Confirmar inscrição"}</button>
  {me&&<button type="button" onClick={()=>confirm(true)}>Sair das competições</button>}
 </form>
}

function Period({value,change}:{value:string;change:(v:string)=>void}){
 return <select aria-label="Temporada" value={value} onChange={e=>change(e.target.value)}>{Object.entries(periods).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
}

function Personal({stats,go,read}:{stats:Progress;go:(to:View)=>void;read:()=>void}){
 return <div className="cup-stack">
  <p>Hoje · {stats.today} de 180 pontos</p>
  <div className="cup-metrics">{[
   ["Dias lidos",stats.days],["Sequência atual",stats.streak],["Recorde",stats.best],["Estudos",stats.studies],
   ["Acertos",stats.hits+" de "+stats.questions],["Vídeos",stats.videos]
  ].map(([k,v])=><div key={k}><strong>{v}</strong>{k}</div>)}</div>
  {stats.streak>0&&<p>{stats.streak===1?"Primeiro dia de leitura registrado.":"Você já leu por "+stats.streak+" dias seguidos."} {stats.streak%7===0?"Uma semana completa!":"Faltam "+(7-stats.streak%7)+" para completar mais uma semana."}</p>}
  {stats.previous!==null&&<p>Período anterior completo · {format(stats.previous)} pontos</p>}
  {stats.read?<button className="cup-primary" onClick={()=>go("duels")}>Perguntas do dia</button>:<button className="cup-primary" onClick={read}><BookOpen/>Continuar a leitura</button>}
  <button onClick={()=>go("awards")}>Minhas conquistas</button>
 </div>
}

export function Cup({classic,read,openCommunity}:{openCommunity:boolean;classic:ReactNode;read:()=>void}){
 const [demo,setDemo]=useState(false);
 const [enrollFromIndividual,setEnrollFromIndividual]=useState(false);
 const [group,setGroup]=useState<ReaderGroup|null>(null);
 const [manageGroup,setManageGroup]=useState<string>();
 const [myGroups,setMyGroups]=useState<ReaderGroup[]>();
 const [view,setView]=useState<View>(()=>openCommunity||hasCupInvite()?"church":"world");
 const [home,setHome]=useState<Home>();
 const [refresh,reload]=useState(0);
 const [period,season]=useState("month");
 const [size,resize]=useState(capacity);
 const [page,turn]=useState(0);
 const [error,setError]=useState("");
 const [fatal,setFatal]=useState("");
 const [data,setData]=useState<{id:string;board?:Board;stats?:Progress}>();
 const [challenge,invite]=useState<Challenge>();
 const [notice,tell]=useState("");
 const [social,setSocial]=useState<{player?:string}>();
 const again=()=>reload(n=>n+1);
 const listing=view==="world"||view==="community"||view==="my_group";
 const main=listing||view==="personal";
 const showingDemo=listing&&demo;
 const region=home?.me;
 const hasGroup=Boolean(home?.groups.length);
 const scope=view==="community"?"church_teams":view==="my_group"?"gc":"world";
 const ctx=view==="community"?home?.church?.id??null:view==="my_group"?group?.id??null:null;
 const missing=(view==="community"||view==="my_group")&&!ctx;
 const groups=myGroups??home?.groups.map(g=>({...g,church:null}))??[];
 const id=JSON.stringify([view,scope,period,ctx,size,page,refresh,showingDemo]);
 function go(v:View){
  turn(0);setDemo(false);setError("");tell("");setView(v);
  if(v!=="duels")invite(undefined);
  if(v!=="enroll")setEnrollFromIndividual(false);
  if(v!=="church"&&v!=="dashboard")setManageGroup(undefined);
 }
 useEffect(()=>{
  const update=()=>resize(capacity());
  window.addEventListener("resize",update);return ()=>window.removeEventListener("resize",update)
 },[]);
 useEffect(()=>{
  let current=true;
  void cup<Home>("home").then(h=>{if(current){setHome(h);setFatal("")}}).catch(e=>{if(current)setFatal(message(e))});
  return ()=>{current=false};
 },[refresh]);
 useEffect(()=>{
  if(view!=="personal")return;
  let current=true;
  void cup<ReaderGroup[]>("church_my_groups").then(rows=>{if(current)setMyGroups(rows)}).catch(()=>{if(current)setMyGroups(undefined)});
  return()=>{current=false};
 },[view,refresh]);
 useEffect(()=>{
  let current=true;setError("");
  if(!home||!main||showingDemo||listing&&missing)return;
  const request=view==="personal"?cup<Progress>("progress",{period}).then(stats=>({stats,id})):
    cup<Board>("board",{scope,period,context:ctx,size,page}).then(board=>({board,id}));
  void request.then(d=>{if(current)setData(d)}).catch(e=>{if(current)setError(message(e))});
  return ()=>{current=false}
 },[home,id]);
 useEffect(()=>{
  document.querySelector(".ranking-panel")?.scrollIntoView?.({block:"nearest",behavior:"instant"});
  if(typeof window!=="undefined"&&window.scrollY>0)window.scrollTo({top:0,behavior:"instant"});
 },[view,page,scope,period,ctx]);
 const board=data?.id===id?data.board:undefined;
 const stats=data?.id===id?data.stats:undefined;
 const pages=board?Math.ceil(board.total/size):0;
 const total=board?.total??0;
 const retry=<button onClick={again}>Tentar novamente</button>;
 if(view==="classic")return <><div className="cup"><button onClick={()=>go("world")}><ChevronLeft/>Campeonatos</button></div>{classic}</>;
 if(fatal)return <div className="cup cup-stack"><p role="alert">{fatal}</p>{retry}<button onClick={()=>go("classic")}>Ranking de leitura do grupo</button></div>;
 if(!home)return <p role="status">Abrindo campeonatos…</p>;
 if(social)return <div className="cup"><PlayerSocial player={social.player} onClose={()=>setSocial(undefined)}/></div>;
 const nav=(dest:View,title:string,icon:ReactNode)=><button onClick={()=>go(dest)}>{icon}{title}</button>;
 return <div className="cup cup-ranking">
  <div className="cup-head">
   {main?<h1><Trophy aria-hidden="true"/>Ranking</h1>:<button onClick={()=>go(view==="menu"?"world":"menu")}><ChevronLeft/>{view==="menu"?"Ranking":"Voltar"}</button>}
   {view!=="menu"&&<button className="cup-more" onClick={()=>go("menu")}>Mais opções{home.pending>0&&<b>{home.pending}</b>}</button>}
  </div>
  {notice&&<p role="status">{notice}</p>}
  {main&&!showingDemo&&home.pending>0&&<button className="cup-self" onClick={()=>go("duels")}>Duelo aguardando você · Abrir</button>}
  {main&&<>
   <div className="cup-tabs" role="group" aria-label="Modalidade">
    <button aria-pressed={view==="world"} onClick={()=>go("world")}>Global</button>
    <button aria-pressed={view!=="world"} onClick={()=>go("personal")}>Individual</button>
   </div>
   {showingDemo&&<button type="button" onClick={()=>{setDemo(false);turn(0)}}>Voltar ao placar oficial</button>}
   {showingDemo?<Suspense fallback={<p role="status">Carregando exemplo de ranking…</p>}>
    <RankingDemo key={view} area={view==="world"?"world":"community"} size={size}/>
   </Suspense>:<>
   {view==="community"&&home.church&&<><h2>{home.church.name}</h2>{nav("church","Abrir Minha igreja",<Church/>)}</>}
   {view==="my_group"&&group&&<div className="cup-local-heading"><button type="button" onClick={()=>go("personal")}><ChevronLeft/>Meus grupos</button><h2>{group.name}</h2><p>{group.church??"Grupo independente"}</p>
    <p>Seu placar neste GC conta desde o dia em que você entrou. Compare a semana ou o mês sem alterar sua etapa de leitura.</p>
    {group.can_manage&&<>
     <button type="button" onClick={()=>{setManageGroup(group.id);go("dashboard")}}>Acompanhar leitores</button>
     <button type="button" onClick={()=>{setManageGroup(group.id);go("church")}}>Gerenciar este grupo</button>
    </>}
   </div>}
   {view==="community"&&<button type="button" onClick={()=>go("personal")}><ChevronLeft/>Voltar ao Individual</button>}
   {!(listing&&missing)&&<div className="cup-filters"><Period value={period} change={v=>{season(v);turn(0)}}/></div>}
   {listing&&missing?<div className="cup-stack"><p>Solicite vínculo com a sua igreja para ver a classificação dos grupos dela.</p>
    {nav("church","Encontrar minha igreja",<Church/>)}</div>
   :error?<><p role="alert">{error}</p>{retry}</>:stats?<div className="cup-stack">
    <div className="cup-summary"><span>{stats.place?"Você está em "+stats.place+"º no Global":"Sua pontuação"}</span><strong>{format(stats.points)} pontos</strong></div>
    {!region&&<button type="button" onClick={()=>{setEnrollFromIndividual(true);go("enroll")}}><Trophy/>Participar do ranking individual</button>}
    <section className="cup-stack" aria-label="Meus grupos"><h2>Meus grupos</h2>
     {groups.length?groups.map(g=><button type="button" className="official-group-card" key={g.id} onClick={()=>{setGroup(g);go("my_group")}}>
      <Users aria-hidden="true"/><span><strong>{g.name}</strong>{myGroups&&<small>{g.church??"Grupo independente"}</small>}</span><ChevronRight aria-hidden="true"/>
     </button>):<p>Você ainda não participa de um grupo.</p>}
     {nav("community",home.church?"Minha igreja · "+home.church.name:"Minha igreja",<Church/>)}
    </section>
    <details className="official-reading-details"><summary>Minha leitura e conquistas</summary><ReadingRhythm/><Personal stats={stats} go={go} read={read}/></details>
   </div>:!board?<p role="status">Calculando classificação…</p>:<>
    {board.mine&&<button className="cup-self" onClick={()=>turn(board.mine!.page)}>
     <span>{view==="world"?"Você está em "+board.mine.place+"º":board.mine.place+"º · "+board.mine.name}</span><strong>{format(board.mine.score)} pts</strong>
    </button>}
    {!region&&<button className="cup-primary cup-join" onClick={()=>go("enroll")}>Participar do ranking</button>}
    {total===0?<p className="cup-empty">{["teams","churches","church_teams","coord"].includes(scope)?"Ainda não há equipes elegíveis. São necessários ao menos três leitores inscritos por equipe.":"Ainda não há leitores inscritos nesta classificação."}</p>:<>
     <div className="rank-range"><span>{total} {total===1?"inscrição":"inscrições"}</span>
      <span role="status">{board.page*size+1} a {Math.min(total,(board.page+1)*size)}</span></div>
     <ol className="rank-board" aria-label="Resultados" start={board.page*size+1} data-single={total===1}>
      {board.entries.map((e,i)=><li key={i} value={e.place} className={e.mine?"cup-mine":""}>
       <strong className="rank-place" data-place={e.place} aria-label={e.place+"º lugar"}>{e.place<=3?<span aria-hidden="true">{["🥇","🥈","🥉"][e.place-1]}</span>:e.place}</strong>
       <div className="rank-record">
        <div className="rank-line">{e.player?<button className="rank-reader-link" type="button" onClick={()=>setSocial({player:e.player})}>{e.name}</button>:<strong>{e.name}</strong>}<b>{format(e.score)} pts</b></div>
        <div className="rank-stats">{e.members?e.members+" leitores · "+format(e.rate)+"% de participação":e.days+(e.days===1?" dia lido":" dias lidos")}</div>
        {(e.origin||e.church)&&<small className="rank-stats">{[e.origin,e.church].filter(Boolean).join(" · ")}</small>}
        {e.opponent&&<button className="cup-challenge" onClick={()=>{invite({opponent:e.opponent!,label:e.name,scope,period,start:board.start,context:ctx,source:e.source});go("duels")}}>Desafiar para duelo</button>}
       </div>
      </li>)}
     </ol>
     {pages>1&&<nav className="rank-pager" aria-label="Páginas de resultados">
      <button disabled={board.page===0} onClick={()=>turn(board.page-1)}><ChevronLeft/>Anterior</button>
      <span>{board.page+1} de {pages}</span>
      <button disabled={board.page+1>=pages} onClick={()=>turn(board.page+1)}>Próxima<ChevronRight/></button>
     </nav>}
    </>}
    <button type="button" onClick={again}>Atualizar classificação</button>
    {board.mine&&["churches","teams","church_teams","coord"].includes(scope)&&<p>Você representa {board.mine.name}. Cada dia de leitura conta para a equipe.</p>}
    {!!board.mine?.gap&&<p>Faltam {format(board.mine.gap)} pontos para empatar com o pódio.</p>}
   </>}
  </>}
  </>}
  {view==="menu"&&<div className="cup-stack">
    <h2>Campeonatos</h2>
    {nav("enroll",region?"Minha inscrição":"Participar do ranking",<UserRound/>)}
    {nav("church","Igrejas, grupos e convites",<Church/>)}
    <button type="button" onClick={()=>{go("world");setDemo(true)}}><BarChart3 aria-hidden="true"/>Ver ranking de exemplo</button>
    <button type="button" onClick={()=>setSocial({})}><Users aria-hidden="true"/>Conversas e privacidade do jogador</button>
    {home.manager&&nav("dashboard","Painel da liderança",<BarChart3/>)}
    {nav("duels","Perguntas e duelos"+(home.pending?" · "+home.pending:""),<Swords/>)}
    {nav("awards","Ligas, copa e conquistas",<Trophy/>)}
    {hasGroup&&nav("classic","Ranking de leitura do grupo · XP",<Users/>)}
    <details><summary>Como pontuar?</summary>
     <p>A leitura completa vale 100 pontos, mais 20 no prazo. Um estudo validado vale 15 e um vídeo confirmado vale 10. Cada acerto vale 5 e acertar as cinco perguntas rende mais 10. Limite diário de 180 pontos. O XP continua separado.</p>
     <p>Os campeonatos usam o horário de Brasília. Leitores com a mesma pontuação podem se desafiar em perguntas sobre leituras em comum. Grupos e igrejas disputam por seus representantes.</p>
     <p>Equipes com pelo menos três inscritos competem por participação (50%), constância (25%), acertos (15%) e estudos (10%). O elenco da temporada fica fixo ao final do dia de abertura.</p>
    </details>
  </div>}
  {view==="enroll"&&<Enrollment me={home.me} done={active=>{again();go(active&&enrollFromIndividual?"personal":"world");tell(active?"Inscrição confirmada.":"Você saiu das competições.")}}/>}
  {view==="church"&&<CupChurch onChange={again} initialTab={manageGroup?"groups":"church"} initialGroup={manageGroup}/>}
  {view==="dashboard"&&<CupDashboard initialGroup={manageGroup}/>}
  {view==="awards"&&(region?<CupAwards/>:<div className="cup-stack"><p>Inscreva-se para participar das ligas e ganhar prêmios.</p>{nav("enroll","Participar do ranking",<UserRound/>)}</div>)}
  {view==="duels"&&(region?<CupDuels challenge={challenge} onChange={again}/>:<div className="cup-stack">
   <p>Inscreva-se para responder às perguntas e disputar desempates da classificação.</p>{nav("enroll","Participar do ranking",<UserRound/>)}</div>)}
 </div>
}

