import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Eye,EyeOff,Flame,KeyRound,Mail,UserRound} from "lucide-react";
import {
 authErrorMessage,EMAIL_CODE_TTL_MS,requestPasswordReset,resendSignUpConfirmation,
 signInWithIdentifier,signUp,validEmailCode,verifyEmailCode,validateRegistration
} from "../features/auth";
import {brazilianContactPhone,formatCpf,parseLoginIdentifier,validCpf} from "../domain/brazilian-access";
import {supabase} from "../lib/supabase";
import {recoveryAfterOtpPath} from "../lib/auth-urls";

export type AccessMode="login"|"signup"|"reset";

type Props={
 initialMode?:AccessMode;
 destination?:string;
 themeControl?:ReactNode;
 onBack?:()=>void;
};

const registrationSteps=[
 {title:"Qual é seu nome?",description:"Esse nome aparece no seu perfil do LABGAME."},
 {title:"Informe seu CPF",description:"Seu CPF identifica sua conta de forma única."},
 {title:"Qual é seu telefone?",description:"Informe um telefone brasileiro com DDD."},
 {title:"Qual é seu e-mail?",description:"Vamos enviar um código de confirmação para este endereço."},
 {title:"Crie sua senha",description:"Use ao menos 8 caracteres, com letras e números."},
] as const;
const passwordStep=registrationSteps.length-1;

