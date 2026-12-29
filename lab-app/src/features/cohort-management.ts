import {supabase} from "../lib/supabase";

export type CohortRequestStatus="pending"|"approved"|"declined"|"left_gc"|"cancelled";
export type CohortRequest={status:CohortRequestStatus;requested_at:string;decided_at:string|null};
export type CohortRosterRequest=CohortRequest&{reader_id:string;name:string};
export type ManagedCohort={
 id:string;gc_id:string;title:string;starts_on:string;created_at:string;closed_at:string|null;
 status:"scheduled"|"open"|"closed";close_reason:"leader"|"group_archived"|"completed"|"no_active_readers"|null;mine:CohortRequest|null;
 totals:Record<CohortRequestStatus,number>;requests:CohortRosterRequest[]|null;
};
export type ManagementList={kind:"available";cohorts:ManagedCohort[]}|{kind:"unavailable"|"forbidden"|"error"};
export const managementStatusLabels={pending:"Aguardando aprovação",approved:"Inscrição aprovada",declined:"Pedido recusado",left_gc:"Saiu do grupo",cancelled:"Pedido cancelado"} as const;
const statuses=Object.keys(managementStatusLabels) as CohortRequestStatus[];
function record(value:unknown):value is Record<string,unknown>{
 return Boolean(value&&typeof value==="object"&&!Array.isArray(value));
}
function iso(value:unknown):value is string{
 return typeof value==="string"&&Number.isFinite(Date.parse(value));
}
function validDay(value:unknown):value is string{
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+"T00:00:00Z");
 return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;
}
function parseRequest(value:unknown):CohortRequest|null{
 if(!record(value)||!statuses.includes(value.status as CohortRequestStatus)||!iso(value.requested_at)||
  !(value.decided_at===null||iso(value.decided_at)))return null;
 return {status:value.status as CohortRequestStatus,requested_at:value.requested_at,decided_at:value.decided_at};
}
// The role returned by the authenticated group RPC is not a substitute for
// server authorization. Drop any roster that is unexpectedly returned to a member.
export function parseManagedCohort(value:unknown,groupId:string,leader:boolean):ManagedCohort|null{
 if(!record(value)||value.gc_id!==groupId||typeof value.id!=="string"||!value.id||
  typeof value.title!=="string"||!value.title.trim()||!validDay(value.starts_on)||!iso(value.created_at)||
  !["scheduled","open","closed"].includes(String(value.status))||
  !(value.closed_at===null||iso(value.closed_at))||(value.status==="closed")!==(value.closed_at!==null)||
  ![null,"leader","group_archived","completed","no_active_readers"].includes(value.close_reason as string|null)||(value.status==="closed")!==(value.close_reason!==null)||
  !record(value.totals))return null;
 const totals={} as ManagedCohort["totals"];
 for(const key of statuses){
  const count=value.totals[key];
  if(typeof count!=="number"||!Number.isSafeInteger(count)||count<0)return null;
  totals[key]=count;
 }
 const mine=value.mine===null?null:parseRequest(value.mine);
 if(value.mine!==null&&!mine)return null;
 let requests:CohortRosterRequest[]|null=null;
 if(leader&&Array.isArray(value.requests)){
  requests=[];const seen=new Set<string>();
  for(const entry of value.requests){
   const parsed=parseRequest(entry);
   if(!parsed||!record(entry)||typeof entry.reader_id!=="string"||!entry.reader_id||seen.has(entry.reader_id)||
    typeof entry.name!=="string"||!entry.name.trim())return null;
   seen.add(entry.reader_id);requests.push({...parsed,reader_id:entry.reader_id,name:entry.name});
  }
 }else if(leader&&value.requests!==null)return null;
 return {id:value.id,gc_id:groupId,title:value.title,starts_on:value.starts_on,created_at:value.created_at,
  closed_at:value.closed_at,status:value.status as ManagedCohort["status"],close_reason:value.close_reason as ManagedCohort["close_reason"],mine,totals,requests};
}
type RpcError={code?:string;message?:string};
function unavailable(e:RpcError){return e.code==="PGRST202"||e.code==="42883"}
export async function listManagedCohorts(groupId:string,leader:boolean):Promise<ManagementList>{
 if(!supabase)return {kind:"unavailable"};
 try{
  const {data,error}=await supabase.rpc("lab_reading_cohort_management_list",{p_gc_id:groupId});
  if(error)return {kind:unavailable(error)?"unavailable":error.code==="42501"?"forbidden":"error"};
  if(!Array.isArray(data))return {kind:"error"};
  const cohorts:ManagedCohort[]=[],ids=new Set<string>();
  for(const row of data){
   const parsed=parseManagedCohort(row,groupId,leader);
   if(!parsed||ids.has(parsed.id))return {kind:"error"};
   ids.add(parsed.id);cohorts.push(parsed);
  }
  return {kind:"available",cohorts};
 }catch{return {kind:"error"}}
}
async function mutate(rpc:string,args:Record<string,string|boolean>){
 if(!supabase)throw Error("Gestão de turmas indisponível neste ambiente.");
 const {data,error}=await supabase.rpc(rpc,args);
 if(error){
  if(unavailable(error))throw Error("Gestão de turmas não está instalada neste ambiente.");
  if(error.code==="42501")throw Error("Você não tem autorização para esta ação.");
  if(error.code==="22023")throw Error("Confira os dados e o estado atual da turma.");
  if(error.code==="23505"||error.code==="55000")throw Error("A turma ou o pedido mudou. Atualize os registros.");
  throw Error("Não foi possível confirmar a ação no servidor. Atualize a lista antes de tentar novamente.");
 }
 return data;
}
export async function createManagedCohort(groupId:string,title:string,startsOn:string,requestId:string){
 const data=await mutate("lab_reading_cohort_management_create",{p_gc_id:groupId,p_title:title,p_starts_on:startsOn,p_request_id:requestId});
 const parsed=parseManagedCohort(data,groupId,true);
 if(!parsed)throw Error("O servidor não confirmou a criação. Atualize a lista; não crie outra turma.");
 return parsed;
}
export async function requestManagedCohort(cohortId:string){
 const data=await mutate("lab_reading_cohort_management_request",{p_cohort_id:cohortId});
 const parsed=parseRequest(data);
 if(!parsed)throw Error("O servidor não confirmou o pedido. Atualize a lista.");
 return parsed;
}
export async function decideManagedCohort(cohortId:string,readerId:string,approve:boolean){
 const data=await mutate("lab_reading_cohort_management_decide",{p_cohort_id:cohortId,p_reader_id:readerId,p_approve:approve});
 const parsed=parseRequest(data);
 if(!parsed||parsed.status!==(approve?"approved":"declined"))throw Error("O servidor não confirmou a decisão. Atualize a lista.");
 return parsed;
}
export async function closeManagedCohort(cohortId:string,groupId:string){
 const data=await mutate("lab_reading_cohort_management_close",{p_cohort_id:cohortId});
 const parsed=parseManagedCohort(data,groupId,true);
 if(!parsed||parsed.id!==cohortId||parsed.status!=="closed")throw Error("O servidor não confirmou o encerramento. Atualize a lista.");
 return parsed;
}
