import {supabase} from "../lib/supabase";

const participationLabels={
 active:"Ativa no registro", completed:"Concluída", eliminated:"Eliminada",
 left_gc:"Saída do grupo",left_cohort:"Saída da turma",
} as const;
type Participation=keyof typeof participationLabels;
type Totals={enrolled:number;active:number;completed:number;not_completed:number};
type Enrollment={participation:Participation;completed_stages:number;cohort_xp:number};
export type CohortRecord={
 id:string;title:string;opened_at:string;closed_at:string|null;outcome:"completed"|"ended_early"|null;
 totals:Totals;mine:Enrollment|null;
};
export type CohortListResult={kind:"available";records:CohortRecord[]}|{kind:"unavailable"}|{kind:"forbidden"}|{kind:"error"};
export const cohortParticipationLabel=(status:Participation)=>participationLabels[status];

function object(value:unknown):value is Record<string,unknown>{
 return typeof value==="object"&&value!==null&&!Array.isArray(value);
}
function count(value:unknown):value is number{
 return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
}
function timestamp(value:unknown):value is string{
 return typeof value==="string"&&Number.isFinite(Date.parse(value));
}

// Only retain the collective totals and caller's own enrollment. The RPC may
// return a leadership roster; we intentionally never display or store it.
export function parseCohortRecords(value:unknown,groupId:string):CohortRecord[]|null{
 if(!Array.isArray(value))return null;
 const records:CohortRecord[]=[];
 const seen=new Set<string>();
 for(const row of value){
  // New administrative cycles are displayed by the management endpoint.
  if(object(row)&&row.management_mode==="administrative"){if(row.gc_id!==groupId)return null;continue}
  if(!object(row)||row.gc_id!==groupId||row.plan_id!=="historica-2027-v1"||typeof row.id!=="string"||!row.id||seen.has(row.id)||
   typeof row.title!=="string"||!row.title.trim()||!timestamp(row.opened_at)||
   !(row.closed_at===null||timestamp(row.closed_at))||
   !(row.outcome===null||row.outcome==="completed"||row.outcome==="ended_early")||
   (row.closed_at===null)!==(row.outcome===null)||
   (row.closed_at!==null&&Date.parse(row.closed_at)<Date.parse(row.opened_at)))return null;
  const totals=row.totals;
  if(!object(totals)||!count(totals.enrolled)||!count(totals.active)||!count(totals.completed)||!count(totals.not_completed)||
   totals.active+totals.completed+totals.not_completed!==totals.enrolled)return null;
  let mine:Enrollment|null=null;
  if(row.mine!==null){
   const item=row.mine;
   if(!object(item)||item.cohort_id!==row.id||typeof item.participation!=="string"||
    !Object.prototype.hasOwnProperty.call(participationLabels,item.participation)||
    !count(item.completed_stages)||item.completed_stages>365||!count(item.cohort_xp)||totals.enrolled===0)return null;
   if(item.participation==="active"?totals.active===0:item.participation==="completed"
    ?totals.completed===0||item.completed_stages!==365:totals.not_completed===0)return null;
   mine={participation:item.participation as Participation,completed_stages:item.completed_stages,cohort_xp:item.cohort_xp};
  }
  seen.add(row.id);
  records.push({id:row.id,title:row.title,opened_at:row.opened_at,closed_at:row.closed_at,outcome:row.outcome,
   totals:{enrolled:totals.enrolled,active:totals.active,completed:totals.completed,not_completed:totals.not_completed},mine});
 }
 return records;
}

// This stable, membership-gated read contract does NOT establish whether the
// competitive release flag is enabled. Do not call sync, enroll or create here.
export async function listCohortRecords(groupId:string):Promise<CohortListResult>{
 if(!supabase)return {kind:"unavailable"};
 try{
  const {data,error}=await supabase.rpc("lab_reading_cohort_list",{p_gc_id:groupId});
  if(error){
   if(error.code==="PGRST202"||error.code==="42883")return {kind:"unavailable"};
   if(error.code==="42501")return {kind:"forbidden"};
   return {kind:"error"};
  }
  const records=parseCohortRecords(data,groupId);
  return records?{kind:"available",records}:{kind:"error"};
 }catch{return {kind:"error"}}
}
