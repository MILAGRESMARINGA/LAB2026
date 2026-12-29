import {Link2,MessageCircle} from "lucide-react";
import {useRef,useState} from "react";
import {readingCommunity} from "../features/reading-community";
import {readingGroupInviteLinks} from "../features/reading-group-invite";

export function GroupInviteActions({group,name,manage=false,primaryOnly=false,context,cohortId}:{group:string;name:string;manage?:boolean;primaryOnly?:boolean;context?:string;cohortId?:string}){
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState<{text:string;error?:boolean}>();
 const [fallback,setFallback]=useState<string>();
 const pending=useRef(false);

 async function act(action:"share"|"copy"|"revoke"){
  if(pending.current)return;
  if(action==="revoke"&&!window.confirm("Cancelar o link atual deste grupo?"))return;
  pending.current=true;
  setBusy(true);setFeedback(undefined);setFallback(undefined);
  try{
   if(action==="revoke"){
    await readingCommunity("group_revoke_link",{group});
    setFeedback({text:"Link cancelado. O próximo convite terá um novo link."});
    return;
   }
   const invite=await readingCommunity<{token:string;expires:string}>("group_share_link",{group});
   const links=readingGroupInviteLinks(window.location.origin,invite.token,name,context,cohortId?{groupId:group,cohortId}:undefined);
   if(action==="share"){window.location.assign(links.whatsapp);return}
   try{
    await navigator.clipboard.writeText(links.url);
    setFeedback({text:"Link copiado!"});
   }catch{
    setFallback(links.url);
    setFeedback({text:"Selecione o link para copiá-lo."});
   }
  }catch(error){setFeedback({text:error instanceof Error?error.message:"Tente novamente.",error:true})}
  finally{pending.current=false;setBusy(false)}
 }

 return <div className="group-invite-actions">
  {!manage&&<button type="button" className={primaryOnly?"cup-primary access-primary":"cup-primary"} disabled={busy} onClick={()=>void act("share")}>
   <MessageCircle size={19} aria-hidden="true"/> {context?"Convidar para esta turma pelo WhatsApp":"Convidar pelo WhatsApp"}
  </button>}
  {!primaryOnly&&<button type="button" disabled={busy} onClick={()=>void act("copy")}>
   <Link2 size={18} aria-hidden="true"/> Copiar link do convite
  </button>}
  {manage&&<button type="button" disabled={busy} onClick={()=>void act("revoke")}>Cancelar link atual</button>}
  {feedback&&<p role={feedback.error?"alert":"status"}>{feedback.text}</p>}
  {fallback&&<input readOnly value={fallback} aria-label="Link do convite" onFocus={e=>e.target.select()}/>}
 </div>;
}
