import {useEffect,useRef,useState} from "react";
import {CHAPTERS} from "../domain/canon";
import {historicalPlan} from "../domain/historical-plan";
import {cohortRpc,type AuthCohort,type CohortReply} from "../features/historical-cohort-preview";
import {HistoricalDayGuide} from "./HistoricalDayGuide";
import {BibleReader} from "./BibleReader";
import {getBibleProjectVideoForChapter} from "../domain/bibleproject";

const messages:Record<string,string>={
 reader_disabled:"A criação e a leitura em turmas ainda não estão liberadas neste ambiente.",
 cannot_rejoin:"Sua tentativa nesta turma já encerrou. Escolha uma nova turma.",
 cohort_closed:"A turma já está encerrada.",
 another_active_enrollment:"Ainda existe outra turma ativa.",
 reading_too_fast:"O tempo mínimo de leitura ainda não terminou.",
 stage_locked:"A próxima etapa ainda não foi liberada.",
 stage_wait:"A etapa seguinte ainda não foi liberada.",
 enrollment_terminal:"Esta tentativa já encerrou.",
 chapter_out_of_order:"A leitura mudou. Atualize a etapa para ver o próximo capítulo.",
 open_chapter_first:"Reabra o capítulo antes de confirmar sua leitura.",
 enrollment_required:"Entre na turma para começar.",
 feature_disabled:"A criação e a leitura em turmas ainda não estão liberadas neste ambiente.",
};
const date=(value:string)=>new Date(value).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
const labels={active:"Em leitura",completed:"Leitura concluída",eliminated:"Eliminado",left_gc:"Saiu do GC",left_cohort:"Saiu da turma"} as const;

