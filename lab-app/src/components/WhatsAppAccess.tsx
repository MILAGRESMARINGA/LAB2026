import {useEffect,useRef,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,BookOpen,Contact,Eye,EyeOff,KeyRound,MessageCircle,Smartphone} from "lucide-react";
import {brazilianMobile,formatBrazilianMobile,formatCpf,validCpf} from "../domain/brazilian-access";
import {createWhatsAppAccess,whatsAppAccessError} from "../features/whatsapp-access";
import {supabase} from "../lib/supabase";

type Step="cpf"|"phone"|"register"|"login"|"recover"|"code"|"password"|"done";
const details:Record<Step,{title:string;description:string;action:string;progress:number;icon:typeof Smartphone}>={
 cpf:{title:"Vamos começar",description:"Digite seu CPF para continuar o cadastro.",action:"Continuar",progress:1,icon:Contact},
 phone:{title:"Confirme seu WhatsApp",description:"Informe seu celular com DDD. Ele receberá o código para ativar a conta.",action:"Continuar",progress:2,icon:Smartphone},
 register:{title:"Crie sua conta",description:"Escolha um nome e uma senha. Depois, envie o código para seu WhatsApp.",action:"Enviar código",progress:3,icon:KeyRound},
 login:{title:"Entre com seu celular",description:"Digite o celular e a senha da sua conta LABGAME.",action:"Entrar",progress:1,icon:Smartphone},
 recover:{title:"Recupere sua senha",description:"Digite o celular confirmado na sua conta para receber um código pelo WhatsApp.",action:"Enviar código",progress:1,icon:KeyRound},
 code:{title:"Digite o código",description:"Se o celular puder receber a confirmação, o código chegará pelo WhatsApp. Use a mensagem mais recente.",action:"Confirmar código",progress:3,icon:MessageCircle},
 password:{title:"Crie uma nova senha",description:"Use ao menos 8 caracteres, com letras e números.",action:"Salvar nova senha",progress:3,icon:KeyRound},
 done:{title:"Senha atualizada",description:"Entre com seu celular e sua nova senha.",action:"Voltar ao login",progress:3,icon:KeyRound}
};
const previous:Partial<Record<Step,Step>>={phone:"cpf",register:"phone",login:"cpf",recover:"login",done:"login"};

type Props={themeControl:ReactNode;onUseEmail:()=>void;onTry?:()=>void;initialStep?:"cpf"|"login"|"recover"};

