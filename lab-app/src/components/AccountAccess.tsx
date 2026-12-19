import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,BookOpen,Eye,EyeOff,Flame,KeyRound,Mail,UserRound} from "lucide-react";
import {
 authErrorMessage,requestPasswordReset,resendSignUpConfirmation,
 signIn,signUp,validEmailCode,verifyEmailCode,validateRegistration
} from "../features/auth";
import {supabase} from "../lib/supabase";
import {recoveryAfterOtpPath} from "../lib/auth-urls";

export type AccessMode="login"|"signup"|"reset";

type Props={
 initialMode?:AccessMode;
 destination?:string;
 themeControl?:ReactNode;
 onTry?:()=>void;
 onBack?:()=>void;
};

export function AccountAccess({initialMode="login",destination,themeControl,onTry,onBack}:Props){
 const [mode,setMode]=useState(initialMode);
 const [name,setName]=useState("");
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [showPassword,setShowPassword]=useState(false);
 const [waitingEmail,setWaitingEmail]=useState(false);
 const [otpCode,setOtpCode]=useState("");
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
 },[mode,waitingEmail]);

 function changeMode(next:AccessMode){
  moved.current=true;
  setMode(next);
  setPassword("");setShowPassword(false);
  setError("");setMessage("");setWaitingEmail(false);setNeedsConfirmation(false);setOtpCode("");
 }

 async function run(action:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setError("");setMessage("");
  try{await action()}
  catch(e){
   setError(authErrorMessage(e));
   if(login&&e instanceof Error&&/Email not confirmed/i.test(e.message))setNeedsConfirmation(true);
  }finally{setBusy(false)}
 }

 function submit(){
  void run(async()=>{
   setNeedsConfirmation(false);
   if(signup){
    const problem=validateRegistration(name,email,password);
    if(problem)throw new Error(problem);
    const result=await signUp(email,password,name);
    if(result.emailConfirmationRequired){
     moved.current=true;
     setPassword("");setShowPassword(false);setWaitingEmail(true);
    }
   }else if(reset){
    await requestPasswordReset(email);
    moved.current=true;
    setWaitingEmail(true);
   }else{
    await signIn(email,password);
   }
  });
 }

 function confirmCode(){
  if(!validEmailCode(otpCode))return;
  void run(async()=>{
   await verifyEmailCode(email,otpCode,reset?"recovery":"email");
   if(reset)window.location.assign(recoveryAfterOtpPath());
  });
 }

 function resend(){
  void run(async()=>{
   if(reset)await requestPasswordReset(email);
   else await resendSignUpConfirmation(email);
   setOtpCode("");
   if(login){
    moved.current=true;
    setPassword("");setShowPassword(false);setWaitingEmail(true);setNeedsConfirmation(false);
   }
   setMessage("Se o envio estiver disponível, confira o e-mail mais recente e a pasta de spam.");
  });
 }

 const title=waitingEmail?"Confira seu e-mail":signup?"Vamos começar":reset?"Recuperar senha":"Entre na sua conta";
 const description=waitingEmail
  ?<>{reset?"Se este e-mail estiver cadastrado, você receberá instruções de recuperação em":"Se este e-mail estiver aguardando confirmação, você receberá instruções em"} <strong>{email.trim()}</strong>. Abra o link recebido ou informe o código abaixo.</>
  :signup?"Crie sua conta para salvar sua leitura. Você pode começar sozinho."
  :reset?"Informe o e-mail que você usa no LABGAME."
  :destination?`Entre para abrir ${destination}.`:"Continue sua leitura de onde parou.";
 const cta=waitingEmail?(reset?"Validar código":"Confirmar e-mail"):signup?"Criar minha conta":reset?"Enviar recuperação":"Entrar no LABGAME";
 const Icon=waitingEmail?Mail:reset?KeyRound:UserRound;

 return <main className="access-page" aria-label="Acesso ao LABGAME">
  <header className="access-top">
   {!login||waitingEmail||onBack
    ?<button className="access-back" type="button" aria-label="Voltar ao acesso" disabled={busy} onClick={()=>{
     if(login&&!waitingEmail)onBack?.();else changeMode("login");
    }}><ArrowLeft size={23}/></button>
    :<span className="access-brand-icon"><Flame size={22} aria-hidden="true"/></span>}
   <span className="access-wordmark">LAB<span>GAME</span></span>
   {themeControl}
  </header>
  {signup&&<div className="access-step">
   <span>Etapa {waitingEmail?2:1} de 2</span>
   <div className="access-progress" aria-hidden="true">
    <span className="is-complete"/><span className={waitingEmail?"is-complete":""}/>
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
     {signup&&<div className="access-field">
      <label htmlFor={prefix+"name"}>Nome</label>
      <input id={prefix+"name"} name="name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={60} required placeholder="Seu nome"/>
     </div>}
     <div className="access-field">
      <label htmlFor={prefix+"email"}>E-mail</label>
      <input id={prefix+"email"} name="email" type="email" autoComplete={login?"username":"email"} autoCapitalize="none" spellCheck={false} value={email} onChange={e=>setEmail(e.target.value)} required placeholder="voce@exemplo.com"/>
     </div>
     {!reset&&<div className="access-field">
      <label htmlFor={prefix+"password"}>Senha</label>
      <div className="access-password">
       <input id={prefix+"password"} name="password" type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={signup?"new-password":"current-password"} minLength={signup?8:undefined} required aria-describedby={signup?prefix+"password-hint":undefined} placeholder="Sua senha"/>
       <button type="button" aria-label={showPassword?"Ocultar senha":"Mostrar senha"} onClick={()=>setShowPassword(x=>!x)}>{showPassword?<EyeOff size={20}/>:<Eye size={20}/>}</button>
      </div>
      {signup&&<small id={prefix+"password-hint"}>Use ao menos 8 caracteres, com letras e números.</small>}
     </div>}
     {login&&<button type="button" className="access-text access-recover" disabled={busy} onClick={()=>changeMode("reset")}>Esqueci minha senha</button>}
    </div>:<div className="access-fields">
     <div className="access-field">
      <label htmlFor={prefix+"otp"}>Código do e-mail</label>
      <input id={prefix+"otp"} name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required placeholder="Cole ou digite o código" value={otpCode} onChange={e=>setOtpCode(e.target.value.replace(/[\s-]/g,""))}/>
     </div>
     <button type="button" className="access-text access-recover" disabled={busy} onClick={resend}>Reenviar e-mail</button>
    </div>}
    {!supabase&&<p className="access-feedback is-error" role="alert">A conexão de contas está indisponível. Tente mais tarde.</p>}
    {error&&<p className="access-feedback is-error" role="alert">{error}</p>}
    {message&&<p className="access-feedback" role="status">{message}</p>}
    {needsConfirmation&&<button type="button" className="access-text" disabled={busy} onClick={resend}>Reenviar confirmação</button>}
    <div className="access-actions">
     <button type="submit" className="access-primary" disabled={busy||!supabase||(waitingEmail&&!validEmailCode(otpCode))}>
      {busy?"Aguarde…":cta}<ArrowRight size={20} aria-hidden="true"/>
     </button>
     <button type="button" className="access-text" disabled={busy} onClick={()=>changeMode(login&&!waitingEmail?"signup":"login")}>{login&&!waitingEmail?"Criar conta":"Já tenho conta. Entrar"}</button>
    </div>
   </form>
   {login&&!waitingEmail&&onTry&&<button type="button" className="access-demo" onClick={onTry}><BookOpen size={17} aria-hidden="true"/> Experimentar a primeira conquista</button>}
   {login&&!waitingEmail&&<a className="access-text" href="/leitura">Leitura bíblica</a>}
  </section>
 </main>;
}
