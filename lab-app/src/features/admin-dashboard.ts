import {supabase} from "../lib/supabase";

const keys=["auth_total","non_admin_users","churches","active_gcs","archived_gcs","reading_runs_v1","reading_runs_v2","cohorts"] as const;
export type AdminCountKey=(typeof keys)[number];
export type AdminDashboardResult={status:"denied"}|{status:"unavailable"}|{status:"allowed";counts:Partial<Record<AdminCountKey,number>>};
export function decodeAdminDashboard(value:unknown):AdminDashboardResult{
 if(value===null||typeof value!=="object"||Array.isArray(value)||!("allowed" in value))return {status:"unavailable"};
 if(value.allowed===false)return {status:"denied"};
 if(value.allowed!==true)return {status:"unavailable"};
 const counts:Partial<Record<AdminCountKey,number>>={};
 if("counts" in value&&value.counts&&typeof value.counts==="object"&&!Array.isArray(value.counts)){
  const raw=value.counts as Record<string,unknown>;
  for(const key of keys){const n=raw[key];if(typeof n==="number"&&Number.isSafeInteger(n)&&n>=0)counts[key]=n;}
 }
 return {status:"allowed",counts};
}
export async function fetchAdminDashboard(action:"access"|"overview"):Promise<AdminDashboardResult>{
 if(!supabase)return {status:"unavailable"};
 try{
  const {data,error}=await supabase.rpc("lab_admin_dashboard",{p_action:action});
  return error?{status:"unavailable"}:decodeAdminDashboard(data);
 }catch{return {status:"unavailable"};}
}
