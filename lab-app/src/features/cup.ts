import {rememberInviteTarget,forgetInviteTarget} from "./cohort-invite-target";
import {supabase} from "../lib/supabase";

export async function cup<T>(action:string,data:Record<string,unknown>={}):Promise<T>{
 if(!supabase)throw Error("Conecte-se para abrir os campeonatos.");
 const res=await supabase.rpc("lab_cup",{p_action:action,p_data:data});
 if(res.error){
  if(res.error.code==="P0001")throw Error(res.error.message);
  if(res.error.code==="23505")throw Error("Este cadastro já existe. Atualize a página.");
  throw Error("Não foi possível carregar os campeonatos. Tente novamente.");
 }
 return res.data as T;
}

const inviteKey="labgame.cup.invite";
const savedKey="labgame.reading.invites";
const isInvite=(token:string|null):token is string=>Boolean(token&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token));

function savedInvites():string[]{
 try{
  const values:unknown=JSON.parse(localStorage.getItem(savedKey)??"[]");
  return Array.isArray(values)?values.filter(token=>typeof token==="string"&&isInvite(token)):[];
 }catch{return []}
}

export function currentCupInvite():string|null{
 if(typeof window==="undefined")return null;
 const fromLink=new URLSearchParams(window.location.hash.slice(1)).get("convite");
 if(isInvite(fromLink))return fromLink;
 try{
  const active=sessionStorage.getItem(inviteKey);
  if(isInvite(active))return active;
 }catch{/* Read the persistent list if available. */}
 return savedInvites()[0]??null;
}

export function captureCupInvite(){
 if(typeof window==="undefined")return;
 const params=new URLSearchParams(window.location.hash.slice(1));
 const token=params.get("convite");
 if(!isInvite(token))return;
 rememberInviteTarget(token,params);
 try{
  sessionStorage.setItem(inviteKey,token);
  localStorage.setItem(savedKey,JSON.stringify([...savedInvites().filter(value=>value!==token),token].slice(-20)));
  const url=new URL(window.location.href);
  url.hash="";
  url.searchParams.set("tab","groups");
  history.replaceState(null,"",url);
 }catch{/* The original invitation stays in the URL if storage is unavailable. */}
}

export function finishCupInvite(token:string){
 forgetInviteTarget(token);
 try{
  if(sessionStorage.getItem(inviteKey)===token)sessionStorage.removeItem(inviteKey);
 }catch{/* Storage can be unavailable in private mode. */}
 try{
  localStorage.setItem(savedKey,JSON.stringify(savedInvites().filter(saved=>saved!==token)));
 }catch{/* The current client can still dismiss this entry. */}
 const url=new URL(window.location.href);
 if(new URLSearchParams(url.hash.slice(1)).get("convite")===token){
  url.hash="";
  history.replaceState(null,"",url);
 }
}

export const hasCupInvite=()=>Boolean(currentCupInvite());
