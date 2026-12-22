import {supabase} from "../lib/supabase";

export type CohortDraft={status:"draft";group_id:string;title:string;created_at:string};
export async function cohortDraft(group:string,title?:string):Promise<CohortDraft|null>{
 if(!supabase)throw Error("Rascunhos de turma indisponíveis neste ambiente.");
 const isCreate=title!==undefined;
 const args=isCreate?{p_group_id:group,p_title:title}:{p_group_id:group};
 const {data,error}=await supabase.rpc(isCreate?"lab_reading_cohort_draft_create":"lab_reading_cohort_draft_get",args);
 if(error){
  if(error.code==="42501")throw Error("Somente a liderança deste grupo pode administrar o rascunho.");
  if(error.code==="22023")throw Error("Use um nome de 2 a 100 caracteres.");
  throw Error("Não foi possível acessar o rascunho. Tente novamente.");
 }
 if(data===null&&!isCreate)return null;
 if(!data||data.status!=="draft"||data.group_id!==group||typeof data.title!=="string"||typeof data.created_at!=="string"){
  throw Error("Não foi possível confirmar o rascunho.");
 }
 return data as CohortDraft;
}
