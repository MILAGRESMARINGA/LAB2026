import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Eye,EyeOff,Flame,KeyRound,Mail,UserRound} from "lucide-react";
import {
 authErrorMessage,EMAIL_CODE_TTL_MS,requestPasswordReset,resendSignUpConfirmation,sendFirstAccessCode,
 signInWithIdentifier,signUp,validEmailCode,verifyEmailCode,verifyFirstAccessCode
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
 {title:"Informe seu CPF",description:"Se você já tem conta, escolha Entrar com meu CPF. Para começar um cadastro, escolha Continuar cadastro."},
 {title:"Confirme seu e-mail",description:"Use o e-mail da sua conta se você já usa o LABGAME."},
 {title:"Complete seu cadastro",description:"Agora informe seu nome, celular e uma senha para entrar."},
] as const;
const totalRegistrationSteps=registrationSteps.length+1;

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
 const [contactChallenge,setContactChallenge]=useState("");
 const [registrationToken,setRegistrationToken]=useState("");
 const [existingContact,setExistingContact]=useState(false);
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
 const showLoginForm=login&&!waitingEmail;
 const registrationDetails=signup&&signupStep===2;
 const enteringEmail=signup&&signupStep===1;
 const choosingAccess=signup&&!waitingEmail&&!existingContact&&!registrationDetails;
 const currentRegistrationStep=registrationDetails?totalRegistrationSteps:waitingEmail?3:signupStep+1;

 useEffect(()=>{
  if(moved.current)heading.current?.focus();
 },[mode,waitingEmail,signupStep,existingContact]);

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
  if(next==="login"&&signup){
   if(validCpf(cpf))setIdentifier(formatCpf(cpf));
   else if(existingContact)setIdentifier(email.trim());
  }
  const loginIdentifier=parseLoginIdentifier(identifier);
  moved.current=true;
  setMode(next);
  setSignupStep(0);
  setCpf(next==="signup"&&loginIdentifier?.kind==="cpf"?formatCpf(loginIdentifier.value):"");
  setPhone("");
  if(next==="signup")setEmail(loginIdentifier?.kind==="email"?loginIdentifier.value:"");
  if(next==="reset")setEmail(signup&&email.trim()?email.trim():loginIdentifier?.kind==="email"?loginIdentifier.value:"");
  setPassword("");setShowPassword(false);setCodeDeadline(0);setSecondsLeft(0);
  setError("");setMessage("");setWaitingEmail(false);setNeedsConfirmation(false);setOtpCode("");
  setContactChallenge("");setRegistrationToken("");setExistingContact(false);
 }

 function backToEmail(){
  moved.current=true;
  setSignupStep(1);setWaitingEmail(false);setExistingContact(false);
  setContactChallenge("");setRegistrationToken("");setCodeDeadline(0);setSecondsLeft(0);
  setOtpCode("");setPassword("");setShowPassword(false);setError("");setMessage("");
 }

 async function sendContactConfirmation(){
  const requestedAt=Date.now();
  setContactChallenge(await sendFirstAccessCode(cpf,email));
  startCodeWindow(requestedAt);
  moved.current=true;
  setWaitingEmail(true);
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
  if(signup&&signupStep===0){
   if(!validCpf(cpf)){setError("Informe um CPF válido.");return}
   setError("");moved.current=true;setSignupStep(1);
   return;
  }
  void run(async()=>{
   setNeedsConfirmation(false);
   const requestedAt=Date.now();
   if(enteringEmail){
    await sendContactConfirmation();
   }else if(registrationDetails){
    await signUp(email,password,name,"individual",{cpf,phone,registrationToken});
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
  if(!validEmailCode(otpCode)||signup&&otpCode.length!==8)return;
  void run(async()=>{
   if(Date.now()>=codeDeadline){
    setSecondsLeft(0);
    throw Error("O código expirou. Solicite um novo código.");
   }
   if(signup){
    const proof=await verifyFirstAccessCode(contactChallenge,otpCode);
    moved.current=true;
    setWaitingEmail(false);setCodeDeadline(0);setSecondsLeft(0);setOtpCode("");setContactChallenge("");
    if(proof.outcome==="existing")setExistingContact(true);
    else{
     setRegistrationToken(proof.registrationToken);
     setSignupStep(2);
    }
    return;
   }
   await verifyEmailCode(email,otpCode,reset?"recovery":"email");
   if(reset)window.location.assign(recoveryAfterOtpPath());
  });
 }

 function resend(){
  void run(async()=>{
   if(signup){await sendContactConfirmation();return}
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

 const title=existingContact?"Sua conta está pronta para entrar":waitingEmail?"Confira seu e-mail":signup?registrationSteps[signupStep].title:reset?"Recuperar senha":"Entre na sua conta";
 const maskedEmail=email.trim().replace(/^([^@])[^@]*(@.+)$/,"$1•••$2");
 const description=waitingEmail
  ?<>{reset?"Se este e-mail estiver cadastrado, você receberá o código em":"Confira o código de confirmação enviado a"} <strong>{maskedEmail}</strong>. Use o código em até 60 segundos.</>
  :existingContact?"Seu e-mail foi confirmado. Entre com sua senha ou solicite uma recuperação."
  :signup?registrationSteps[signupStep].description
  :reset?"Informe o e-mail que você usa no LABGAME."
  :destination?`Entre para abrir ${destination}.`:"Continue sua leitura de onde parou.";
 const cta=waitingEmail?(reset?"Validar código":"Confirmar e-mail"):registrationDetails?"Criar minha conta":enteringEmail||reset?"Enviar código":signup?"Continuar cadastro":"Entrar no LABGAME";
 const Icon=waitingEmail?Mail:reset?KeyRound:UserRound;

 return <main className="access-page" aria-label="Acesso ao LABGAME">
  <header className="access-top">
   {!login||waitingEmail||onBack
    ?<button className="access-back" type="button" aria-label={signup&&signupStep>0?"Voltar uma etapa":"Voltar ao acesso"} disabled={busy} onClick={()=>{
     if(signup&&(waitingEmail||registrationDetails||existingContact))backToEmail();
     else if(enteringEmail){
      moved.current=true;setError("");setSignupStep(0);
     }else if(login&&!waitingEmail)onBack?.();else changeMode("login");
    }}><ArrowLeft size={23}/></button>
    :<span className="access-brand-icon"><Flame size={22} aria-hidden="true"/></span>}
   <span className="access-wordmark">LAB<span>GAME</span></span>
   {themeControl}
  </header>
  {signup&&!existingContact&&<div className="access-step">
   <span>Etapa {currentRegistrationStep} de {totalRegistrationSteps}</span>
   <div className="access-progress" aria-hidden="true">
    {Array.from({length:totalRegistrationSteps},(_,index)=><span key={index} className={index<currentRegistrationStep?"is-complete":""}/>)}
   </div>
  </div>}
  <section className="access-content" aria-labelledby={prefix+"title"}>
   <div className="access-heading">
    {!showLoginForm&&<span className="access-icon" aria-hidden="true"><Icon size={28}/></span>}
    <h1 id={prefix+"title"} ref={heading} tabIndex={-1}>{title}</h1>
    <p>{description}</p>
   </div>
   {existingContact?<div className="access-actions">
    <button type="button" className="access-primary" onClick={()=>changeMode("login")}>Entrar<ArrowRight size={20} aria-hidden="true"/></button>
    <button type="button" className="access-text" onClick={()=>changeMode("reset")}>Recuperar senha</button>
   </div>:<form className="access-form access-account-form" onSubmit={e=>{e.preventDefault();if(waitingEmail)confirmCode();else submit()}}>
    {!waitingEmail?<div className="access-fields">
     {signup&&signupStep===0&&<div className="access-field">
      <label htmlFor={prefix+"cpf"}>CPF</label>
      <input id={prefix+"cpf"} name="cpf" inputMode="numeric" enterKeyHint="next" autoComplete="off" value={cpf}
       onChange={e=>setCpf(formatCpf(e.target.value))} required placeholder="000.000.000-00"/>
     </div>}
     {registrationDetails&&<div className="access-field">
      <label htmlFor={prefix+"name"}>Nome</label>
      <input id={prefix+"name"} name="name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={60} required placeholder="Seu nome"/>
     </div>}
     {registrationDetails&&<div className="access-field">
      <label htmlFor={prefix+"phone"}>Celular com DDD</label>
      <input id={prefix+"phone"} name="tel" type="tel" autoComplete="tel" value={phone}
       onChange={e=>setPhone(e.target.value)} required maxLength={25} placeholder="(44) 90000-0000"/>
     </div>}
     {login&&<div className="access-field">
      <label htmlFor={prefix+"identifier"}>CPF, celular ou e-mail</label>
      <input id={prefix+"identifier"} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
       value={identifier} onChange={e=>{setIdentifier(e.target.value);setNeedsConfirmation(false)}} required maxLength={254}
       placeholder="Informe um dos três" aria-describedby={prefix+"identifier-hint"}/>
      <small id={prefix+"identifier-hint"}>Para celular, use o DDD entre parênteses ou inclua +55.</small>
     </div>}
     {(reset||enteringEmail)&&<div className="access-field">
      <label htmlFor={prefix+"email"}>E-mail</label>
      <input id={prefix+"email"} name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={e=>setEmail(e.target.value)} required placeholder="voce@exemplo.com"/>
     </div>}
     {(login||registrationDetails)&&<div className="access-field">
      <label htmlFor={prefix+"password"}>Senha</label>
      <div className="access-password">
       <input id={prefix+"password"} name="password" type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} enterKeyHint="go" autoComplete={signup?"new-password":"current-password"} minLength={signup?8:undefined} required aria-describedby={signup?prefix+"password-hint":undefined} placeholder="Sua senha"/>
       <button type="button" aria-label={showPassword?"Ocultar senha":"Mostrar senha"} onClick={()=>setShowPassword(x=>!x)}>{showPassword?<EyeOff size={20}/>:<Eye size={20}/>}</button>
      </div>
      {signup&&<small id={prefix+"password-hint"}>Use ao menos 8 caracteres, com letras e números.</small>}
     </div>}
     {login&&<div className="access-login-options">
      <button type="button" className="access-text access-recover" disabled={busy} onClick={()=>changeMode("reset")}>Esqueci minha senha</button>
     </div>}
    </div>:<div className="access-fields">
     <div className="access-field">
      <label htmlFor={prefix+"otp"}>Código do e-mail</label>
      <input id={prefix+"otp"} name="otp" inputMode="numeric" autoComplete="one-time-code" pattern={signup?"[0-9]{8}":"[0-9]{6,10}"} required disabled={codeExpired} placeholder="Cole ou digite o código" value={otpCode} onChange={e=>setOtpCode(e.target.value.replace(/[\s-]/g,""))}/>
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
     <button type="submit" className="access-primary" disabled={busy||!supabase||(waitingEmail&&(codeExpired||!validEmailCode(otpCode)||signup&&otpCode.length!==8))}>
      {busy?"Aguarde…":cta}<ArrowRight size={20} aria-hidden="true"/>
     </button>
    {choosingAccess&&<>
     <button type="button" className="access-secondary" disabled={busy} onClick={()=>changeMode("login")}>Entrar com meu CPF</button>
     <button type="button" className="access-text" disabled={busy} onClick={()=>changeMode("reset")}>Recuperar senha</button>
    </>}
    {!showLoginForm&&!choosingAccess&&<button type="button" className="access-text" disabled={busy} onClick={()=>changeMode("login")}>Já tenho conta. Entrar</button>}
    </div>
   </form>}
   {showLoginForm&&<>
    <div className="access-first-visit">
     <p>Crie sua conta com CPF.</p>
     <button type="button" className="access-secondary" disabled={busy} onClick={()=>changeMode("signup")}>Primeiro acesso</button>
    </div>
    <a className="access-text" href="/leitura">Leitura bíblica</a>
   </>}
  </section>
 </main>;
}
