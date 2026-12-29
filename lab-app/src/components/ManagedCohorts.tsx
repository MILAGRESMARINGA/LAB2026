import {useCallback,useEffect,useId,useRef,useState,type FormEvent} from "react";
import {CalendarDays,Check,Plus,RefreshCw,Users} from "lucide-react";
import {closeManagedCohort,createManagedCohort,decideManagedCohort,listManagedCohorts,managementStatusLabels,requestManagedCohort,type ManagedCohort,type ManagementList} from "../features/cohort-management";
import {ManagedCohortReader} from "./ManagedCohortReader";
import {GroupInviteActions} from "./GroupInviteActions";

const formatDate=(day:string)=>day.split("-").reverse().join("/");
const format=(n:number)=>n.toLocaleString("pt-BR");
const statusLabels={scheduled:"Programada",open:"Inscrições abertas",closed:"Encerrada"} as const;
const failure=(e:unknown)=>e instanceof Error?e.message:"Não foi possível confirmar a ação.";
function today(){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 return ["year","month","day"].map(k=>parts.find(p=>p.type===k)?.value??"").join("-");
}

export function ManagedCohorts({groupId,groupName,leader,initialCohort}:{groupId:string;groupName:string;leader:boolean;initialCohort?:string}){
 const [result,setResult]=useState<ManagementList>();
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [creating,setCreating]=useState(false),[title,setTitle]=useState(""),[starts,setStarts]=useState("");
 const [notice,setNotice]=useState(""),[error,setError]=useState("");
 const [closing,setClosing]=useState<string|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const sequence=useRef(0),pending=useRef(false);
 const requestToken=useRef<{signature:string;id:string}|null>(null);
 const titleId=useId(),dateId=useId();
 const refresh=useCallback(async()=>{
  const current=++sequence.current;setLoading(true);
  const next=await listManagedCohorts(groupId,leader);
  if(sequence.current!==current)return;
  setResult(next);setLoading(false);
 },[groupId,leader]);
 useEffect(()=>{
  setResult(undefined);setNotice("");setError("");setSelected(initialCohort??null);setCreating(false);requestToken.current=null;
  void refresh();return()=>{sequence.current++};
 },[refresh,initialCohort]);
 async function perform(action:()=>Promise<string>){
  if(pending.current||loading)return;
  pending.current=true;setBusy(true);setError("");setNotice("");
  try{
   setNotice(await action());await refresh();
  }catch(e){
   setError(failure(e));await refresh();
  }finally{pending.current=false;setBusy(false)}
 }
 function create(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const clean=title.trim();
  if(!leader||clean.length<2||clean.length>100||!starts||busy)return;
  const signature=JSON.stringify([clean,starts]);
  if(!requestToken.current||requestToken.current.signature!==signature)requestToken.current={signature,id:crypto.randomUUID()};
  const token=requestToken.current.id;
  void perform(async()=>{
   const created=await createManagedCohort(groupId,clean,starts,token);
   setSelected(created.id);setCreating(false);setTitle("");setStarts("");requestToken.current=null;
   return "Turma criada e registrada.";
  });
 }
 const cohorts=result?.kind==="available"?result.cohorts:[];
 const ready=result?.kind==="available"&&!loading;
 const active=cohorts.find(c=>c.id===selected);
 function card(c:ManagedCohort){
  return <article key={c.id} className="group-cohort-record managed-cohort-card" aria-label={c.title}>
   <button type="button" className="managed-cohort-open" aria-expanded={active?.id===c.id} onClick={()=>{setSelected(active?.id===c.id?null:c.id);setClosing(null)}}>
    <span><strong>{c.title}</strong><small>{statusLabels[c.status]} · Início {formatDate(c.starts_on)}</small><small className="cohort-membership" data-approved={c.mine?.status==="approved"}>{c.mine?.status==="approved"?"Você está inscrito":c.mine?managementStatusLabels[c.mine.status]:"Você não está inscrito"}</small></span>
    <span><Users size={17} aria-hidden="true"/> {format(c.totals.approved)} <span className="managed-cohort-count-label">{c.totals.approved===1?"inscrito":"inscritos"}</span></span>
   </button>
   {active?.id===c.id&&<>
    <dl className="leader-metrics group-cohort-metrics">
     <div><dt>Inscritos</dt><dd>{format(c.totals.approved)}</dd></div>
     <div><dt>Aguardando aprovação</dt><dd>{format(c.totals.pending)}</dd></div>
    </dl>
    {c.mine?<p className="managed-cohort-own-status"><strong>Você:</strong> {managementStatusLabels[c.mine.status]}</p>:c.status!=="closed"&&
     <button type="button" className="cup-primary" disabled={!ready||busy} onClick={()=>void perform(async()=>{
      const request=await requestManagedCohort(c.id);
      return managementStatusLabels[request.status]+".";
     })}>Solicitar inscrição na turma</button>}
    {c.mine?.status==="approved"&&c.status!=="closed"&&<ManagedCohortReader key={c.id} cohortId={c.id} startsOn={c.starts_on}/>}
    {leader&&c.status!=="closed"&&<div className="managed-cohort-invite">
     <strong>Convidar participantes</strong>
     <p>O link aponta para esta turma. Quem ainda não pertence ao grupo precisa da aprovação da liderança antes de solicitar inscrição.</p>
     <GroupInviteActions group={groupId} name={groupName} context={c.title} cohortId={c.id}/>
    </div>}
    {leader&&c.requests&&<section aria-label="Pedidos de inscrição">
     <h3>Participantes da turma</h3>
     {c.requests.length===0?<p>Nenhum pedido recebido ainda.</p>:<ul className="managed-cohort-roster">
      {c.requests.map(r=><li key={r.reader_id}><strong>{r.name}</strong><small>{managementStatusLabels[r.status]}</small>
       {r.status==="pending"&&c.status!=="closed"&&<div className="community-actions">
        <button type="button" disabled={!ready||busy} onClick={()=>void perform(async()=>{await decideManagedCohort(c.id,r.reader_id,true);return "Inscrição aprovada."})}><Check size={16} aria-hidden="true"/> Aprovar</button>
        <button type="button" disabled={!ready||busy} onClick={()=>void perform(async()=>{await decideManagedCohort(c.id,r.reader_id,false);return "Pedido recusado."})}>Recusar</button>
       </div>}
      </li>)}
     </ul>}
    </section>}
    {c.status==="closed"&&c.closed_at&&<p>Encerrada em {new Date(c.closed_at).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})}.</p>}
    {leader&&c.status!=="closed"&&(closing===c.id?<div className="managed-cohort-confirm">
     <p>Encerrar impede novos pedidos e decisões. O grupo, as inscrições registradas e o XP pessoal permanecem preservados.</p>
     <div className="community-actions">
      <button type="button" disabled={!ready||busy} onClick={()=>void perform(async()=>{await closeManagedCohort(c.id,groupId);setClosing(null);return "Turma encerrada."})}>Confirmar encerramento</button>
      <button type="button" disabled={busy} onClick={()=>setClosing(null)}>Cancelar</button>
     </div>
    </div>:<button type="button" disabled={!ready||busy} className="community-back" onClick={()=>setClosing(c.id)}>Encerrar turma</button>)}
   </>}
  </article>;
 }
 return <div className="managed-cohorts">
  {result?.kind==="available"&&leader&&!creating&&<button type="button" className="cup-primary managed-cohort-create" disabled={busy||loading} onClick={()=>{setCreating(true);setNotice("");setError("")}}><Plus size={19} aria-hidden="true"/> Criar turma de leitura</button>}
  {creating&&leader&&<form className="managed-cohort-form" onSubmit={create}>
   <label htmlFor={titleId}>Nome da turma</label><input id={titleId} value={title} onChange={e=>setTitle(e.target.value)} required minLength={2} maxLength={100} disabled={busy}/>
   <label htmlFor={dateId}><CalendarDays size={16} aria-hidden="true"/> Data de início</label><input id={dateId} type="date" value={starts} onChange={e=>setStarts(e.target.value)} min={today()} required disabled={busy}/>
   <p>Você será inscrito automaticamente como líder. As demais pessoas entram por convite e aguardam aprovação da liderança.</p>
   <div className="community-actions"><button type="submit" className="cup-primary" disabled={!ready||busy||title.trim().length<2||!starts}>Criar turma</button><button type="button" disabled={busy} onClick={()=>{setCreating(false);setError("")}}>Cancelar</button></div>
  </form>}
  {notice&&<p role="status" className="community-success">{notice}</p>}
  {error&&<p role="alert">{error}</p>}
  {loading&&<p role="status">Carregando turmas…</p>}
  {!loading&&result?.kind==="unavailable"&&<p role="status">A gestão efetiva de turmas ainda não está instalada neste ambiente. Nenhuma turma foi criada.</p>}
  {!loading&&result?.kind==="forbidden"&&<p role="alert">Você não tem acesso às turmas deste grupo.</p>}
  {!loading&&result?.kind==="error"&&<p role="alert">Não foi possível consultar as turmas.</p>}
  {!loading&&result?.kind==="available"&&cohorts.length===0&&<p>Nenhuma turma registrada neste grupo.</p>}
  {ready&&initialCohort&&!cohorts.some(c=>c.id===initialCohort)&&<p role="status">A turma do convite não está disponível neste grupo.</p>}
  {cohorts.length>0&&<div className="group-cohort-records">
   {cohorts.some(c=>c.status!=="closed"&&c.mine?.status==="approved")&&<>
    <h3>Minhas turmas</h3>{cohorts.filter(c=>c.status!=="closed"&&c.mine?.status==="approved").map(card)}
   </>}
   {cohorts.some(c=>c.status!=="closed"&&c.mine?.status!=="approved")&&<>
    <h3>Outras turmas deste grupo</h3>{cohorts.filter(c=>c.status!=="closed"&&c.mine?.status!=="approved").map(card)}
   </>}
   {cohorts.some(c=>c.status==="closed")&&<><h3>Turmas encerradas</h3>{cohorts.filter(c=>c.status==="closed").map(card)}</>}
  </div>}
  <button type="button" className="community-back managed-cohort-refresh" disabled={loading||busy} onClick={()=>{setError("");void refresh()}}><RefreshCw size={16} aria-hidden="true"/> Atualizar turmas</button>
 </div>;
}
