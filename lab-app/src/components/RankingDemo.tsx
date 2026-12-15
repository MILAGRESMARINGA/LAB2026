import {useEffect, useRef, useState} from "react";
import {ChevronLeft, ChevronRight, Crown, Flame, FlaskConical, MessageCircle} from "lucide-react";
import {
  rankingDemoBoard, rankingDemoChurches, rankingDemoCities, rankingDemoCountries,
  rankingDemoGroups, rankingDemoProfile, rankingDemoScopes, rankingDemoStates, rankingDemoTeams, rankingDemoTotals,
  type DemoPeriod, type DemoReader, type RankingDemoFilters, type RankingDemoScope,
} from "../features/rankingDemo";
import "./ranking-demo.css";

const format = new Intl.NumberFormat("pt-BR");
const firstChurch = rankingDemoChurches[8];
const firstGroup = rankingDemoGroups.find(group => group.church?.id === firstChurch.id)!;
const startFilters: RankingDemoFilters = {
  scope: "world", country: "BR", state: "PR", city: "Maringá",
  churchId: firstChurch.id, groupId: firstGroup.id, independentOnly: false,
};
const scopes = Object.keys(rankingDemoScopes) as RankingDemoScope[];

function ExampleReader({reader, close}: {reader:DemoReader; close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal()},[]);
  const profile=rankingDemoProfile(reader);
  return <dialog ref={ref} className="ranking-demo-profile" onClose={close} aria-labelledby="demo-reader-name">
   <div className="ranking-demo-heading">
    <div><p className="ranking-demo-badge"><FlaskConical aria-hidden="true"/> Perfil fictício</p>
    <h2 id="demo-reader-name">{reader.name}</h2><p>{reader.city} · {reader.role==="leader"?"Líder de grupo":"Participante do grupo"}</p></div>
    <button type="button" onClick={()=>ref.current?.close()}>Fechar</button>
   </div>
   <p><Flame size={18} aria-hidden="true"/> {reader.streak} dias seguidos · Recorde de {reader.best} dias</p>
   <ol className="ranking-demo-week" aria-label="Últimos sete dias simulados">
    {reader.activity.slice(-7).map((read,i)=><li key={i} data-read={read} aria-label={(i===6?"Hoje":`${6-i} dias atrás`)+(read?", concluído":", sem leitura")}><span aria-hidden="true">{read?"✓":"·"}</span></li>)}
   </ol>
   <dl className="ranking-demo-totals" aria-label="Conquistas do leitor fictício">
    <div><dt>Recompensas</dt><dd>{reader.rewards}</dd></div>
    <div><dt>Estudos feitos</dt><dd>{reader.studies}</dd></div>
    <div><dt>Vídeos vistos</dt><dd>{reader.videos}</dd></div>
   </dl>
   <dl className="ranking-demo-affiliations">
    {profile.church&&<><dt>Igreja</dt><dd>{profile.church}</dd><dt>Pastor</dt><dd>{profile.pastor}</dd></>}
    <dt>Grupo</dt><dd>{profile.group}{!profile.church&&" · Independente"}</dd><dt>Líder</dt><dd>{profile.leader}</dd>
   </dl>
   <p><MessageCircle size={18} aria-hidden="true"/> Convites para conversar ficam disponíveis nos perfis reais.</p>
  </dialog>;
}

