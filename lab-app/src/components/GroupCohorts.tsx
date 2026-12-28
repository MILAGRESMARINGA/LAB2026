import {useId,useRef,useState} from "react";
import {BookOpen,ClipboardList} from "lucide-react";
import {cohortParticipationLabel,listCohortRecords,type CohortListResult,type CohortRecord} from "../features/cohort-list";
import type {WorkspaceGroup} from "../features/reading-community";
import {percentage,type GroupDashboard} from "../features/group-dashboard";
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
  <p>Consulte os ciclos registrados no servidor. Esta consulta não ativa a competição, não inscreve leitores e não confirma que a leitura competitiva esteja liberada.</p>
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

export function GroupCohorts({group,report}:{group:WorkspaceGroup;report?:GroupDashboard}){
 const heading=useId();
 if(!group.is_member)return null;
 const leader=group.role==="Líder"||group.role==="Colíder";
 const week=report?.week??group.week;
 return <div className="group-cohorts">
  <section className="leader-section" aria-labelledby={heading}>
   <h2 id={heading}><ClipboardList size={20} aria-hidden="true"/> Turmas de leitura</h2>
   <p>{leader?"Organize ciclos de leitura sem alterar o vínculo com o grupo nem a jornada pessoal.":"Solicite sua inscrição e acompanhe suas turmas sem alterar sua jornada pessoal."}</p>
   <ManagedCohorts key={`manage-${group.id}`} groupId={group.id} leader={leader}/>
   <details><summary>Registros de turmas anteriores</summary>
    <RecordedCohorts key={`records-${group.id}`} groupId={group.id}/>
   </details>
  </section>
  <section className="leader-section">
   <h2><BookOpen size={20} aria-hidden="true"/> Acompanhamento do grupo</h2>
   <dl className="leader-metrics group-cohort-metrics">
    <div><dt>Pessoas no grupo</dt><dd>{format(report?.member_count??group.member_count)}</dd></div>
    {week!==null&&<div><dt>Leitura em 7 dias</dt><dd>{percentage(week)}</dd></div>}
    {report&&<><div><dt>Leitores ativos</dt><dd>{format(report.active)}</dd></div><div><dt>Inativos</dt><dd>{format(report.inactive)}</dd></div></>}
   </dl>
   <p className="group-cohort-caption">Indicadores do grupo, não das inscrições em turma.</p>
  </section>
  <ContextualGuide leader={leader}/>
 </div>;
}
