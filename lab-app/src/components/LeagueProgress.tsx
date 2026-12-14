import {useEffect,useId,useState} from "react";
import {ArrowUpRight,CheckCircle2,Lock,Trophy} from "lucide-react";
import {supabase} from "../lib/supabase";
import "./league-progress.css";

type Period="week"|"month";
type Local="group"|"church"|"city";
type Level={level:number;points:number;unlocked:boolean;entered:boolean;can_view:boolean};
type LeagueState={active:false}|{
 active:true;starts:string;ends:string;earned:number;country:string;has_state:boolean;
 local:{kind:Local;label:string}[];levels:Level[];
};
type LeagueBoard={total:number;page:number;entries:{alias:string;points:number;days:number;place:number;mine:boolean}[]};

const format=new Intl.NumberFormat("pt-BR");
const localName={group:"Meu grupo",church:"Minha igreja",city:"Minha cidade"};
const date=(iso:string)=>iso.slice(8,10)+"/"+iso.slice(5,7);

async function request<T>(action:string,period:Period,level=0,local?:Local,page=0){
 if(!supabase)throw Error("Conecte-se para abrir sua liga.");
 const response=await supabase.rpc("lab_reading_league",{
  p_action:action,p_period:period,p_level:level,p_local:local??null,p_page:page,
 });
 if(response.error)throw Error(response.error.code==="P0001"?response.error.message:"Não foi possível abrir a liga. Tente novamente.");
 return response.data as T;
}