export function RankingDemo({area, size}: {area:"world"|"community"; size:number}){
  const [filters,setFilters]=useState<RankingDemoFilters>({...startFilters,scope:area==="world"?"world":"churches"});
  const [period,setPeriod]=useState<DemoPeriod>("week");
  const [page,setPage]=useState(0);
  const [reader,openReader]=useState<DemoReader>();
  const {scope,country,state,city,churchId,groupId,independentOnly}=filters;
  const geographic=scope==="state"||scope==="city";
  const collective=scope==="churches"||scope==="groups"?scope:null;
  const rows=collective?[]:rankingDemoBoard(filters,period);
  const teams=collective?rankingDemoTeams(collective,period,independentOnly):[];
  const count=collective?teams.length:rows.length;
  const pages=Math.ceil(count/size);
  const current=Math.min(page,Math.max(0,pages-1));
  const start=current*size;
  const end=Math.min(start+size,count);
  function update(patch:Partial<RankingDemoFilters>){
    setFilters(current=>({...current,...patch}));
    setPage(0);
  }
  function openTeam(id:number){
    if(collective==="churches"){
      const first=rankingDemoGroups.find(group=>group.church?.id===id);
      update({scope:"church",churchId:id,groupId:first?.id??startFilters.groupId,independentOnly:false});
    }else{
      const group=rankingDemoGroups.find(group=>group.id===id);
      if(group)update({scope:"group",groupId:id,independentOnly:false});
    }
  }
  return <section className="ranking-demo" aria-label="Demonstração do ranking">
   <p className="ranking-demo-badge"><FlaskConical aria-hidden="true"/> Dados simulados</p>
   <p className="ranking-demo-summary"><strong>{format.format(rankingDemoTotals.readers)} leitores</strong> · {rankingDemoTotals.groups} grupos de {rankingDemoTotals.membersPerGroup}<br/>
    {rankingDemoTotals.churches} igrejas · {rankingDemoTotals.independentGroups} grupos independentes</p>
   <div className="cup-filters">
    <label>Onde disputar<select value={scope} onChange={e=>update({scope:e.currentTarget.value as RankingDemoScope,independentOnly:false})}>
     {scopes.map(value=><option key={value} value={value}>{rankingDemoScopes[value]}</option>)}
    </select></label>
    <label>Período<select value={period} onChange={e=>{setPeriod(e.currentTarget.value as DemoPeriod);setPage(0)}}>
     <option value="day">Hoje</option><option value="week">Últimos 7 dias</option><option value="month">Últimos 30 dias</option>
    </select></label>
    {scope==="country"&&<label>País<select value={country} onChange={e=>{const next=rankingDemoCountries.find(c=>c.id===e.currentTarget.value);if(next)update({country:next.id})}}>
     {rankingDemoCountries.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>}
    {geographic&&<label>Estado<select value={state} onChange={e=>{const next=e.currentTarget.value;update({state:next,city:rankingDemoCities(next)[0]??""})}}>
     {rankingDemoStates.map(([code,label])=><option value={code} key={code}>{label}</option>)}</select></label>}
    {scope==="city"&&<label>Município<select value={city} onChange={e=>update({city:e.currentTarget.value})}>
     {rankingDemoCities(state).map(city=><option key={city}>{city}</option>)}</select></label>}
    {scope==="church"&&<label>Igreja<select value={churchId} onChange={e=>update({churchId:Number(e.currentTarget.value)})}>
     {rankingDemoChurches.map(church=><option key={church.id} value={church.id}>{church.name} · {church.city}</option>)}</select></label>}
    {scope==="group"&&<label>Grupo<select value={groupId} onChange={e=>update({groupId:Number(e.currentTarget.value)})}>
     {rankingDemoGroups.map(group=><option key={group.id} value={group.id}>{group.name} · {group.church?.name??"Independente"}</option>)}</select></label>}
   </div>
   {(scope==="world"||scope==="country"||geographic||scope==="groups")&&<label className="ranking-demo-check"><input type="checkbox" checked={independentOnly} onChange={e=>update({independentOnly:e.currentTarget.checked})}/> {scope==="groups"?"Só grupos independentes":"Só leitores de grupos independentes"}</label>}
   {count?<><div className="rank-range"><span>{format.format(count)} {collective?(count===1?"equipe":"equipes"):(count===1?"leitor":"leitores")}</span>
    <span role="status">{start+1} a {end}</span>
   </div>
   <ol className="rank-board" aria-label="Resultados simulados" start={start+1} data-single={count===1}>
    {collective?teams.slice(start,end).map(({team,count,points},i)=><li key={team.id} value={start+i+1}>
     <strong className="rank-place" data-place={start+i+1}>{start+i===0&&<Crown size={17}/>}#{start+i+1}</strong>
     <div className="rank-record"><div className="rank-line"><button type="button" className="rank-reader-link" onClick={()=>openTeam(team.id)}>{team.name}</button><b>{format.format(points)}%</b></div>
     <div className="rank-stats">{count} leitores · {"church" in team?(team.church?.name??"Grupo independente"):team.city}</div></div>
    </li>):rows.slice(start,end).map((person,i)=><li key={person.id} value={start+i+1}>
     <strong className="rank-place" data-place={start+i+1}>{start+i===0&&<Crown size={17}/>}#{start+i+1}</strong>
     <div className="rank-record"><div className="rank-line"><button type="button" className="rank-reader-link" onClick={()=>openReader(person)}>{person.name}</button><b>{format.format(person.points)} pts</b></div>
     <div className="rank-stats">{person.city} · {person.days} {person.days===1?"dia lido":"dias lidos"}</div></div>
    </li>)}
   </ol>
   {pages>1&&<nav className="rank-pager" aria-label="Páginas de resultados simulados">
    <button type="button" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft/>Anterior</button>
    <span>{current+1} de {pages}</span>
    <button type="button" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Próxima<ChevronRight/></button>
   </nav>}</>:<p className="cup-empty">Nenhum leitor neste recorte simulado.</p>}
   {reader&&<ExampleReader reader={reader} close={()=>openReader(undefined)}/>}
  </section>;
}
