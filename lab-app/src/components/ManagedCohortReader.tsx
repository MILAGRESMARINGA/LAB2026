import {useEffect,useRef,useState} from "react";
import {BookOpen,Heart,Trophy} from "lucide-react";
import {CHAPTERS} from "../domain/canon";
import {cohortReader,cohortReaderMessages,type CohortReply} from "../features/cohort-reader";
import {BibleReader} from "./BibleReader";

const format=(n:number)=>n.toLocaleString("pt-BR");
const date=(v:string)=>new Date(v).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
const labels={active:"Em leitura",completed:"Bíblia concluída",eliminated:"Participação encerrada por faltas",left_gc:"Saiu do grupo",left_cohort:"Saiu da turma"};
const message=(code:string)=>cohortReaderMessages[code]??"Confira a situação da sua leitura e atualize.";
export function ManagedCohortReader({cohortId,startsOn}:{cohortId:string;startsOn:string}){
 const [open,setOpen]=useState(false),[state,setState]=useState<CohortReply>();
 const [reading,setReading]=useState<{id:string;stage:number}>();
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [leaving,setLeaving]=useState(false);
 const pending=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 async function refresh(){
  const next=await cohortReader("reader_state",cohortId);
  if(alive.current){setState(next);setReading(undefined)}
 }
 async function act(action:()=>Promise<void>){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");setNotice("");
  try{await action()}catch(e){if(alive.current)setError(e instanceof Error?e.message:"Tente novamente.")}
  finally{pending.current=false;if(alive.current)setBusy(false)}
 }
 async function join(){
  const reply=await cohortReader("join",cohortId);
  if(!alive.current)return;
  if(["enrolled","already_enrolled"].includes(reply.code)){await refresh();return}
  setError(message(reply.code));
 }
 async function confirm(){
  if(!reading)return;
  const reply=await cohortReader("confirm_chapter",cohortId,reading);
  if(["confirmed","already_confirmed"].includes(reply.code)){
   window.dispatchEvent(new Event("labgame:account-xp-changed"));
   if(!alive.current)return;
   setReading(undefined);
   setState(undefined);
   setNotice(reply.earned_cohort_xp?"Etapa registrada: +"+format(reply.earned_cohort_xp)+" XP na turma.":"Capítulo confirmado.");
   await refresh();
  }else if(alive.current){
   if(reply.code!=="reading_too_fast")await refresh();
   setError(message(reply.code)+(reply.eligible_at?" "+date(reply.eligible_at):""));
  }
 }
 async function leave(){
  const reply=await cohortReader("leave",cohortId);
  if(!alive.current)return;
  if(reply.code==="left_cohort"){
   setState({...reply,code:"enrollment_terminal"});setReading(undefined);setLeaving(false);
   setNotice("Você saiu desta turma. Seu grupo, XP e histórico foram preservados.");
  }else{await refresh();setLeaving(false);setError(message(reply.code))}
 }
 const enrollment=state?.enrollment;
 const chapter=CHAPTERS.find(c=>c.id===state?.next_chapter_id);
 return <section className="managed-cohort-reader" aria-label="Minha leitura na turma">
  {!open?<button type="button" className="cup-primary" onClick={()=>{setOpen(true);void act(refresh)}}><BookOpen size={18}/> Acessar leitura da turma</button>:<>
   <div className="managed-cohort-reader-heading"><h3>Minha leitura</h3><button type="button" className="community-back" disabled={busy} onClick={()=>{setOpen(false);setReading(undefined);setState(undefined);setLeaving(false);setError("");setNotice("")}}>Fechar</button></div>
   {enrollment&&<><p><strong>{labels[enrollment.participation]}</strong> · Dia {enrollment.stage_number} de 365</p>
    <progress aria-label="Etapas concluídas" value={enrollment.completed_stages} max={365}/>
    <dl className="leader-metrics group-cohort-metrics">
     <div><dt>Etapas concluídas</dt><dd>{format(enrollment.completed_stages)}/365</dd></div>
     <div><dt><Trophy size={15}/> XP da turma</dt><dd>{format(enrollment.cohort_xp)}</dd></div>
     {state?.remaining_lives!==undefined&&<div><dt><Heart size={15}/> Vidas do mês</dt><dd>{state.remaining_lives}/3</dd></div>}
    </dl>
   </>}
   {notice&&<p role="status" className="community-success">{notice}</p>}
   {error&&<p role="alert">{error}</p>}
   {!state&&busy&&<p role="status">Consultando sua leitura…</p>}
   {state&&state.code!=="ready"&&<p>{enrollment&&enrollment.participation!=="active"?labels[enrollment.participation]:message(state.code)}{state.eligible_at&&state.code==="stage_wait"?" Próxima liberação: "+date(state.eligible_at):""}</p>}
   {state?.code==="enrollment_required"&&<><p>Início previsto: {startsOn.split("-").reverse().join("/")}. A leitura começa no Dia 1, sem apagar seu histórico pessoal.</p><button type="button" className="cup-primary" disabled={busy} onClick={()=>void act(join)}>Começar no Dia 1</button></>}
   {!reading&&state?.code==="ready"&&chapter&&enrollment&&<button type="button" className="cup-primary" disabled={busy} onClick={()=>setReading({id:chapter.id,stage:enrollment.stage_number})}><BookOpen size={18}/> Ler {chapter.book} {chapter.chapter}</button>}
   {reading&&<><button type="button" className="community-back" disabled={busy} onClick={()=>{setReading(undefined);void act(refresh)}}>Voltar à etapa</button>
    <BibleReader key={reading.stage+":"+reading.id} chapterId={reading.id} journeyMode busy={busy}
     onOpen={async id=>{const result=await cohortReader("begin_chapter",cohortId,{id,stage:reading.stage});if(result.code!=="reading_open")throw Error(message(result.code));}}
     onConfirm={()=>void act(confirm)}/>
   </>}
   {!reading&&<button type="button" className="community-back" disabled={busy} onClick={()=>void act(refresh)}>Atualizar leitura</button>}
   {!reading&&enrollment?.participation==="active"&&(leaving?<div className="managed-cohort-confirm">
    <p>Ao sair, você não poderá voltar a este ciclo. Seu grupo, XP pessoal e histórico permanecem.</p>
    <div className="community-actions"><button type="button" disabled={busy} onClick={()=>void act(leave)}>Confirmar saída da turma</button><button type="button" disabled={busy} onClick={()=>setLeaving(false)}>Cancelar</button></div>
   </div>:<button type="button" disabled={busy} className="community-back" onClick={()=>setLeaving(true)}>Sair desta turma</button>)}
  </>}
 </section>;
}
