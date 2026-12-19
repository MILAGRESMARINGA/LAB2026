import {useEffect,useState,type ReactNode} from "react";
import {ArrowRight,KeyRound} from "lucide-react";
import {brazilianContactPhone,formatCpf,validCpf} from "../domain/brazilian-access";
import {authErrorMessage,getCpfLinked,linkCpf,signOut} from "../features/auth";

export function RequiredCpf({children,themeControl}:{children:ReactNode;themeControl:ReactNode}){
 const [status,setStatus]=useState<"checking"|"missing"|"linked"|"unavailable">("checking");
 const [revision,retry]=useState(0);
 const [cpf,setCpf]=useState("");
 const [phone,setPhone]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");

 useEffect(()=>{
  let active=true;
  void getCpfLinked()
   .then(linked=>{if(active)setStatus(linked?"linked":"missing")})
   .catch(()=>{if(active)setStatus("unavailable")});
  return()=>{active=false};
 },[revision]);

 async function save(){
  if(busy||!validCpf(cpf)||!brazilianContactPhone(phone))return;
  setBusy(true);setError("");
  try{
   await linkCpf(cpf,phone);
   setCpf("");setPhone("");setStatus("linked");
  }catch(error){setError(authErrorMessage(error))}
  finally{setBusy(false)}
 }

 if(status==="linked")return <>{children}</>;

 return <main className="access-page">
  <header className="access-top">
   <span className="access-brand-icon"><KeyRound size={22} aria-hidden="true"/></span>
   <span className="access-wordmark">LAB<span>GAME</span></span>
   {themeControl}
  </header>
  <section className="access-content" aria-labelledby="cpf-required-title">
   <div className="access-heading">
    <h1 id="cpf-required-title">Complete seu acesso</h1>
    {status==="missing"&&<p>Vincule seu CPF e o telefone com DDD à conta que você já usa.</p>}
   </div>
   {status==="checking"&&<p role="status">Consultando seu cadastro…</p>}
   {status==="unavailable"&&<>
    <p role="alert">Não foi possível consultar seu cadastro.</p>
    <button type="button" className="access-text" onClick={()=>{setStatus("checking");retry(value=>value+1)}}>Tentar novamente</button>
   </>}
   {status==="missing"&&<form className="access-form" onSubmit={event=>{event.preventDefault();void save()}}>
    <div className="access-fields">
     <label className="access-field">CPF
      <input name="cpf" inputMode="numeric" autoComplete="off" value={cpf} onChange={event=>setCpf(formatCpf(event.target.value))} placeholder="000.000.000-00" required/>
     </label>
     <label className="access-field">Telefone com DDD
      <input name="tel" type="tel" autoComplete="tel" value={phone} onChange={event=>setPhone(event.target.value)} placeholder="(44) 90000-0000" maxLength={25} required/>
     </label>
    </div>
    <button type="submit" className="access-primary" disabled={busy||!validCpf(cpf)||!brazilianContactPhone(phone)}>
     {busy?"Aguarde…":"Vincular à minha conta"}<ArrowRight size={20} aria-hidden="true"/>
    </button>
   </form>}
   {error&&<p className="access-feedback is-error" role="alert">{error}</p>}
   <button type="button" className="access-text" disabled={busy} onClick={()=>{
    void signOut().catch(error=>setError(authErrorMessage(error)));
   }}>Sair da conta</button>
  </section>
 </main>;
}
