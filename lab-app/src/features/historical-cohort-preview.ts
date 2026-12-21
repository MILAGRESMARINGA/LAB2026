import {supabase} from "../lib/supabase";

export const historicalCohortUiEnabled=import.meta.env.VITE_LAB_HISTORICAL_AUTH_PREVIEW==="true";
export type AuthCohortEnrollment={
 stage_number:number; completed_stages:number; cohort_xp:number;
 participation:"active"|"completed"|"eliminated"|"left_gc";
};
export type AuthCohort={
 id:string; title:string; opened_at:string; closed_at:string|null;
 outcome:"completed"|"ended_early"|null; mine:AuthCohortEnrollment|null;
 totals:{enrolled:number;active:number;completed:number;not_completed:number};
};
export type CohortReply={
 code:string; enrollment?:AuthCohortEnrollment|null; eligible_at?:string|null;
 next_chapter_id?:string|null; remaining_lives?:number; life_month?:string;
 active_cohort_id?:string; earned_personal_base_xp?:number; earned_cohort_xp?:number;
};
type Method="list"|"create"|"join"|"sync"|"reader_state"|"begin_chapter"|"confirm_chapter";
export async function cohortRpc<T>(method:Method,args:Record<string,string|number>):Promise<T>{
 if(!historicalCohortUiEnabled||!supabase)throw Error("Ambiente autenticado de teste indisponível.");
 const {data,error}=await supabase.rpc("lab_reading_cohort_"+method,args);
 if(error)throw Error("Não foi possível concluir a ação da turma. Confira seu acesso e tente novamente.");
 return data as T;
}
