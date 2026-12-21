import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Eye,EyeOff,Flame,KeyRound,Mail,UserRound} from "lucide-react";
import {
 authErrorMessage,checkFirstAccessCpf,CpfAccessError,EMAIL_CODE_TTL_MS,findEmailHint,requestCpfRecovery,
 sendFirstAccessCode,signInWithIdentifier,signUp,verifyCpfRecovery,verifyFirstAccessCode
} from "../features/auth";
import {formatCpf,parseLoginIdentifier,validCpf} from "../domain/brazilian-access";
import {supabase} from "../lib/supabase";
import {recoveryAfterOtpPath} from "../lib/auth-urls";
import {LostEmailRequest} from "./EmailChange";

export type AccessMode="login"|"signup"|"reset";
type Screen="login"|"signupCpf"|"signupEmail"|"signupCode"|"signupDetails"|"cpfExists"|
 "recoveryCpf"|"recoveryCode"|"emailHint"|"emailHintResult";
type Props={
 initialMode?:AccessMode;
 adminLogin?:boolean;
 destination?:string;
 themeControl?:ReactNode;
 onBack?:()=>void;
};

const initialScreens={login:"login",signup:"signupCpf",reset:"recoveryCpf"} as const;
const signupProgress={signupCpf:1,signupEmail:2,signupCode:3,signupDetails:4} as const;
const copy:Record<Screen,{title:string;detail?:string;submit?:string}>={
 login:{title:"Entre na sua conta",submit:"Entrar no LABGAME"},
 signupCpf:{title:"Informe seu CPF",detail:"O CPF identifica sua conta no LABGAME.",submit:"Continuar"},
 signupEmail:{title:"Informe seu e-mail",detail:"Você vai usar esse e-mail para confirmar seu cadastro.",submit:"Enviar código"},
 signupCode:{title:"Confira seu e-mail",submit:"Confirmar e-mail"},
 signupDetails:{title:"Complete seu cadastro",detail:"Informe seu nome, celular e uma senha.",submit:"Criar minha conta"},
 cpfExists:{title:"Este CPF já tem cadastro no LABGAME"},
 recoveryCpf:{title:"Recuperar senha",detail:"Informe seu CPF para receber um código no e-mail vinculado à conta.",submit:"Enviar código"},
 recoveryCode:{title:"Confira seu e-mail",submit:"Validar código"},
 emailHint:{title:"Esqueci meu e-mail",detail:"Informe seu CPF e o celular cadastrado na sua conta.",submit:"Ver dica do e-mail"},
 emailHintResult:{title:"Seu e-mail cadastrado"},
};

