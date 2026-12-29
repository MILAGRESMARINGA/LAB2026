import {supabase} from "../lib/supabase";
import {historicalChapters,historicalPlan} from "../domain/historical-plan";

export type CohortEnrollment={cohort_id:string;stage_number:number;completed_stages:number;cohort_xp:number;participation:"active"|"completed"|"eliminated"|"left_gc"|"left_cohort"};
export type CohortReply={code:string;enrollment?:CohortEnrollment;next_chapter_id?:string|null;eligible_at?:string|null;remaining_lives?:number;earned_cohort_xp?:number;earned_personal_base_xp?:number};
const natural=(value:unknown,max=Number.MAX_SAFE_INTEGER):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=max;
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
export function parseCohortReply(value:unknown,cohortId:string):CohortReply{
 if(!object(value)||typeof value.code!=="string")throw Error("Resposta da turma inválida. Atualize antes de continuar.");
 const out:CohortReply={code:value.code};
 if(value.enrollment!=null){
  const e=value.enrollment;
  if(!object(e)||e.cohort_id!==cohortId||!natural(e.stage_number,365)||e.stage_number<1||!natural(e.completed_stages,365)||!natural(e.cohort_xp)||!["active","completed","eliminated","left_gc","left_cohort"].includes(String(e.participation)))throw Error("Registro da turma inválido.");
  out.enrollment={cohort_id:cohortId,stage_number:e.stage_number,completed_stages:e.completed_stages,cohort_xp:e.cohort_xp,participation:e.participation as CohortEnrollment["participation"]};
 }
 if(value.eligible_at!==undefined){
  if(value.eligible_at!==null&&(typeof value.eligible_at!=="string"||!Number.isFinite(Date.parse(value.eligible_at))))throw Error("Prazo da turma inválido.");
  out.eligible_at=value.eligible_at;
 }
 for(const field of ["remaining_lives","earned_cohort_xp","earned_personal_base_xp"] as const){
  if(value[field]!==undefined){
   if(!natural(value[field],field==="remaining_lives"?3:undefined))throw Error("Pontuação ou vidas inválidas.");
   out[field]=value[field];
  }
 }
 if(out.code==="ready"){
  const e=out.enrollment;
  if(!e||e.participation!=="active"||!historicalChapters(historicalPlan[e.stage_number-1]).some(ch=>ch.id===value.next_chapter_id))throw Error("Capítulo não corresponde à etapa da turma.");
  out.next_chapter_id=value.next_chapter_id as string;
 }
 if(["stage_wait","enrollment_terminal","enrolled","already_enrolled","confirmed","already_confirmed","reading_open","left_cohort"].includes(out.code)&&!out.enrollment)throw Error("Registro da turma ausente.");
 return out;
}
export async function cohortReader(method:"reader_state"|"join"|"begin_chapter"|"confirm_chapter"|"leave",cohortId:string,chapter?:{id:string;stage:number}){
 if(!supabase)throw Error("Leitura da turma indisponível.");
 const {data,error}=await supabase.rpc("lab_reading_cohort_"+method,{p_cohort_id:cohortId,...(chapter?{p_chapter_id:chapter.id,p_stage:chapter.stage}:{})});
 if(error){
  if(["PGRST202","42883"].includes(error.code))throw Error("A leitura competitiva ainda não foi instalada neste ambiente.");
  if(error.code==="42501")throw Error("Você não tem acesso à leitura desta turma.");
  throw Error("Não foi possível confirmar a leitura no servidor. Atualize antes de tentar novamente.");
 }
 return parseCohortReply(data,cohortId);
}
export const cohortReaderMessages:Record<string,string>={
 reader_disabled:"A leitura competitiva ainda não foi liberada neste ambiente.",
 cohort_scheduled:"A turma ainda não começou.",
 approval_required:"Sua inscrição precisa ser aprovada pela liderança.",
 cohort_closed:"Esta turma foi encerrada.",
 cannot_rejoin:"Sua participação neste ciclo já terminou. Escolha outra turma.",
 another_active_enrollment:"Você já está participando de outra turma de leitura.",
 individual_journey_active:"Você tem uma jornada individual ativa. Ela não será interrompida automaticamente.",
 reading_too_fast:"O tempo mínimo de leitura ainda não terminou.",
 stage_locked:"A próxima etapa ainda não está liberada.",
 stage_wait:"Etapa concluída. Aguarde a liberação do próximo dia.",
 enrollment_terminal:"Sua participação neste ciclo foi encerrada.",
 chapter_out_of_order:"A etapa mudou. Atualize para ver o capítulo correto.",
 open_chapter_first:"Reabra o capítulo antes de confirmar.",
 enrollment_required:"Sua inscrição está aprovada. Inicie a leitura quando estiver pronto.",
 feature_disabled:"A leitura competitiva ainda não foi liberada."
};
