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

export function captureCupInvite(){
 if(typeof window==="undefined")return;
 const token=new URLSearchParams(window.location.hash.slice(1)).get("convite");
 if(!token||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token))return;
 try{
  sessionStorage.setItem("labgame.cup.invite",token);
  history.replaceState(null,"",window.location.pathname+"?tab=ranking");
 }catch{/* The original invitation remains in the URL if storage is unavailable. */}
}
export function hasCupInvite(){
 if(typeof window!=="undefined"&&/^#convite=[0-9a-f-]{36}$/i.test(window.location.hash))return true;
 try{return Boolean(sessionStorage.getItem("labgame.cup.invite"))}catch{return false}
}
