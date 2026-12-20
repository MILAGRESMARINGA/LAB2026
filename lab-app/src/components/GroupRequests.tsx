import {useEffect,useState} from "react";
import {readingCommunity,type GroupRequest} from "../features/reading-community";

const describe=(error:unknown)=>error instanceof Error?error.message:"Tente novamente.";

export function GroupRequests({group,onChange}:{group:string;onChange?:()=>void}){
 const [open,setOpen]=useState(false);
 const [requests,setRequests]=useState<GroupRequest[]>();
 const [retry,reload]=useState(0);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 useEffect(()=>{

  let live=true;
  setRequests(undefined);setError("");
  void readingCommunity<GroupRequest[]>("requests",{group}).then(items=>{if(live)setRequests(items)})
   .catch(e=>{if(live)setError(describe(e))});
  return()=>{live=false};
 },[group,retry]);
 async function review(reader:string,approve:boolean){
  if(busy)return;
  setBusy(true);setError("");setNotice("");
  try{
   await readingCommunity("review",{group,reader,approve});
   reload(n=>n+1);setNotice(approve?"Pedido aceito. O leitor entrou no grupo.":"Pedido recusado.");
   onChange?.();
  }catch(e){setError(describe(e))}finally{setBusy(false)}
 }
 return <div className="cup-stack">
  <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Pedidos pendentes{requests?` (${requests.length===30?"30+":requests.length})`:""}</button>
  {open&&<>
   {notice&&<p role="status">{notice}</p>}
   {error&&<><p role="alert">{error}</p><button type="button" onClick={()=>reload(n=>n+1)}>Atualizar pedidos</button></>}
   {!requests&&!error&&<p role="status">Carregando pedidos…</p>}
   {requests?.length===0&&<p>Nenhum pedido aguardando resposta.</p>}
   {requests?.map(p=><div className="community-search-result" key={p.reader}><strong>{p.name}</strong>
    <div className="community-actions">
     <button type="button" disabled={busy} onClick={()=>void review(p.reader,true)}>Aprovar pedido</button>
     <button type="button" disabled={busy} onClick={()=>void review(p.reader,false)}>Recusar pedido</button>
    </div>
   </div>)}
  </>}
 </div>;
}
