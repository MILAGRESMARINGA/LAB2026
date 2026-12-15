import {rankingCount} from "../domain/ranking-window";
import {useEffect,useState} from "react";
import {ChevronLeft,ChevronRight,Crown,ShieldCheck,UserRound,Users} from "lucide-react";
import {listReadingGroups,type ReadingGroup} from "../features/groups";
import {getGameRanking,getGCLeague,type GCLeagueEntry,type LabRankingEntry} from "../features/lab-game";
import {getV2GroupRanking,getV2GCLeague} from "../features/journey-v2";

type Props={v2?:boolean;onGroups:()=>void;onProfile:()=>void};
type Result={kind:"league";rows:GCLeagueEntry[]}|{kind:"members";rows:LabRankingEntry[]};

export function GroupRankings({v2=false,onGroups,onProfile}:Props){
 const [groups,setGroups]=useState<ReadingGroup[]|null>(null);
 const [selected,setSelected]=useState("");
 const [league,setLeague]=useState(false);
 const [failure,setFailure]=useState(false);
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  let active=true;
  void listReadingGroups().then(data=>{
   if(active)setGroups(data);
  }).catch(()=>{if(active)setFailure(true)});
  return()=>{active=false};
 },[reload]);
 if(failure)return <><p role="alert">Não foi possível consultar seus grupos.</p>
  <button type="button" className="secondary-cta" onClick={()=>{setFailure(false);setReload(n=>n+1)}}>Tentar novamente</button></>;
 if(!groups)return <p role="status">Consultando seus grupos…</p>;
 const group=groups.find(g=>g.id===selected)??groups[0];
 if(!group)return <><p>Participe de um grupo de crescimento para acompanhar a classificação.</p>
  <button type="button" className="secondary-cta" onClick={onGroups}>Abrir grupos</button></>;
 const participating=groups.some(g=>g.competition_opt_in);
 return <>
  <div className="ranking-tabs" role="group" aria-label="Tipo de classificação">
   <button type="button" aria-pressed={!league} onClick={()=>setLeague(false)}>Individual · Meu grupo</button>
   <button type="button" aria-pressed={league} onClick={()=>setLeague(true)}>Liga de grupos</button>
  </div>
  {league?<p className="rank-note">Classificação semanal por constância dos grupos inscritos.</p>:<>
   <label className="rank-picker">Meu grupo
    <select value={group.id} onChange={e=>setSelected(e.target.value)}>
     {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
    </select>
   </label>
   <p className="rank-note"><ShieldCheck aria-hidden="true" size={17}/>Só aparecem leitores que autorizaram a participação.</p>
  </>}
  {league&&!participating?<p>Nenhum dos seus grupos está inscrito na Liga de Constância.</p>:
   <RankingRows v2={v2} key={(v2?"v2:":"v1:")+(league?"league":group.id)} groupId={league?null:group.id}/>}
  <button className="rank-link" type="button" onClick={league?onGroups:onProfile}>
   {league?<Users size={18} aria-hidden="true"/>:<UserRound size={18} aria-hidden="true"/>}
   {league?"Abrir grupos":"Meu perfil"}
  </button>
 </>;
}

// Reserve space for navigation, filters and page controls. Keep scrolling available
// for zoomed text, long names and unusually short displays.
function pageCapacity(){
 if(typeof window==="undefined")return 5;
 const compact=window.innerWidth<360;
 const reserved=compact?450:465;
 const cardHeight=compact?94:84;
 return Math.max(1,Math.min(window.innerWidth<1000?6:10,Math.floor((window.innerHeight-reserved)/cardHeight)));
}

function position(rank:number){
 return <strong className="rank-place" data-place={rank} aria-label={"Posição "+rank}>
  {rank===1&&<Crown size={17} aria-hidden="true"/>}#{rank}
 </strong>;
}