export default function WhatsAppAccess({themeControl,onUseEmail,onTry,initialStep="cpf"}:Props){
 const [step,setStep]=useState<Step>(initialStep);
 const [cpf,setCpf]=useState("");
 const [phone,setPhone]=useState("");
 const [name,setName]=useState("");
 const [password,setPassword]=useState("");
 const [show,setShow]=useState(false);
 const [code,setCode]=useState("");
 const [registration,setRegistration]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [cooldown,setCooldown]=useState(0);
 const api=useRef<ReturnType<typeof createWhatsAppAccess>>();
 const heading=useRef<HTMLHeadingElement>(null);
 const changed=useRef(false);
 const {title,description,action,progress,icon:Icon}=details[step];

 useEffect(()=>{if(changed.current)heading.current?.focus()},[step]);
 useEffect(()=>{
  if(cooldown===0)return;
  const timer=setTimeout(()=>setCooldown(value=>value-1),1000);
  return()=>clearTimeout(timer);
 },[cooldown]);

 function go(next:Step){
  changed.current=true;
  setStep(next);setError("");setMessage("");
  setShow(false);
 }

 function back(){
  if(step==="password"){
   api.current=undefined;
   setPassword("");setCode("");
   go("recover");
  }else if(step==="code"){
   setCode("");
   go(registration?"phone":"recover");
  }else{
   const target=previous[step];
   if(target)go(target);
   else onUseEmail();
  }
 }

 function request(action:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setError("");setMessage("");
  void action().catch(e=>setError(whatsAppAccessError(e))).finally(()=>setBusy(false));
 }

 function submit(){
  if(busy)return;
  if(step==="cpf"){
   if(!validCpf(cpf)){setError("Confira os dígitos do CPF.");return;}
   setCpf("");
   go("phone");
   return;
  }
  if(step==="done"){go("login");return;}
  const number=brazilianMobile(phone);
  if(!number){setError("Informe um celular válido com DDD.");return;}
  if(step==="phone"){go("register");return;}
  request(async()=>{
   const auth=api.current??(api.current=createWhatsAppAccess());
   if(step==="register"){
    await auth.register(number,name,password);
    setRegistration(true);setPassword("");setCode("");setCooldown(45);go("code");
   }else if(step==="login"){
    await auth.signIn(number,password);
   }else if(step==="recover"){
    await auth.requestCode(number);
    setRegistration(false);setPassword("");setCode("");setCooldown(45);go("code");
   }else if(step==="code"){
    await auth.confirmCode(number,code,registration);
    setCode("");
    if(!registration)go("password");
   }else if(step==="password"){
    await auth.resetPassword(password);
    setPassword("");api.current=undefined;go("done");
   }
  });
 }

 function resend(){
  const number=brazilianMobile(phone);
  if(!number||cooldown>0)return;
  request(async()=>{
   await (api.current??(api.current=createWhatsAppAccess())).requestCode(number);
   setCode("");setCooldown(45);
   setMessage("Confira a mensagem mais recente no WhatsApp.");
  });
 }

 const phoneField=step==="phone"||step==="login"||step==="recover";
 const passwordField=step==="register"||step==="login"||step==="password";
 return <main className="access-page" aria-label="Acesso ao LABGAME">
  <header className="access-top">
   <button type="button" className="access-back" aria-label="Voltar" disabled={busy} onClick={back}><ArrowLeft size={23}/></button>
   <span>Acesso ao app</span>
   {themeControl}
  </header>
  <div className="access-progress access-progress-whatsapp" aria-hidden="true">
   {[1,2,3].map(segment=><span key={segment} className={segment<=progress?"is-complete":""}/>)}
  </div>
  <section className="access-content" aria-labelledby="whatsapp-access-title">
   <div className="access-heading">
    <span className="access-icon" aria-hidden="true"><Icon size={28}/></span>
    <h1 id="whatsapp-access-title" ref={heading} tabIndex={-1}>{title}</h1>
    <p>{description}</p>
   </div>
   <form className="access-form" onSubmit={e=>{e.preventDefault();submit()}}>
    <fieldset className="access-fields access-whatsapp-fields" disabled={busy}>
     {step==="cpf"&&<div className="access-field">
      <label htmlFor="access-cpf">CPF</label>
      <input id="access-cpf" value={cpf} onChange={e=>setCpf(formatCpf(e.target.value))} inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" required/>
     </div>}
     {phoneField&&<div className="access-field">
      <label htmlFor="access-mobile">Celular com DDD</label>
      <input id="access-mobile" type="tel" name="phone" value={phone} onChange={e=>setPhone(formatBrazilianMobile(e.target.value))} autoComplete={step==="login"?"username":"tel-national"} placeholder="(00) 00000-0000" required/>
     </div>}
     {step==="register"&&<div className="access-field">
      <label htmlFor="access-phone-name">Nome</label>
      <input id="access-phone-name" autoComplete="name" minLength={2} maxLength={60} required value={name} onChange={e=>setName(e.target.value)}/>
     </div>}
     {passwordField&&<div className="access-field">
      <label htmlFor="access-phone-password">{step==="password"?"Nova senha":"Senha"}</label>
      <div className="access-password">
       <input id="access-phone-password" type={show?"text":"password"} autoComplete={step==="login"?"current-password":"new-password"}
        value={password} onChange={e=>setPassword(e.target.value)} minLength={step==="login"?undefined:8} required/>
       <button type="button" aria-label={show?"Ocultar senha":"Mostrar senha"} onClick={()=>setShow(value=>!value)}>{show?<EyeOff size={20}/>:<Eye size={20}/>}</button>
      </div>
      {step==="register"&&<small>Use ao menos 8 caracteres, com letras e números.</small>}
     </div>}
     {step==="login"&&<button type="button" className="access-text access-recover" disabled={busy} onClick={()=>{setPassword("");go("recover")}}>Esqueci minha senha</button>}
     {step==="code"&&<>
      <div className="access-field">
       <label htmlFor="access-phone-code">Código do WhatsApp</label>
       <input id="access-phone-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required value={code}
        onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="Cole ou digite o código"/>
      </div>
      <button type="button" className="access-text access-recover" onClick={resend} disabled={busy||cooldown>0}>{cooldown>0?"Reenviar em "+cooldown+" s":"Reenviar código"}</button>
     </>}
    </fieldset>
    {error&&<p className="access-feedback is-error" role="alert">{error}</p>}
    {message&&<p className="access-feedback" role="status">{message}</p>}
    <div className="access-actions">
     <button type="submit" className="access-primary" disabled={busy||!supabase}>
      {busy?"Aguarde…":action}<ArrowRight size={20} aria-hidden="true"/>
     </button>
     {step==="cpf"&&<button type="button" className="access-text" onClick={()=>go("login")}>Já tenho senha</button>}
     {step==="login"&&<button type="button" className="access-text" disabled={busy} onClick={()=>{setPassword("");go("cpf")}}>Criar conta</button>}
     {(step==="cpf"||step==="login"||step==="recover")&&<button type="button" className="access-demo" disabled={busy} onClick={onUseEmail}>Acessar conta anterior por e-mail</button>}
    </div>
   </form>
   {step==="cpf"&&onTry&&<button className="access-demo" type="button" onClick={onTry}><BookOpen size={17} aria-hidden="true"/> Experimentar a primeira conquista</button>}
  </section>
 </main>;
}
