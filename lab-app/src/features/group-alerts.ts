import {supabase} from "../lib/supabase";
import {readingCommunity} from "./reading-community";

export function readingReminderLink(phone:string,name:string,origin:string){
 const url=new URL("/?tab=journey",origin);
 const firstName=name.trim().split(/\s+/)[0];
 const greeting=firstName?"Olá, "+firstName+"!":"Olá!";
 return `https://wa.me/${phone}?text=${encodeURIComponent(`${greeting} Que tal fazer a leitura de hoje no LABGAME? Seu grupo está com você. ${url.href}`)}`;
}

export async function sendGroupAlert(group:string,reader:string){
 const receipt=await readingCommunity<{sent:boolean;id:string|null}>("group_alert_send",{group,reader});
 if(!receipt.sent||!receipt.id)return "Já foi enviado um alerta pelo app hoje.";
 try{
  const response=await supabase?.functions.invoke<{sent:number}>("group-reading-push",{body:{alert:receipt.id}});
  if(!response?.error&&Number(response?.data?.sent)>0)return "Alerta enviado por push e pelo app.";
 }catch{/* The recipient already has the in-app alert. */}
 return "Alerta enviado pelo app.";
}

export const canEnableGroupPush=()=>typeof Notification!=="undefined"&&"serviceWorker" in navigator&&"PushManager" in window;

function bytes(publicKey:string){
 return Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/")),char=>char.charCodeAt(0));
}

export async function groupPushEnabled(){
 const worker=await navigator.serviceWorker.getRegistration();
 const sub=await worker?.pushManager.getSubscription();
 if(!sub||Notification.permission!=="granted")return false;
 return (await readingCommunity<{enabled:boolean}>("group_push_status",{endpoint:sub.endpoint})).enabled;
}

export async function enableGroupPush(){
 const permission=await Notification.requestPermission();
 if(permission!=="granted")throw Error("O aparelho não autorizou notificações.");
 const worker=await navigator.serviceWorker.getRegistration();
 if(!worker?.active)throw Error("Reabra o LABGAME para ativar alertas neste aparelho.");
 const {key}=await readingCommunity<{key:string|null}>("group_push_key");
 if(!key)throw Error("O push ainda está indisponível. Os avisos aparecem no LABGAME.");
 const applicationServerKey=bytes(key);
 let subscription=await worker.pushManager.getSubscription();
 if(subscription?.options.applicationServerKey){
  const existing=new Uint8Array(subscription.options.applicationServerKey);
  if(existing.length!==applicationServerKey.length||existing.some((value,index)=>value!==applicationServerKey[index])){
   await subscription.unsubscribe();
   subscription=null;
  }
 }
 subscription??=await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
 const data=subscription.toJSON();
 await readingCommunity("group_push_subscribe",{endpoint:subscription.endpoint,...data.keys});
}

export async function disableGroupPush(){
 const worker=await navigator.serviceWorker.getRegistration();
 const sub=await worker?.pushManager.getSubscription();
 if(!sub)return;
 await readingCommunity("group_push_unsubscribe",{endpoint:sub.endpoint});
 await sub.unsubscribe();
}