export function AccountAccess({initialMode="login",destination,themeControl,onBack}:Props){
 const [mode,setMode]=useState(initialMode);
 const [signupStep,setSignupStep]=useState(0);
 const [identifier,setIdentifier]=useState("");
 const [cpf,setCpf]=useState("");
 const [phone,setPhone]=useState("");
 const [name,setName]=useState("");
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [showPassword,setShowPassword]=useState(false);
 const [waitingEmail,setWaitingEmail]=useState(false);
 const [otpCode,setOtpCode]=useState("");
 const [codeDeadline,setCodeDeadline]=useState(0);
 const [secondsLeft,setSecondsLeft]=useState(0);
 const codeExpired=waitingEmail&&secondsLeft===0;
 const [needsConfirmation,setNeedsConfirmation]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const prefix=useId();
 const heading=useRef<HTMLHeadingElement>(null);
 const moved=useRef(false);
 const signup=mode==="signup";
 const reset=mode==="reset";
 const login=mode==="login";

 useEffect(()=>{
  if(moved.current)heading.current?.focus();
 },[mode,waitingEmail,signupStep]);

 useEffect(()=>{
  if(!codeDeadline)return;
  const update=()=>setSecondsLeft(Math.max(0,Math.ceil((codeDeadline-Date.now())/1000)));
  update();
  const ticker=window.setInterval(update,250);
  return()=>window.clearInterval(ticker);
 },[codeDeadline]);

 function startCodeWindow(startedAt:number){
  setCodeDeadline(startedAt+EMAIL_CODE_TTL_MS);
  setSecondsLeft(Math.max(0,Math.ceil((startedAt+EMAIL_CODE_TTL_MS-Date.now())/1000)));
  setOtpCode("");
 }

 function changeMode(next:AccessMode){
  moved.current=true;
  setMode(next);
  setSignupStep(0);
  setCpf("");setPhone("");
  setPassword("");setShowPassword(false);setCodeDeadline(0);setSecondsLeft(0);
  setError("");setMessage("");setWaitingEmail(false);setNeedsConfirmation(false);setOtpCode("");
 }

 async function run(action:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setError("");setMessage("");
  try{await action()}
  catch(e){
   setError(authErrorMessage(e));
   if(login&&parseLoginIdentifier(identifier)?.kind==="email"&&e instanceof Error&&/Email not confirmed/i.test(e.message))setNeedsConfirmation(true);
  }finally{setBusy(false)}
 }

 function submit(){
  if(signup&&signupStep<passwordStep){
   const problem=signupStep===0&&(name.trim().length<2||name.trim().length>60)?"Informe seu nome com 2 a 60 caracteres.":
    signupStep===1&&!validCpf(cpf)?"Informe um CPF válido.":
    signupStep===2&&!brazilianContactPhone(phone)?"Informe um telefone brasileiro com DDD.":
    signupStep===3&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())?"Informe um e-mail válido.":"";
   setError(problem);
   if(!problem){moved.current=true;setSignupStep(step=>step+1)}
   return;
  }
  void run(async()=>{
   setNeedsConfirmation(false);
   const requestedAt=Date.now();
   if(signup){
    const problem=validateRegistration(name,email,password);
    if(problem)throw new Error(problem);
    const result=await signUp(email,password,name,"individual",{cpf,phone});
    if(result.emailConfirmationRequired){
     moved.current=true;
     startCodeWindow(requestedAt);
     setPassword("");setShowPassword(false);setCpf("");setPhone("");setWaitingEmail(true);
    }
   }else if(reset){
    await requestPasswordReset(email);
    startCodeWindow(requestedAt);
    moved.current=true;
    setWaitingEmail(true);
   }else{
    await signInWithIdentifier(identifier,password);
   }
  });
 }

 function confirmCode(){
  if(!validEmailCode(otpCode))return;
  void run(async()=>{
   if(Date.now()>=codeDeadline){
    setSecondsLeft(0);
    throw Error("O código expirou. Solicite um novo código.");
   }
   await verifyEmailCode(email,otpCode,reset?"recovery":"email");
   if(reset)window.location.assign(recoveryAfterOtpPath());
  });
 }

 function resend(){
  void run(async()=>{
   const requestedAt=Date.now();
   const target=login&&!waitingEmail?identifier:email;
   if(reset)await requestPasswordReset(target);
   else await resendSignUpConfirmation(target);
   startCodeWindow(requestedAt);
   if(login&&!waitingEmail){
    setEmail(target.trim());
    moved.current=true;
    setPassword("");setShowPassword(false);setWaitingEmail(true);setNeedsConfirmation(false);
   }
   setMessage("Se o envio estiver disponível, confira o e-mail mais recente e a pasta de spam.");
  });
 }

 const title=waitingEmail?"Confira seu e-mail":signup?registrationSteps[signupStep].title:reset?"Recuperar senha":"Entre na sua conta";
 const description=waitingEmail
  ?<>{reset?"Se este e-mail estiver cadastrado, você receberá instruções de recuperação em":"Se este e-mail estiver aguardando confirmação, você receberá instruções em"} <strong>{email.trim()}</strong>. Informe o código recebido em até 60 segundos.</>
  :signup?registrationSteps[signupStep].description
  :reset?"Informe o e-mail que você usa no LABGAME."
  :destination?`Entre para abrir ${destination}.`:"Continue sua leitura de onde parou.";
 const cta=waitingEmail?(reset?"Validar código":"Confirmar e-mail"):signup?(signupStep===passwordStep?"Criar minha conta":"Continuar"):reset?"Enviar código":"Entrar no LABGAME";
 const Icon=waitingEmail?Mail:reset?KeyRound:UserRound;

 return <main className="access-page" aria-label="Acesso ao LABGAME">
  <header className="access-top">
   {!login||waitingEmail||onBack
    ?<button className="access-back" type="button" aria-label={signup&&!waitingEmail&&signupStep>0?"Voltar uma etapa":"Voltar ao acesso"} disabled={busy} onClick={()=>{
     if(signup&&!waitingEmail&&signupStep>0){
      moved.current=true;setError("");setSignupStep(step=>step-1);
     }else if(login&&!waitingEmail)onBack?.();else changeMode("login");
    }}><ArrowLeft size={23}/></button>
    :<span className="access-brand-icon"><Flame size={22} aria-hidden="true"/></span>}
   <span className="access-wordmark">LAB<span>GAME</span></span>
   {themeControl}
  </header>
  {signup&&<div className="access-step">
   <span>Etapa {waitingEmail?registrationSteps.length+1:signupStep+1} de {registrationSteps.length+1}</span>
   <div className="access-progress" aria-hidden="true">
    {Array.from({length:registrationSteps.length+1},(_,index)=><span key={index} className={waitingEmail||index<=signupStep?"is-complete":""}/>)}
   </div>
  </div>}
  <section className="access-content" aria-labelledby={prefix+"title"}>
   <div className="access-heading">
    <span className="access-icon" aria-hidden="true"><Icon size={28}/></span>
    <h1 id={prefix+"title"} ref={heading} tabIndex={-1}>{title}</h1>
    <p>{description}</p>
   </div>
   <form className="access-form" onSubmit={e=>{e.preventDefault();if(waitingEmail)confirmCode();else submit()}}>
    {!waitingEmail?<div className="access-fields">
     {signup&&signupStep===0&&<div className="access-field">
      <label htmlFor={prefix+"name"}>Nome</label>
      <input id={prefix+"name"} name="name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={60} required placeholder="Seu nome"/>
     </div>}
     {signup&&signupStep===1&&<div className="access-field">
      <label htmlFor={prefix+"cpf"}>CPF</label>
      <input id={prefix+"cpf"} name="cpf" inputMode="numeric" autoComplete="off" value={cpf}
       onChange={e=>setCpf(formatCpf(e.target.value))} required placeholder="000.000.000-00"/>
     </div>}
     {signup&&signupStep===2&&<div className="access-field">
      <label htmlFor={prefix+"phone"}>Telefone</label>
      <input id={prefix+"phone"} name="tel" type="tel" autoComplete="tel" value={phone}
       onChange={e=>setPhone(e.target.value)} required maxLength={25} placeholder="(44) 90000-0000"/>
     </div>}
     {login&&<div className="access-field">
      <label htmlFor={prefix+"identifier"}>CPF, celular ou e-mail</label>
      <input id={prefix+"identifier"} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
       value={identifier} onChange={e=>{setIdentifier(e.target.value);setNeedsConfirmation(false)}} required maxLength={254}
       placeholder="Informe um dos três" aria-describedby={prefix+"identifier-hint"}/>
      <small id={prefix+"identifier-hint"}>Para entrar com o celular, use o DDD entre parênteses ou inclua +55.</small>
     </div>}
     {(reset||(signup&&signupStep===3))&&<div className="access-field">
      <label htmlFor={prefix+"email"}>E-mail</label>
      <input id={prefix+"email"} name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={e=>setEmail(e.target.value)} required placeholder="voce@exemplo.com"/>
     </div>}
     {(login||(signup&&signupStep===passwordStep))&&<div className="access-field">
      <label htmlFor={prefix+"password"}>Senha</label>
      <div className="access-password">
       <input id={prefix+"password"} name="password" type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={signup?"new-password":"current-password"} minLength={signup?8:undefined} required aria-describedby={signup?prefix+"password-hint":undefined} placeholder="Sua senha"/>
       <button type="button" aria-label={showPassword?"Ocultar senha":"Mostrar senha"} onClick={()=>setShowPassword(x=>!x)}>{showPassword?<EyeOff size={20}/>:<Eye size={20}/>}</button>
      </div>
      {signup&&<small id={prefix+"password-hint"}>Use ao menos 8 caracteres, com letras e números.</small>}
     </div>}
     {login&&<div className="access-login-options">
      <button type="button" className="access-text access-recover" disabled={busy} onClick={()=>{
       const parsed=parseLoginIdentifier(identifier);
       if(parsed?.kind==="email")setEmail(parsed.value);
       changeMode("reset");
      }}>Esqueci minha senha</button>
     </div>}
    </div>:<div className="access-fields">
     <div className="access-field">
      <label htmlFor={prefix+"otp"}>Código do e-mail</label>
      <input id={prefix+"otp"} name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required disabled={codeExpired} placeholder="Cole ou digite o código" value={otpCode} onChange={e=>setOtpCode(e.target.value.replace(/[\s-]/g,""))}/>
     </div>
     {codeExpired
      ?<p className="access-feedback" role="status">Código expirado. Solicite um novo.</p>
      :<small>O código expira em {secondsLeft}s.</small>}
     <button type="button" className="access-text access-recover" disabled={busy||!codeExpired} onClick={resend}>Solicitar novo código</button>
    </div>}
    {!supabase&&<p className="access-feedback is-error" role="alert">A conexão de contas está indisponível. Tente mais tarde.</p>}
    {error&&<p className="access-feedback is-error" role="alert">{error}</p>}
    {message&&<p className="access-feedback" role="status">{message}</p>}
    {needsConfirmation&&<button type="button" className="access-text" disabled={busy} onClick={resend}>Reenviar confirmação</button>}
    <div className="access-actions">
     <button type="submit" className="access-primary" disabled={busy||!supabase||(waitingEmail&&(codeExpired||!validEmailCode(otpCode)))}>
      {busy?"Aguarde…":cta}<ArrowRight size={20} aria-hidden="true"/>
     </button>
     <button type="button" className="access-text" disabled={busy} onClick={()=>changeMode(login&&!waitingEmail?"signup":"login")}>{login&&!waitingEmail?"Criar conta":"Já tenho conta. Entrar"}</button>
    </div>
   </form>
   {login&&!waitingEmail&&<a className="access-text" href="/leitura">Leitura bíblica</a>}
  </section>
 </main>;
}
