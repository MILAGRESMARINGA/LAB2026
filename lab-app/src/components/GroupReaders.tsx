import {Bell,MessageCircle,X} from "lucide-react";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {canEnableGroupPush,disableGroupPush,enableGroupPush,groupPushEnabled,readingReminderLink,sendGroupAlert} from "../features/group-alerts";
import {readingCommunity,type GroupRosterPerson} from "../features/reading-community";

const pageSize=12;
const describe=(error:unknown)=>error instanceof Error?error.message:"Tente novamente.";

export function GroupReaders({group,revision,actions}:{
 group:string;revision:number;actions?:(reader:GroupRosterPerson)=>ReactNode;
}){
 const [people,setPeople]=useState<GroupRosterPerson[]>();
 const [error,setError]=useState("");
 const [page,setPage]=useState(0);
 const [retry,reload]=useState(0);
 useEffect(()=>{
  let current=true;
  setError("");
  void readingCommunity<GroupRosterPerson[]>("group_roster",{group}).then(data=>{if(current)setPeople(data)})
   .catch(e=>{if(current){setPeople(undefined);setError(describe(e))}});
  return()=>{current=false};
 },[group,revision,retry]);
 const safePage=Math.min(page,Math.max(0,Math.ceil((people?.length??0)/pageSize)-1));
 return <section className="leader-section group-reader-section" aria-label="Lista de participantes">
  <h2>Participantes{people?` (${people.length})`:""}</h2>
  {error?<p role="alert">{error} <button type="button" onClick={()=>reload(n=>n+1)}>Tentar novamente</button></p>:
   !people?<p role="status">Carregando participantes…</p>:<>
   <p className="competition-subtitle">XP registrado reúne o histórico clássico e a Jornada atual. Não é a pontuação do ranking nem o XP da turma.</p>
   <ul className="leader-roster">
    {people.slice(safePage*pageSize,(safePage+1)*pageSize).map(reader=><li key={reader.id}>
     <div className="group-reader-line">
      <strong>{reader.name}</strong>
      <small className="group-reader-status" data-read={reader.read_today}>{reader.read_today?"Leu hoje":"Ainda não leu"}</small>
     </div>
     <dl className="group-reader-stats">
      <div><dt>XP registrado</dt><dd>{reader.xp.toLocaleString("pt-BR")} XP</dd></div>
      <div><dt>Vidas do mês</dt><dd>{reader.lives} / 3</dd></div>
     </dl>
     <small>{reader.role}{reader.mine?" · Você":""}</small>
     {actions?.(reader)}
    </li>)}
   </ul>
   {people.length>pageSize&&<nav className="community-actions" aria-label="Páginas de participantes">
    <button type="button" disabled={!safePage} onClick={()=>setPage(safePage-1)}>Anterior</button>
    <button type="button" disabled={(safePage+1)*pageSize>=people.length} onClick={()=>setPage(safePage+1)}>Próxima</button>
   </nav>}
  </>}
 </section>;
}

export function ReaderReminder({group,reader}:{group:string;reader:GroupRosterPerson}){
 const pending=useRef(false);
 const [busy,setBusy]=useState(false);
 const [notified,setNotified]=useState(false);
 const [feedback,setFeedback]=useState<{text:string;error?:boolean}>();
 async function send(channel:"whatsapp"|"app"){
  if(pending.current)return;
  pending.current=true;setBusy(true);setFeedback(undefined);
  try{
   if(channel==="app"){
    const text=await sendGroupAlert(group,reader.id);
    setNotified(true);setFeedback({text});
   }else{
    const {phone}=await readingCommunity<{phone:string}>("group_whatsapp",{group,reader:reader.id});
    window.location.assign(readingReminderLink(phone,reader.name,window.location.origin));
   }
  }catch(e){setFeedback({text:describe(e),error:true})}
  finally{pending.current=false;setBusy(false)}
 }
 return <>
  <button type="button" disabled={busy} onClick={()=>void send("whatsapp")}><MessageCircle size={16} aria-hidden="true"/>Alerta pelo WhatsApp</button>
  <button type="button" disabled={busy||notified} onClick={()=>void send("app")}><Bell size={16} aria-hidden="true"/>Alerta pelo App</button>
  {feedback&&<p role={feedback.error?"alert":"status"}>{feedback.text}</p>}
 </>;
}

export function GroupPushControl(){
 const [enabled,setEnabled]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const supported=canEnableGroupPush();
 useEffect(()=>{
  let current=true;
  if(supported)void groupPushEnabled().then(value=>{if(current)setEnabled(value)}).catch(()=>undefined);
  return()=>{current=false};
 },[supported]);
 if(!supported)return null;
 async function toggle(){
  setBusy(true);setMessage("");
  try{
   if(enabled)await disableGroupPush();
   else await enableGroupPush();
   setEnabled(!enabled);
   setMessage(enabled?"Push desativado neste aparelho.":"Push ativado neste aparelho.");
  }catch(e){setMessage(describe(e))}
  finally{setBusy(false)}
 }
 return <div className="group-push-control">
  <button type="button" className="community-back" onClick={()=>void toggle()} disabled={busy}>
   <Bell size={16} aria-hidden="true"/>{enabled?"Desativar push neste aparelho":"Ativar push neste aparelho"}
  </button>
  {message&&<small role="status">{message}</small>}
 </div>;
}

type Notice={id:string;group:string};
export function GroupReadingAlerts({userId,onRead}:{userId:string;onRead:()=>void}){
 const [notice,setNotice]=useState<Notice>();
 const hidden=useRef(new Set<string>());
 useEffect(()=>{
  let current=true;
  let checking=false;
  setNotice(undefined);
  hidden.current.clear();
  async function check(){
   if(document.hidden||checking)return;
   checking=true;
   try{
    const items=await readingCommunity<Notice[]>("group_alert_inbox");
    if(current)setNotice(items.find(item=>!hidden.current.has(item.id)));
   }catch{/* A missing connection does not stop the signed-in app. */}
   finally{checking=false}
  }
  void check();
  const timer=window.setInterval(()=>void check(),45_000);
  window.addEventListener("focus",check);
  return()=>{current=false;window.clearInterval(timer);window.removeEventListener("focus",check)};
 },[userId]);
 if(!notice)return null;
 function dismiss(){
  if(!notice)return;
  hidden.current.add(notice.id);
  setNotice(undefined);
  void readingCommunity("group_alert_dismiss",{alert:notice.id}).catch(()=>undefined);
 }
 return <aside role="status" className="group-reading-notice">
  <Bell size={20} aria-hidden="true"/>
  <div><strong>Lembrete de {notice.group}</strong><p>Que tal fazer a leitura de hoje?</p>
   <button type="button" className="secondary-cta" onClick={()=>{dismiss();onRead()}}>Abrir leitura</button>
  </div>
  <button type="button" className="subtle-button" aria-label="Dispensar lembrete do grupo" onClick={dismiss}><X size={18} aria-hidden="true"/></button>
 </aside>;
}