export function LeagueProgress({onEnroll}:{onEnroll?:()=>void}={}){
 const heading=useId();
 const [period,setPeriod]=useState<Period>("week");
 const [selected,setSelected]=useState(0);
 const [local,setLocal]=useState<Local>();
 const [cycle,setCycle]=useState<{period:Period;data:LeagueState}>();
 const [result,setResult]=useState<{key:string;data:LeagueBoard}>();
 const [page,setPage]=useState(0);
 const [reload,refresh]=useState(0);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const status=cycle?.period===period?cycle.data:undefined;
 const active=status?.active?status:undefined;
 const row=active?.levels[selected];
 const key=[period,selected,page,reload].join(":");
 const board=result?.key===key?result.data:undefined;
 const next=active?.levels.find(level=>level.points>(active?.earned??0));
 const choice=local&&active?.local.some(item=>item.kind===local)?local:active?.local[0]?.kind;

 useEffect(()=>{
  let current=true;
  void request<LeagueState>("status",period).then(data=>{
   if(current)setCycle({period,data});
  }).catch(e=>{if(current)setError(String(e.message))});
  return()=>{current=false};
 },[period,reload]);
 useEffect(()=>{
  if(!row?.can_view||!row.unlocked)return;
  let current=true;
  void request<LeagueBoard>("board",period,selected,undefined,page).then(data=>{
   if(current)setResult({key,data});
  }).catch(e=>{if(current)setError(String(e.message))});
  return()=>{current=false};
 },[key,row?.can_view,row?.unlocked]);

 function changePeriod(nextPeriod:Period){
  if(nextPeriod===period)return;
  setError("");setSelected(0);setPage(0);setLocal(undefined);setPeriod(nextPeriod);
 }
 function chooseLevel(level:number){
  setError("");setSelected(level);setPage(0);
 }
 async function enter(){
  setBusy(true);setError("");
  try{
   await request("enter",period,selected,choice);
   refresh(n=>n+1);
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível entrar na liga.")}
  finally{setBusy(false)}
 }

 const levelNames=["Local","Estadual",active?.country==="BR"?"Brasil":"Nacional","Mundial"];
 return <section className="league-progress cup-stack" aria-labelledby={heading}>
  <header>
   <h2 id={heading}><ArrowUpRight aria-hidden="true"/> Minha subida de liga</h2>
   <p>Leia, ganhe pontos e avance da sua comunidade até o mundo.</p>
  </header>
  <div className="league-period" role="group" aria-label="Ciclo da liga">
   <button type="button" onClick={()=>changePeriod("week")} aria-pressed={period==="week"} disabled={busy}>Semana</button>
   <button type="button" onClick={()=>changePeriod("month")} aria-pressed={period==="month"} disabled={busy}>Mês</button>
  </div>
  {error&&<div role="alert">{error} <button type="button" onClick={()=>{setError("");refresh(n=>n+1)}}>Tentar novamente</button></div>}
  {!status&&!error&&<p role="status">Carregando sua liga…</p>}
  {status?.active===false&&<div className="cup-empty">
   <p>Inscreva-se no ranking para começar pela Liga local.</p>
   {onEnroll&&<button type="button" className="cup-primary" onClick={onEnroll}>Participar do ranking</button>}
  </div>}
  {active&&<>
   <div className="league-points">
    <strong>{format.format(active.earned)} pontos</strong>
    <p>{date(active.starts)} a {date(active.ends)} · horário de Brasília</p>
    {next&&active.local.length>0&&active.has_state&&<>
     <p>Faltam {format.format(next.points-active.earned)} pontos para {levelNames[next.level]}.</p>
     <progress max={next.points} value={active.earned} aria-label={"Progresso para Liga "+levelNames[next.level]}/>
    </>}
   </div>
   <ol className="league-steps" aria-label="Níveis da liga">
    {active.levels.map(level=><li key={level.level}>
     <button type="button" aria-pressed={selected===level.level} disabled={busy} onClick={()=>chooseLevel(level.level)}>
      <span>{level.entered?<CheckCircle2 aria-hidden="true"/>:level.unlocked?<Trophy aria-hidden="true"/>:<Lock aria-hidden="true"/>}
       <strong>{levelNames[level.level]}</strong></span>
      <small>{level.entered?"Inscrito":level.unlocked?"Liberado":format.format(level.points)+" pontos"}</small>
     </button>
    </li>)}
   </ol>
   {!active.local.length&&<p>Informe sua cidade na inscrição do ranking ou participe de um grupo ou igreja para começar.</p>}
   {!!active.local.length&&!active.has_state&&<p>Informe seu estado na inscrição para liberar os níveis acima da Liga local.</p>}
   {onEnroll&&(!active.local.length||!active.has_state)&&<button type="button" onClick={onEnroll}>Editar minha inscrição</button>}
   {row?.unlocked&&!row.entered&&<>
    {selected===0&&choice&&<label>Onde começa sua liga?
     <select value={choice} disabled={busy} onChange={e=>setLocal(e.target.value as Local)}>
      {active.local.map(item=><option value={item.kind} key={item.kind}>{localName[item.kind]} · {item.label}</option>)}
     </select>
    </label>}
    <button type="button" className="cup-primary" disabled={busy} onClick={()=>void enter()}>{busy?"Entrando…":"Entrar na Liga "+levelNames[selected]}</button>
   </>}
   {row&&!row.unlocked&&row.level>0&&<p>Entre na Liga {levelNames[row.level-1]} e alcance {format.format(row.points)} pontos neste ciclo para liberar a Liga {levelNames[row.level]}.</p>}
   {row?.entered&&!row.can_view&&<p>A região ou comunidade escolhida mudou. Escolha outra liga quando o próximo ciclo começar.</p>}
   {row?.can_view&&row.unlocked&&!board&&!error&&<p role="status">Carregando placar da liga…</p>}
   {board&&<>
    <h3>Placar da Liga {levelNames[selected]}</h3>
    {board.total===0?<p>Sem participantes neste período.</p>:<ol className="rank-board" aria-label="Resultados da liga" start={board.page*8+1}>
     {board.entries.map(entry=><li key={entry.place} value={entry.place} className={entry.mine?"cup-mine":undefined}>
      <strong className="rank-place">#{entry.place}</strong>
      <div className="rank-record"><div className="rank-line"><strong>{entry.alias}{entry.mine?" · Você":""}</strong><b>{format.format(entry.points)} pts</b></div>
       <div className="rank-stats">{entry.days} {entry.days===1?"dia lido":"dias lidos"}</div>
      </div>
     </li>)}
    </ol>}
    {board.total>8&&<nav className="rank-pager" aria-label="Páginas da liga">
     <button type="button" disabled={!board.page} onClick={()=>setPage(board.page-1)}>Anterior</button>
     <span>{board.page+1} de {Math.ceil(board.total/8)}</span>
     <button type="button" disabled={(board.page+1)*8>=board.total} onClick={()=>setPage(board.page+1)}>Próxima</button>
    </nav>}
   </>}
  </>}
  <details><summary>Como subo de liga?</summary>
   <p>Os pontos vêm das leituras e atividades registradas no jogo. Para avançar, entre na liga anterior e atinja a meta do próximo nível.</p>
   <p>Semana e mês têm metas próprias. Ao começar outro ciclo, os pontos desta disputa voltam a zero. Seu XP e o histórico do ranking geral continuam guardados.</p>
  </details>
 </section>;
}
