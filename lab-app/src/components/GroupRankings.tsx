import {useEffect,useState} from "react";
import {Trophy} from "lucide-react";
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
 if(failure)return <><p role="alert">Não foi possível consultar seus GCs.</p>
  <button type="button" className="secondary-cta" onClick={()=>{setFailure(false);setReload(n=>n+1)}}>Tentar novamente</button></>;
 if(!groups)return <p role="status">Consultando seus GCs…</p>;
 const group=groups.find(g=>g.id===selected)??groups[0];
 if(!group)return <><p>Participe de um grupo de crescimento para acompanhar a classificação.</p>
  <button type="button" className="secondary-cta" onClick={onGroups}>Abrir GCs</button></>;
 const participating=groups.some(g=>g.competition_opt_in);
 return <>
  <div className="ranking-tabs" role="group" aria-label="Tipo de classificação">
   <button type="button" className="secondary-cta" aria-pressed={league} onClick={()=>setLeague(true)}>Liga de GCs</button>
   <button type="button" className="secondary-cta" aria-pressed={!league} onClick={()=>setLeague(false)}>Individual · Meu GC</button>
  </div>
  {league?<p className="muted">Classificação semanal dos grupos inscritos por constância coletiva.</p>:<>
   <label>Meu GC <select value={group.id} onChange={e=>setSelected(e.target.value)}>
    {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
   </select></label>
   <p className="muted">Apenas leitores que autorizaram a participação aparecem na classificação do grupo.</p>
  </>}
  {league&&!participating?<p>Nenhum dos seus GCs está inscrito na Liga de Constância.</p>:
   <RankingRows v2={v2} key={league?"league":group.id} groupId={league?null:group.id}/>}
  <button className="secondary-cta" type="button" onClick={league?onGroups:onProfile}>{league?"Abrir GCs":"Meu perfil"}</button>
 </>;
}

// Remount on each scope change so previous private results are never displayed under a different GC.
function RankingRows({groupId,v2}:{groupId:string|null;v2:boolean}){
 const [result,setResult]=useState<Result|null>(null);
 const [failed,setFailed]=useState(false);
 const [attempt,setAttempt]=useState(0);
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
 if(!result.rows.length)return <p role="status">{result.kind==="league"?"Nenhum GC elegível nesta semana.":"Ainda não há leitores classificados neste GC."}</p>;
 return <div className="gc-profile-people" role="list" aria-label="Classificação">
  {result.kind==="members"?result.rows.map((entry,index)=>
   <div className="gc-profile-person" role="listitem" key={index}>
    <strong className="gc-profile-rank">#{index+1}</strong>
    <span className="gc-profile-reader">{entry.participant}</span>
    <div className="gc-profile-person-stats">
     <span>Recorde de {entry.best_days} dias</span><span>{entry.completed_days} dias concluídos</span><span>{entry.total_xp} XP</span>
    </div>
   </div>):result.rows.map(row=>
   <div className="gc-profile-person" role="listitem" key={row.group_id}>
    <strong className="gc-profile-rank">#{row.rank_position}</strong>
    <span className="gc-profile-reader">{row.group_name}</span>
    <div className="gc-profile-person-stats">
     <span><Trophy size={14} aria-hidden="true"/>{row.score!=null?row.score+" pontos":(row.consistency_pct??row.compliance_pct??"—")+"% de constância"}</span>
    </div>
   </div>)}
 </div>;
}