export function AccountAccess({initialMode="login",adminLogin=false,destination,themeControl,onBack}:Props){
 const [screen,setScreen]=useState<Screen>(initialScreens[adminLogin&&initialMode==="signup"?"login":initialMode]);
 const [identifier,setIdentifier]=useState("");
 const [cpf,setCpf]=useState("");
 const [phone,setPhone]=useState("");
 const [name,setName]=useState("");
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [showPassword,setShowPassword]=useState(false);
 const [maskedEmail,setMaskedEmail]=useState("");
 const [challenge,setChallenge]=useState("");
 const [registrationToken,setRegistrationToken]=useState("");
 const [otp,setOtp]=useState("");
 const [deadline,setDeadline]=useState(0);
 const [secondsLeft,setSecondsLeft]=useState(0);
 const [codeInvalidated,setCodeInvalidated]=useState(false);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const prefix=useId();
 const heading=useRef<HTMLHeadingElement>(null);
 const moved=useRef(false);
 const codeScreen=screen==="signupCode"||screen==="recoveryCode";
 const expired=codeScreen&&secondsLeft===0;
 const signupStep=signupProgress[screen as keyof typeof signupProgress];
 const recovery=screen==="recoveryCpf"||screen==="recoveryCode";
 const details=screen==="signupDetails";
 const cpfField=screen==="signupCpf"||screen==="recoveryCpf"||screen==="emailHint";
 const resultScreen=screen==="cpfExists"||screen==="emailHintResult";

 useEffect(()=>{
  if(moved.current)heading.current?.focus();
 },[screen]);
 useEffect(()=>{
  if(!deadline)return;
  const update=()=>setSecondsLeft(Math.max(0,Math.ceil((deadline-Date.now())/1000)));
  update();
  const ticker=window.setInterval(update,250);
  return()=>window.clearInterval(ticker);
 },[deadline]);

 function clearCode(){
  setChallenge("");setOtp("");setDeadline(0);setSecondsLeft(0);setCodeInvalidated(false);
 }
 function show(next:Screen){
  moved.current=true;
  setError("");
  setScreen(next);
 }
 function open(next:"login"|"signupCpf"|"recoveryCpf"|"emailHint"){
  const loginCpf=screen==="login"?parseLoginIdentifier(identifier):null;
  if(next==="login"&&validCpf(cpf))setIdentifier(formatCpf(cpf));
  if(next==="signupCpf"||next==="recoveryCpf"||next==="emailHint"){
   if(screen==="login")setCpf(loginCpf?.kind==="cpf"?formatCpf(loginCpf.value):"");
   if(next==="signupCpf")setEmail("");
  }
  setPassword("");setShowPassword(false);setPhone("");setName("");
  setMaskedEmail("");setRegistrationToken("");clearCode();
  show(next);
 }
 function back(){
  if(screen==="login"){onBack?.();return}
  if(screen==="signupEmail"){show("signupCpf");return}
  if(screen==="signupCode"||details){
   clearCode();setRegistrationToken("");setPassword("");setShowPassword(false);
   show("signupEmail");return;
  }
  if(screen==="recoveryCode"){clearCode();show("recoveryCpf");return}
  if(screen==="emailHintResult"){setMaskedEmail("");show("emailHint");return}
  open("login");
 }
 async function run(action:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setError("");
  try{await action()}
  catch(e){
   if(e instanceof CpfAccessError){
    if(e.reason==="existing_cpf"){clearCode();show("cpfExists");return}
    if(e.reason==="existing_email"&&screen==="signupCode"){clearCode();show("signupEmail")}
    if(e.reason==="expired"||e.reason==="exhausted"||e.reason==="recovery_failed"){
     setDeadline(0);setSecondsLeft(0);setCodeInvalidated(e.reason!=="expired");
     if(e.reason==="expired")return;
    }
   }
   setError(authErrorMessage(e));
  }finally{setBusy(false)}
 }
 function startCode(id:string,requestedAt:number,next:"signupCode"|"recoveryCode"){
  setChallenge(id);setOtp("");setCodeInvalidated(false);
  setDeadline(requestedAt+EMAIL_CODE_TTL_MS);
  setSecondsLeft(Math.max(0,Math.ceil((requestedAt+EMAIL_CODE_TTL_MS-Date.now())/1000)));
  show(next);
 }
 async function emailCode(){
  const requestedAt=Date.now();
  if(recovery){
   const result=await requestCpfRecovery(cpf);
   setMaskedEmail(result.maskedEmail);
   startCode(result.challenge,requestedAt,"recoveryCode");
   return;
  }
  const id=await sendFirstAccessCode(cpf,email);
  const [local,domain]=email.trim().split("@");
  setMaskedEmail(Array.from(local)[0]+"***@"+domain);
  startCode(id,requestedAt,"signupCode");
 }
 function submit(){
  void run(async()=>{
   switch(screen){
    case "login":
     await signInWithIdentifier(identifier,password);
     break;
    case "signupCpf":
     show(await checkFirstAccessCpf(cpf)?"cpfExists":"signupEmail");
     break;
    case "signupEmail":
    case "recoveryCpf":
     await emailCode();
     break;
    case "signupCode":
    case "recoveryCode":
     if(Date.now()>=deadline){
      setSecondsLeft(0);
      throw new CpfAccessError("expired");
     }
     if(!/^\d{8}$/.test(otp))return;
     if(recovery){
      await verifyCpfRecovery(challenge,otp);
      window.location.assign(recoveryAfterOtpPath());
     }else{
      setRegistrationToken(await verifyFirstAccessCode(challenge,otp));
      clearCode();show("signupDetails");
     }
     break;
    case "signupDetails":
     await signUp(email,password,name,"individual",{cpf,phone,registrationToken});
     break;
    case "emailHint":
     setMaskedEmail(await findEmailHint(cpf,phone));show("emailHintResult");
     break;
   }
  });
 }

 const {title,detail,submit:submitText}=copy[screen];
 const Icon=codeScreen||screen==="emailHintResult"?Mail:recovery?KeyRound:UserRound;
 const description=codeScreen
  ?<>Enviamos um código para <strong>{maskedEmail}</strong>. Use em até 60 segundos.</>
  :screen==="emailHintResult"?<strong>{maskedEmail}</strong>
  :screen==="login"?(destination?"Entre para abrir "+destination+".":"Continue sua leitura de onde parou.")
  :detail;

 return <main className="access-page" aria-label="Acesso ao LABGAME">
  <header className="access-top">
   {screen!=="cpfExists"&&(screen!=="login"||onBack)
    ?<button className="access-back" type="button" aria-label="Voltar" disabled={busy} onClick={back}><ArrowLeft size={23}/></button>
    :<span className="access-brand-icon"><Flame size={22} aria-hidden="true"/></span>}
   <span className="access-wordmark">LAB<span>GAME</span></span>
   {themeControl}
  </header>
  {signupStep&&<div className="access-step">
   <span>Etapa {signupStep} de 4</span>
   <div className="access-progress" aria-hidden="true">
    {[1,2,3,4].map(step=><span key={step} className={step<=signupStep?"is-complete":""}/>)}
   </div>
  </div>}
  <section className="access-content" aria-labelledby={prefix+"title"}>
   <div className="access-heading">
    {screen!=="login"&&<span className="access-icon" aria-hidden="true"><Icon size={28}/></span>}
    <h1 id={prefix+"title"} ref={heading} tabIndex={-1}>{adminLogin&&screen==="login"?"Acesso administrativo":title}</h1>
    {description&&<p>{description}</p>}
   </div>
   {resultScreen?<div className="access-actions access-result-actions">
    <button type="button" className="access-primary" onClick={()=>open("login")}>Entrar<ArrowRight size={20} aria-hidden="true"/></button>
    <button type="button" className="access-text" onClick={()=>open("recoveryCpf")}>Recuperar senha</button>
   </div>:<form className="access-form access-account-form" onSubmit={event=>{event.preventDefault();submit()}}>
    <div className="access-fields">
     {cpfField&&<div className="access-field">
      <label htmlFor={prefix+"cpf"}>CPF</label>
      <input id={prefix+"cpf"} name="cpf" inputMode="numeric" enterKeyHint="next" autoComplete="off"
       value={cpf} onChange={event=>setCpf(formatCpf(event.target.value))} required placeholder="000.000.000-00"/>
     </div>}
     {screen==="signupEmail"&&<div className="access-field">
      <label htmlFor={prefix+"email"}>E-mail</label>
      <input id={prefix+"email"} name="email" type="email" autoComplete="email" autoCapitalize="none"
       spellCheck={false} value={email} onChange={event=>setEmail(event.target.value)} required placeholder="voce@exemplo.com"/>
     </div>}
     {details&&<div className="access-field">
      <label htmlFor={prefix+"name"}>Nome</label>
      <input id={prefix+"name"} name="name" autoComplete="name" value={name}
       onChange={event=>setName(event.target.value)} minLength={2} maxLength={60} required placeholder="Seu nome"/>
     </div>}
     {(details||screen==="emailHint")&&<div className="access-field">
      <label htmlFor={prefix+"phone"}>Celular com DDD</label>
      <input id={prefix+"phone"} name="tel" type="tel" autoComplete="tel" value={phone}
       onChange={event=>setPhone(event.target.value)} maxLength={25} required placeholder="(44) 90000-0000"/>
     </div>}
     {screen==="login"&&<div className="access-field">
      <label htmlFor={prefix+"identifier"}>CPF ou e-mail</label>
      <input id={prefix+"identifier"} name="username" autoComplete="username" autoCapitalize="none"
       spellCheck={false} value={identifier} onChange={event=>setIdentifier(event.target.value)}
       required maxLength={254} placeholder="Informe seu CPF ou e-mail"/>
     </div>}
     {(screen==="login"||details)&&<div className="access-field">
      <label htmlFor={prefix+"password"}>Senha</label>
      <div className="access-password">
       <input id={prefix+"password"} name="password" type={showPassword?"text":"password"} value={password}
        onChange={event=>setPassword(event.target.value)} enterKeyHint="go"
        autoComplete={details?"new-password":"current-password"} minLength={details?8:undefined}
        required aria-describedby={details?prefix+"password-hint":undefined} placeholder="Sua senha"/>
       <button type="button" aria-label={showPassword?"Ocultar senha":"Mostrar senha"} onClick={()=>setShowPassword(value=>!value)}>
        {showPassword?<EyeOff size={20}/>:<Eye size={20}/>}
       </button>
      </div>
      {details&&<small id={prefix+"password-hint"}>Use ao menos 8 caracteres, com letras e números.</small>}
     </div>}
     {codeScreen&&<>
      <div className="access-field">
       <label htmlFor={prefix+"otp"}>Código do e-mail</label>
       <input id={prefix+"otp"} name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}"
        value={otp} onChange={event=>setOtp(event.target.value.replace(/\D/g,"").slice(0,8))}
        required disabled={expired} placeholder="Cole ou digite o código"/>
      </div>
      {!expired?<small>O código expira em {secondsLeft}s.</small>:!codeInvalidated&&
       <p className="access-feedback" role="status">Código expirado. Solicite um novo.</p>}
      <button type="button" className="access-text access-recover" disabled={busy||!expired} onClick={()=>void run(emailCode)}>Solicitar novo código</button>
     </>}
    </div>
    {!supabase&&<p className="access-feedback is-error" role="alert">A conexão de contas está indisponível. Tente mais tarde.</p>}
    {error&&<p className="access-feedback is-error" role="alert">{error}</p>}
    <div className="access-actions">
     <button type="submit" className="access-primary" disabled={busy||!supabase||codeScreen&&(expired||otp.length!==8)}>
      {busy?"Aguarde…":submitText}<ArrowRight size={20} aria-hidden="true"/>
     </button>
     {screen==="login"?<div className="access-login-options">
      <button type="button" className="access-text" disabled={busy} onClick={()=>open("recoveryCpf")}>Esqueci minha senha</button>
      <button type="button" className="access-text" disabled={busy} onClick={()=>open("emailHint")}>Esqueci meu e-mail</button>
     </div>:<button type="button" className="access-text" disabled={busy} onClick={()=>open("login")}>Já tenho conta. Entrar</button>}
    </div>
   </form>}
   {recovery&&<LostEmailRequest initialCpf={cpf}/>}
   {screen==="signupCpf"&&<p className="access-text">Antes de enviar seu CPF, confira o <a href="/privacidade" target="_blank" rel="noreferrer">aviso de privacidade</a>.</p>}
   {screen==="login"&&<>
    {!adminLogin&&<div className="access-first-visit">
     <button type="button" className="access-secondary" disabled={busy} onClick={()=>open("signupCpf")}>Primeiro acesso</button>
    </div>}
    <a className="access-text" href="/leitura">Leitura bíblica</a>
   </>}
   <nav className="access-public-links" aria-label="Informações do LABGAME"><a href="/instalar">Instalar</a><a href="/privacidade">Privacidade</a><a href="/creditos">Créditos</a></nav>
  </section>
 </main>;
}
