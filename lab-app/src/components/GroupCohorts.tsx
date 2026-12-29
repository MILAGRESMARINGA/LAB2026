import {useId,useRef,useState} from "react";
import {ClipboardList} from "lucide-react";
import {cohortParticipationLabel,listCohortRecords,type CohortListResult,type CohortRecord} from "../features/cohort-list";
import type {WorkspaceGroup} from "../features/reading-community";
import {ManagedCohorts} from "./ManagedCohorts";

const format=(value:number)=>value.toLocaleString("pt-BR");
const date=(value:string)=>new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Sao_Paulo"}).format(new Date(value));

function CohortMetrics({record}:{record:CohortRecord}){
 return <article className="group-cohort-record">
  <h3>{record.title}</h3>
  <p className="group-cohort-caption">Abertura registrada em {date(record.opened_at)} · {record.closed_at
   ?`${record.outcome==="completed"?"Concluída":"Encerrada antes da conclusão"} em ${date(record.closed_at)}`
   :"Sem encerramento registrado"}</p>
  <dl className="leader-metrics group-cohort-metrics">
   {([["Inscritos",record.totals.enrolled],["Com status ativo",record.totals.active],
    ["Concluíram",record.totals.completed],["Não concluíram",record.totals.not_completed]] as const).map(([label,value])=>
    <div key={label}><dt>{label}</dt><dd>{format(value)}</dd></div>)}
  </dl>
  {record.mine?<p><strong>Sua inscrição:</strong> {cohortParticipationLabel(record.mine.participation)} · {format(record.mine.completed_stages)}/365 etapas registradas · {format(record.mine.cohort_xp)} XP desta turma.</p>:
   <p>Você não tem inscrição registrada nesta turma.</p>}
 </article>;
}

function RecordedCohorts({groupId}:{groupId:string}){
 const [result,setResult]=useState<CohortListResult>();
 const [busy,setBusy]=useState(false);
 const pending=useRef(false);
 async function load(){
  if(pending.current)return;
  pending.current=true;setBusy(true);setResult(undefined);
  try{setResult(await listCohortRecords(groupId))}
  finally{pending.current=false;setBusy(false)}
 }
 return <>
  <p>Histórico de ciclos já registrados. Esta consulta não confirma que a leitura competitiva esteja liberada.</p>
  <div className="community-actions">
   <button type="button" disabled={busy} onClick={()=>void load()}>{busy?"Consultando…":result?"Atualizar registros":"Consultar turmas registradas"}</button>
  </div>
  {busy&&<p role="status">Consultando registros da turma…</p>}
  {result?.kind==="unavailable"&&<p role="status">Consulta de turmas indisponível neste ambiente.</p>}
  {result?.kind==="forbidden"&&<p role="alert">Você não tem acesso aos registros deste grupo.</p>}
  {result?.kind==="error"&&<p role="alert">Não foi possível confirmar os registros. Tente novamente.</p>}
  {result?.kind==="available"&&(result.records.length===0?<p role="status">Nenhuma turma registrada neste grupo.</p>:
   <div className="group-cohort-records">{result.records.map(record=><CohortMetrics key={record.id} record={record}/>)}</div>)}
 </>;
}

function ContextualGuide({leader}:{leader:boolean}){
 return <details className="leader-section group-cohort-guide">
  <summary>Guia da liderança e regras das turmas</summary>
  <h3>Grupo e turma são diferentes</h3>
  <p>O grupo reúne as pessoas; a turma organiza um ciclo de leitura com início, inscritos e término. Participar do grupo não significa estar inscrito numa turma.</p>
  {leader&&<>
   <h3>Organize seu grupo</h3>
   <ol>
    <li>Procure a igreja já cadastrada antes de criar outra. Grupos de família e amigos não precisam ter uma igreja.</li>
    <li>Em Participantes, convide pelo WhatsApp ou compartilhe o link e analise os pedidos de entrada.</li>
    <li>Em Dashboard, acompanhe a leitura mantendo o acolhimento e a jornada pessoal de cada leitor.</li>
   </ol>
  </>}
  <h3>Regras da competição (em homologação)</h3>
  <ul>
   <li>Inscrições com consentimento, inclusive entrada tardia no Dia 1, sem apagar XP pessoal.</li>
   <li>Três vidas por mês sem acúmulo; a quarta falta encerra a inscrição, preservando conta, grupo e histórico.</li>
   <li>Saída definitiva daquele ciclo. O último leitor elegível pode concluir, mantendo o resultado da turma.</li>
  </ul>
  <p className="group-cohort-caption">O cadastro, pedido e decisão são administrativos. A contagem de XP, vidas e o ciclo competitivo ainda dependem de validação e liberação no servidor.</p>
  <a className="community-back" href="/guia-do-lider" target="_blank" rel="noopener noreferrer">Abrir guia completo da liderança</a>
 </details>;
}

export function GroupCohorts({group,initialCohort}:{group:WorkspaceGroup;initialCohort?:string}){
 const heading=useId();
 if(!group.is_member)return null;
 const leader=group.role==="Líder"||group.role==="Colíder";
 return <div className="group-cohorts">
  <section className="leader-section" aria-labelledby={heading}>
   <h2 id={heading}><ClipboardList size={20} aria-hidden="true"/> Turmas de leitura</h2>
   <p>{leader?"Crie turmas e acompanhe as inscrições deste grupo.":"Veja suas turmas e inscrições disponíveis."}</p>
   <p className="competition-notice">Inscrições disponíveis. A leitura competitiva depende da liberação no servidor; o ranking por turma ainda está em homologação.</p>
   <ManagedCohorts key={`manage-${group.id}`} groupId={group.id} groupName={group.name} leader={leader} initialCohort={initialCohort}/>
   <details><summary>Registros de turmas anteriores</summary>
    <RecordedCohorts key={`records-${group.id}`} groupId={group.id}/>
   </details>
  </section>
  <ContextualGuide leader={leader}/>
 </div>;
}
