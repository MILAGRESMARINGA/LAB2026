import {useEffect,useId,useState,type FormEvent} from "react";
import {Mail} from "lucide-react";
import {formatCpf} from "../domain/brazilian-access";
import {
 approveEmailReview,confirmEmailChange,EmailChangeError,listEmailReviews,retryEmailNotice,startEmailChange,submitLostEmail,
 type ReviewRequest
} from "../features/email-change";
import "./email-change.css";

const message=(e:unknown)=>e instanceof Error?e.message:"Não foi possível concluir a operação.";

export function ChangeEmailPanel({onChanged}:{onChanged:(email:string)=>void}){
 const prefix=useId();
 const [open,setOpen]=useState(false);
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [code,setCode]=useState("");
 const [request,setRequest]=useState<{id:string;deadline:number}|null>(null);
 const [seconds,setSeconds]=useState(0);
 const [complete,setComplete]=useState(false);
 const [pending,setPending]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!request||complete)return;
  const update=()=>setSeconds(Math.max(0,Math.ceil((request.deadline-Date.now())/1000)));
  update();
  const timer=window.setInterval(update,250);
  return()=>window.clearInterval(timer);
 },[request,complete]);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||complete)return;
  setBusy(true);
  setError("");
  try{
   if(request){
    if(seconds===0||code.length!==6)return;
    const result=await confirmEmailChange(request.id,code);
    setPending(Boolean(result.notificationPending));
    setComplete(true);
    onChanged(email.trim().toLowerCase());
   }else{
    const startedAt=Date.now();
    const result=await startEmailChange(email,password);
    setRequest({id:result.id,deadline:startedAt+result.expiresIn*1000});
    setSeconds(Math.max(0,Math.ceil((startedAt+result.expiresIn*1000-Date.now())/1000)));
    setPassword("");
   }
  }catch(e){
   setError(message(e));
   if(e instanceof EmailChangeError&&["expired","exhausted"].includes(e.reason??"")){
    setRequest(null);
    setCode("");
   }
  }finally{setBusy(false)}
 }
 async function retry(){
  if(busy||!request)return;
  setBusy(true);setError("");
  try{setPending(Boolean((await retryEmailNotice(request.id)).notificationPending))}
  catch(e){setError(message(e))}
  finally{setBusy(false)}
 }

 return <div className="email-change">
  <button className="secondary-cta email-change-toggle" type="button" aria-expanded={open} aria-controls={prefix+"panel"}
   disabled={busy} onClick={()=>{setOpen(!open);if(open)setPassword("")}}>
   <Mail size={18} aria-hidden="true"/>Alterar e-mail
  </button>
  <div id={prefix+"panel"} hidden={!open}>
   {complete?<div className="email-change-form">
    <p role="status">E-mail da conta atualizado.</p>
    {pending&&<><p>O envio do aviso de segurança está pendente.</p><button type="button" className="secondary-cta" disabled={busy} onClick={()=>void retry()}>Reenviar aviso</button></>}
   </div>:<form className="email-change-form" onSubmit={submit}>
    {request?<>
     <p>Digite o código de 6 dígitos enviado para <strong>{email.trim()}</strong>.</p>
     <label className="ps-field" htmlFor={prefix+"code"}><span>Código do novo e-mail</span>
      <input id={prefix+"code"} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required disabled={!seconds||busy}
       value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))}/>
     </label>
     <p className="small-caption">{seconds?"Expira em "+seconds+" s.":"O código expirou."}</p>
     <button type="submit" className="primary-cta" disabled={busy||!seconds||code.length!==6}>Confirmar novo e-mail</button>
     <button type="button" className="secondary-cta" disabled={busy} onClick={()=>{setRequest(null);setCode("");setError("")}}>Recomeçar</button>
    </>:<>
     <label className="ps-field" htmlFor={prefix+"password"}><span>Senha atual</span>
      <input id={prefix+"password"} type="password" autoComplete="current-password" value={password}
       required maxLength={256} disabled={busy} onChange={e=>setPassword(e.target.value)}/>
     </label>
     <label className="ps-field" htmlFor={prefix+"email"}><span>Novo e-mail</span>
      <input id={prefix+"email"} type="email" autoCapitalize="none" required value={email}
       maxLength={254} disabled={busy} onChange={e=>setEmail(e.target.value)}/>
     </label>
     <button type="submit" className="primary-cta" disabled={busy}>{busy?"Aguarde…":"Enviar código"}</button>
    </>}
   </form>}
   {error&&<p role="alert" className="feedback-message">{error}</p>}
  </div>
 </div>;
}