export default function HistoricalCohortPreview({gcId,gcName,canCreate,openCreate=false,onBack}:{gcId:string;gcName:string;canCreate:boolean;openCreate?:boolean;onBack:()=>void}){
 const [items,setItems]=useState<AuthCohort[]>();
 const [selection,select]=useState<string>();
 const [snapshot,setSnapshot]=useState<CohortReply>();
 const [reading,setReading]=useState<{id:string;stage:number;eligible?:string|null}>();
 const [name,setName]=useState("");
 const [busy,setBusy]=useState(false);
 const pending=useRef(false);
 const [error,setError]=useState("");
 const [status,setStatus]=useState("");
 const [revision,setRevision]=useState(0);
 const active=items?.find(item=>item.id===selection);
 const chapter=CHAPTERS.find(reference=>reference.id===snapshot?.next_chapter_id);
 const stage=snapshot?.enrollment?.stage_number;
 const stagePlan=stage?historicalPlan[stage-1]:undefined;
 const readingChapter=reading?CHAPTERS.find(reference=>reference.id===reading.id):undefined;
 const panorama=readingChapter?getBibleProjectVideoForChapter(readingChapter.book,readingChapter.chapter):null;
 useEffect(()=>{
  let alive=true;
  void cohortRpc<AuthCohort[]>("list",{p_gc_id:gcId}).then(rows=>{if(alive)setItems(rows)})
   .catch(error=>{if(alive)setError(error.message)});
  return()=>{alive=false};
 },[gcId,revision]);
 useEffect(()=>{
  let alive=true;
  if(selection)void cohortRpc<CohortReply>("reader_state",{p_cohort_id:selection}).then(next=>{if(alive)setSnapshot(next)})
   .catch(error=>{if(alive)setError(error.message)});
  return()=>{alive=false};
 },[selection,revision]);
 function change(next:string|undefined){
  setSnapshot(undefined);setReading(undefined);setError("");setStatus("");select(next);
 }
 async function perform(action:()=>Promise<void>){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");setStatus("");
  try{await action()}catch(error){setError(error instanceof Error?error.message:"Tente novamente.")}finally{pending.current=false;setBusy(false)}
 }
 async function join(id:string){
  let result=await cohortRpc<CohortReply>("join",{p_cohort_id:id});
  if(result.code==="another_active_enrollment"&&result.active_cohort_id){
   await cohortRpc("sync",{p_cohort_id:result.active_cohort_id});
   result=await cohortRpc<CohortReply>("join",{p_cohort_id:id});
  }
  if(result.code==="enrolled"||result.code==="already_enrolled"){change(id);setRevision(value=>value+1)}
  else setError(messages[result.code]??"Não foi possível entrar nesta turma.");
 }
 async function leave(){
  if(!selection||!window.confirm("Sair desta turma? Você continua no grupo e mantém seu XP e histórico, mas não pode voltar para esta mesma turma."))return;
  const result=await cohortRpc<CohortReply>("leave",{p_cohort_id:selection});
  if(result.code==="left_cohort"){
   setReading(undefined);
   setSnapshot({...result,code:"enrollment_terminal"});
   setStatus("Você saiu da turma e continua no grupo. Seu XP e histórico foram preservados.");
   setRevision(value=>value+1);
  }else{
   setError(messages[result.code]??"Não foi possível sair da turma.");
   setRevision(value=>value+1);
  }
 }
 async function open(){
  if(!selection||!chapter||!stage)return;
  const result=await cohortRpc<CohortReply>("begin_chapter",{p_cohort_id:selection,p_stage:stage,p_chapter_id:chapter.id});
  if(result.code!=="reading_open"){setError(messages[result.code]??"O servidor não liberou este capítulo.");setRevision(value=>value+1);return}
  setReading({id:chapter.id,stage,eligible:result.eligible_at});
 }
 async function confirm(){
  if(!selection||!reading)return;
  const result=await cohortRpc<CohortReply>("confirm_chapter",{p_cohort_id:selection,p_stage:reading.stage,p_chapter_id:reading.id});
  if(result.code==="confirmed"||result.code==="already_confirmed"){
   setReading(undefined);setRevision(value=>value+1);
   setStatus(result.earned_cohort_xp?"Etapa confirmada: +"+result.earned_cohort_xp+" XP no registro desta turma.":"Capítulo confirmado.");
  }else{
   setError(messages[result.code]??"O servidor não confirmou este capítulo.");
   if(["enrollment_terminal","chapter_out_of_order","stage_locked","open_chapter_first","reader_disabled"].includes(result.code)){setReading(undefined);setRevision(value=>value+1)}
  }
 }
 return <section className="cup reading-community groups-workspace" aria-label="Turmas em homologação">
  <button type="button" className="community-back" disabled={busy} onClick={()=>selection?change(undefined):onBack()}>Voltar</button>
  <h1>{active?.title??(openCreate?"Criar turma de leitura":"Turmas de leitura")}</h1>
  <p><strong>Homologação autenticada.</strong> Use apenas contas autorizadas de teste. {gcName}. Este registro não se soma ao ranking e ao saldo pessoal vigentes.</p>
  {error&&<p role="alert">{error}</p>}
  {status&&<p role="status">{status}</p>}
  {!selection?<>
   {canCreate&&<form className="cup-stack" onSubmit={event=>{
    event.preventDefault();
    const title=name.trim();
    if(!canCreate||title.length<2||title.length>100)return;
    void perform(async()=>{
     const result=await cohortRpc<CohortReply|Pick<AuthCohort,"id"|"title">>("create",{p_gc_id:gcId,p_title:title});
     if("code" in result){setError(messages[result.code]??"Não foi possível criar a turma.");return}
     if(!result.id||!result.title){setError("Não foi possível confirmar a criação. Confira a lista de turmas.");return}
     setStatus(`Turma criada: ${result.title}.`);setName("");setRevision(value=>value+1);
    });
   }}>
    <label>Nome da turma<input autoFocus={openCreate} value={name} onChange={event=>setName(event.target.value)} minLength={2} maxLength={100} required/></label>
    <button type="submit" disabled={busy||name.trim().length<2}>Criar turma</button>
   </form>}
   {!items&&!error&&<p role="status">Carregando turmas…</p>}
   {items?.length===0&&<p>Nenhuma turma aberta neste grupo.</p>}
   {items?.map(item=><section className="community-card" key={item.id}>
    <h2>{item.title}</h2><p>Aberta em {date(item.opened_at)}.</p>
    <p>{item.totals.enrolled} inscritos · {item.totals.active} ativos · {item.totals.completed} concluíram · {item.totals.not_completed} encerraram sem concluir.</p>
    {item.mine?<button type="button" disabled={busy} onClick={()=>change(item.id)}>{labels[item.mine.participation]} · ver minha tentativa</button>:
     item.closed_at?<p>Turma arquivada.</p>:<button type="button" disabled={busy} onClick={()=>void perform(()=>join(item.id))}>Entrar no Dia 1 com 0 XP na turma</button>}
   </section>)}
  </>:<>
   {snapshot?.enrollment&&<p>Dia {snapshot.enrollment.stage_number} · {snapshot.enrollment.completed_stages}/365 etapas · {snapshot.enrollment.cohort_xp} XP na turma · {labels[snapshot.enrollment.participation]}</p>}
   {typeof snapshot?.remaining_lives==="number"&&<p>{snapshot.remaining_lives}/3 vidas no mês aplicável ({snapshot.life_month?.slice(0,7)}).</p>}
   {snapshot?.enrollment?.participation==="completed"?<p role="status">Bíblia concluída! Seu resultado ficou registrado nesta turma.</p>:
    snapshot&&snapshot.code!=="ready"&&<p>{messages[snapshot.code]??"Confira a situação da sua tentativa."} {snapshot.eligible_at?date(snapshot.eligible_at):""}</p>}
   <button type="button" disabled={busy} onClick={()=>setRevision(value=>value+1)}>Atualizar etapa</button>
   {snapshot?.enrollment?.participation==="active"&&<button type="button" className="community-back"
    disabled={busy} onClick={()=>void perform(leave)}>Sair da turma</button>}
   {stagePlan&&<HistoricalDayGuide day={stagePlan.day}/>}
   {chapter&&snapshot?.code==="ready"&&!reading&&<button type="button" className="cup-primary" disabled={busy} onClick={()=>void perform(open)}>Abrir {chapter.book} {chapter.chapter}</button>}
   {reading&&readingChapter&&<article className="community-card" aria-label="Capítulo em leitura">
    <h2>{readingChapter.book} {readingChapter.chapter}</h2>
    {panorama&&<p><a href={panorama.url} target="_blank" rel="noreferrer">Panorama · {panorama.title}</a> · Opcional, sem XP na homologação.</p>}
    {reading.eligible&&<p>Confirmação validada pelo servidor a partir de {date(reading.eligible)}.</p>}
    <BibleReader key={reading.id} chapterId={reading.id} journeyMode busy={busy}
     flameDays={Math.max(0,snapshot?.enrollment?.completed_stages??0)}
     onConfirm={()=>void perform(confirm)}/>
    <button type="button" disabled={busy} onClick={()=>setReading(undefined)}>Fechar capítulo</button>
   </article>}
  </>}
 </section>;
}