// Remount on each scope change so previous private results are never displayed under a different GC.
function RankingRows({groupId,v2}:{groupId:string|null;v2:boolean}){
 const [result,setResult]=useState<Result|null>(null);
 const [failed,setFailed]=useState(false);
 const [attempt,setAttempt]=useState(0);
 const [size,setSize]=useState(pageCapacity);
 const [anchor,setAnchor]=useState(0);
 useEffect(()=>{
  const update=()=>setSize(pageCapacity());
  window.addEventListener("resize",update);
  return ()=>window.removeEventListener("resize",update);
 },[]);
 useEffect(()=>{
  let active=true;
  async function load():Promise<Result>{
   if(groupId===null){
    const rows=await (v2?getV2GCLeague():getGCLeague());
    return {kind:"league",rows:[...rows].sort((a,b)=>a.rank_position-b.rank_position)};
   }
   return {kind:"members",rows:await (v2?getV2GroupRanking(groupId):getGameRanking(groupId))};
  }
  void load().then(r=>{if(active)setResult(r)}).catch(()=>{if(active)setFailed(true)});
  return()=>{active=false};
 },[groupId,attempt,v2]);
 if(failed)return <><p role="alert">Não foi possível consultar a classificação.</p>
  <button type="button" className="secondary-cta" onClick={()=>{setFailed(false);setAttempt(n=>n+1)}}>Tentar novamente</button></>;
 if(!result)return <p role="status">Carregando a classificação…</p>;
 if(!result.rows.length)return <p role="status">{result.kind==="league"?"Nenhum grupo elegível nesta semana.":"Ainda não há leitores classificados neste grupo."}</p>;
 const total=result.rows.length;
 const shown=rankingCount(total);
 const pages=Math.ceil(shown/size);
 const page=Math.min(pages-1,Math.floor(anchor/size));
 const start=page*size;
 const end=Math.min(shown,start+size);
 const count=total+(result.kind==="members"?(total===1?" leitor":" leitores"):(total===1?" grupo":" grupos"));
 return <>
  <div className="rank-range" role="status" aria-atomic="true">
   <span>{count}</span>
   {pages>1&&<span>{start+1===end?"Exibindo "+end+" de "+total:"Mostrando "+(start+1)+" a "+end}</span>}
  </div>
  <ol className="rank-board" aria-label="Classificação" start={start+1} data-single={total===1}>
   {result.kind==="members"?result.rows.slice(start,end).map((entry,index)=>
    <li key={start+index}>
     {position(start+index+1)}
     <div className="rank-record">
      <div className="rank-line"><strong>{entry.participant}</strong><b>{entry.total_xp} XP</b></div>
      <div className="rank-stats">
       <span>Recorde de {entry.best_days} {entry.best_days===1?"dia":"dias"}</span>
       <span>{entry.completed_days} {entry.completed_days===1?"dia concluído":"dias concluídos"}</span>
      </div>
     </div>
    </li>):result.rows.slice(start,end).map(row=>
    <li key={row.group_id} value={row.rank_position}>
     {position(row.rank_position)}
     <div className="rank-record">
      <div className="rank-line"><strong>{row.group_name}</strong></div>
      <div className="rank-stats">{row.score!=null?row.score+" pontos":(row.consistency_pct??row.compliance_pct??"—")+"% de constância"}</div>
     </div>
    </li>)}
  </ol>
  {pages>1&&<nav className="rank-pager" aria-label="Páginas da classificação">
   <button type="button" disabled={page===0} onClick={()=>setAnchor(start-size)}>
    <ChevronLeft aria-hidden="true" size={18}/>Anterior
   </button>
   <span aria-label={"Página "+(page+1)+" de "+pages}>{page+1} de {pages}</span>
   <button type="button" disabled={page+1===pages} onClick={()=>setAnchor(end)}>
    Próxima<ChevronRight aria-hidden="true" size={18}/>
   </button>
  </nav>}
 </>;
}