export function LostEmailRequest({initialCpf}:{initialCpf:string}){
 const prefix=useId();
 const [cpf,setCpf]=useState<string|null>(null);
 const [phone,setPhone]=useState("");
 const [name,setName]=useState("");
 const [email,setEmail]=useState("");
 const [busy,setBusy]=useState(false);
 const [done,setDone]=useState(false);
 const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||done)return;
  setBusy(true);setError("");
  try{
   await submitLostEmail({cpf:cpf??initialCpf,phone,name,email});
   setDone(true);setCpf("");setPhone("");setName("");setEmail("");
  }catch(e){setError(message(e))}
  finally{setBusy(false)}
 }
 return <details className="email-change-lost">
  <summary>Não tenho mais acesso ao meu e-mail</summary>
  {done?<p role="status" className="access-feedback">Seu pedido foi enviado para análise da equipe de suporte.</p>:
   <form className="email-change-form" onSubmit={submit}>
    <label className="access-field" htmlFor={prefix+"cpf"}>CPF
     <input id={prefix+"cpf"} required inputMode="numeric" value={cpf??initialCpf} onChange={e=>setCpf(formatCpf(e.target.value))}/>
    </label>
    <label className="access-field" htmlFor={prefix+"mobile"}>Celular cadastrado
     <input id={prefix+"mobile"} required type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)}/>
    </label>
    <label className="access-field" htmlFor={prefix+"name"}>Nome completo
     <input id={prefix+"name"} required autoComplete="name" minLength={3} maxLength={120} value={name} onChange={e=>setName(e.target.value)}/>
    </label>
    <label className="access-field" htmlFor={prefix+"newEmail"}>Novo e-mail
     <input id={prefix+"newEmail"} required type="email" autoCapitalize="none" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/>
    </label>
    <button type="submit" className="access-primary" disabled={busy}>{busy?"Aguarde…":"Enviar pedido para análise"}</button>
    {error&&<p role="alert" className="access-feedback is-error">{error}</p>}
   </form>}
 </details>;
}

export function EmailChangeReviewQueue(){
 const [items,setItems]=useState<ReviewRequest[]>([]);
 const [confirmed,setConfirmed]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 async function reload(){
  setError("");
  try{setItems(await listEmailReviews())}
  catch(e){setError(message(e))}
 }
 async function act(item:ReviewRequest){
  if(busy||item.status!=="concluida"&&confirmed!==item.id)return;
  setBusy(true);setError("");setNotice("");
  try{
   const outcome=await (item.status==="concluida"?retryEmailNotice(item.id):approveEmailReview(item.id));
   setNotice(outcome.notificationPending?"A alteração foi aplicada. Há notificações pendentes.":"Solicitação concluída e notificações enviadas.");
   setConfirmed("");
   await reload();
  }catch(e){setError(message(e))}
  finally{setBusy(false)}
 }
 return <details className="email-change-review" onToggle={e=>{if(e.currentTarget.open)void reload()}}>
  <summary>Solicitações de troca de e-mail</summary>
  <button type="button" disabled={busy} onClick={()=>void reload()}>Atualizar solicitações</button>
  {error&&<p role="alert">{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {items.length===0?<p>Nenhuma solicitação pendente.</p>:
   <ul>{items.map(item=><li key={item.id}>
    <strong>{item.submitted_name}</strong>
    <p>Nome cadastrado: {item.registered_name??"indisponível"}</p>
    <p>CPF final {item.cpf_last_two} · celular final {item.mobile_last_four}</p>
    <p>Novo e-mail: {item.new_email}</p>
    <time dateTime={item.requested_at}>{new Date(item.requested_at).toLocaleString("pt-BR")}</time>
    {item.status!=="concluida"&&<label><input type="checkbox" checked={confirmed===item.id} disabled={busy}
     onChange={e=>setConfirmed(e.target.checked?item.id:"")}/> Confirmei a identidade por um canal independente.</label>}
    <button type="button" disabled={busy||item.status!=="concluida"&&confirmed!==item.id} onClick={()=>void act(item)}>
     {item.status==="concluida"?"Reenviar notificações":"Aprovar troca de e-mail"}
    </button>
   </li>)}</ul>}
 </details>;
}
