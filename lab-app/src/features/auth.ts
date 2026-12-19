import {supabase} from "../lib/supabase";
import {brazilianContactPhone,parseLoginIdentifier,validCpf} from "../domain/brazilian-access";
import {confirmationRedirectUrl,recoveryRedirectUrl} from "../lib/auth-urls";
export type RegistrationMode="individual"|"grupo";
const normalizedEmail=(value:string)=>value.trim().toLowerCase();
const validEmail=(value:string)=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
export function validateRegistration(name:string,email:string,password:string,confirmation=password):string|null{
 const clean=name.trim();
 if(clean.length<2||clean.length>60)return "Informe seu nome com 2 a 60 caracteres.";
 if(!validEmail(normalizedEmail(email)))return "Informe um e-mail válido.";
 if(password.length<8)return "A senha precisa ter pelo menos 8 caracteres.";
 if(!/[A-Za-zÀ-ÿ]/.test(password)||!/[0-9]/.test(password))return "Use pelo menos uma letra e um número na senha.";
 if(password!==confirmation)return "A confirmação da senha não corresponde.";
 return null;
}
export function authErrorMessage(error:unknown):string{
 const raw=error instanceof Error?error.message:String(error);
 if(/Invalid login credentials/i.test(raw))return "E-mail ou senha incorretos. Confira seus dados ou recupere sua senha.";
 if(/Email not confirmed/i.test(raw))return "Confirme seu e-mail antes de entrar. Verifique também a pasta de spam.";
 if(/token.*expired|expired.*token|otp_expired|otp.*expired/i.test(raw))return "Código ou link inválido, expirado ou já utilizado. Confira o último e-mail ou solicite outro.";
 if(/token.*invalid|invalid.*token|invalid.*otp|otp.*invalid|token.*not.found/i.test(raw))return "Código inválido ou já utilizado. Solicite outro e-mail, se necessário.";
 if(/already registered|already exists/i.test(raw))return "Não foi possível concluir a solicitação. Se este e-mail já estiver cadastrado, entre ou recupere a senha.";
 if(/rate limit|too many requests|over_email_send_rate_limit|Aguarde alguns minutos/i.test(raw))return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
 if(/signup.*disabled|signups not allowed/i.test(raw))return "O cadastro está desabilitado nas configurações de autenticação do LABGAME.";
 if(/network|fetch|failed to fetch/i.test(raw))return "Não foi possível conectar ao servidor. Confira sua internet e tente novamente.";
 return raw||"Não foi possível autenticar. Tente novamente.";
}
export async function signIn(email:string,password:string){
 if(!supabase)throw Error("Supabase não configurado");
 if(!validEmail(normalizedEmail(email))||!password)throw Error("Informe seu e-mail e sua senha.");
 const {data,error}=await supabase.auth.signInWithPassword({email:normalizedEmail(email),password});
 if(error)throw error;
 if(!data.session)throw Error("Não foi possível iniciar uma sessão. Tente novamente.");
}
type RegistrationContact={cpf:string;phone:string;registrationToken:string};
type CpfRequest={action:"check_cpf"|"start_recovery";cpf:string}|
 {action:"start_contact";cpf:string;email:string}|
 {action:"verify_contact"|"verify_recovery";challenge:string;code:string}|
 {action:"finish_registration";registrationToken:string;cpf:string;phone:string;email:string;password:string;name:string;mode:RegistrationMode}|
 {action:"login";identifier:string;password:string}|{action:"link"|"email_hint";cpf:string;phone:string};
type CpfResult={accessToken?:string;refreshToken?:string;linked?:boolean;exists?:boolean;challenge?:string;
 maskedEmail?:string;outcome?:string;registrationToken?:string;created?:boolean};
const cpfUnavailable="Não foi possível conectar ao serviço de acesso. Tente novamente.";
const cpfCredentialsError="CPF, e-mail ou senha incorretos. Confira seus dados ou recupere sua senha.";
const accessMessages={
 existing_cpf:"Este CPF já tem cadastro no LABGAME",
 existing_email:"Este e-mail já está em uso. Informe outro e-mail ou entre na sua conta.",
 expired:"Código expirado ou já utilizado. Solicite outro código.",
 exhausted:"Código invalidado após três tentativas erradas. Solicite outro.",
 recovery_failed:"Não foi possível iniciar a redefinição. Solicite um novo código.",
} as const;
type AccessReason=keyof typeof accessMessages;
export class CpfAccessError extends Error{
 constructor(public readonly reason:AccessReason){super(accessMessages[reason])}
}
async function cpfRequest(body:CpfRequest):Promise<CpfResult>{
 if(!supabase)throw Error(cpfUnavailable);
 const {data,error}=await supabase.functions.invoke<CpfResult>("labgame-cpf-access",{body});
 if(error){
  // Translate only server status codes. Upstream errors can include account details.
  const status=(error.context as Response|undefined)?.status;
  if(status===429)throw Error("Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.");
  if(body.action==="login"&&status===401)throw Error(cpfCredentialsError);
  if(status===400||status===409||status===503){
   const response=error.context instanceof Response?error.context:null;
   const payload=await response?.clone().json().catch(()=>null) as {reason?:unknown}|null|undefined;
   const reason=payload?.reason;
   if(typeof reason==="string"&&Object.prototype.hasOwnProperty.call(accessMessages,reason))throw new CpfAccessError(reason as AccessReason);
  }
  if((body.action==="verify_contact"||body.action==="verify_recovery")&&status===400)
   throw Error("Código inválido. Confira o último e-mail e tente de novo.");
  if(body.action==="start_recovery"&&status===404)
   throw Error("Não foi possível localizar um e-mail confirmado para esse CPF.");
  if(body.action==="email_hint"&&status===404)
   throw Error("O CPF e o celular informados não correspondem a uma conta.");
  if(body.action==="finish_registration"&&status===409)throw Error("Não foi possível concluir o cadastro. Confira os dados ou use Entrar e Recuperar senha.");
  if(body.action==="link"&&status===409)throw Error("Não foi possível vincular este CPF e telefone à sua conta. Confira os dados informados.");
  if(body.action==="link"&&status===401)throw Error("Entre novamente para vincular seu CPF.");
  throw Error(cpfUnavailable);
 }
 if(!data||typeof data!=="object")throw Error(cpfUnavailable);
 return data;
}
async function saveAccessSession({accessToken,refreshToken}:CpfResult){
 if(!supabase||!accessToken||!refreshToken)throw Error(cpfUnavailable);
 const {data,error}=await supabase.auth.setSession({access_token:accessToken,refresh_token:refreshToken});
 if(error||!data.session)throw Error(cpfUnavailable);
}
export async function signInWithIdentifier(value:string,password:string){
 const identifier=parseLoginIdentifier(value);
 if(!identifier||identifier.kind==="phone"||!password)throw Error("Informe seu CPF ou e-mail e sua senha.");
 await saveAccessSession(await cpfRequest({action:"login",identifier:identifier.value,password}));
}
export async function getCpfLinked():Promise<boolean>{
 if(!supabase)throw Error(cpfUnavailable);
 const {data,error}=await supabase.rpc("lab_access_is_linked");
 if(error||typeof data!=="boolean")throw Error(cpfUnavailable);
 return data;
}
export async function linkCpf(cpf:string,contactPhone:string):Promise<void>{
 if(!validCpf(cpf))throw Error("Informe um CPF válido.");
 const phone=brazilianContactPhone(contactPhone);
 if(!phone)throw Error("Informe um telefone brasileiro com DDD.");
 const {linked}=await cpfRequest({action:"link",cpf:cpf.replace(/\D/g,""),phone});
 if(linked!==true)throw Error(cpfUnavailable);
}

export async function sendFirstAccessCode(cpf:string,email:string):Promise<string>{
 const address=normalizedEmail(email);
 if(!validCpf(cpf))throw Error("Informe um CPF válido.");
 if(!validEmail(address))throw Error("Informe um e-mail válido.");
 const {challenge}=await cpfRequest({action:"start_contact",cpf:cpf.replace(/\D/g,""),email:address});
 if(typeof challenge!=="string")throw Error(cpfUnavailable);
 return challenge;
}

function cpfDigits(cpf:string){
 if(!validCpf(cpf))throw Error("Informe um CPF válido.");
 return cpf.replace(/\D/g,"");
}

export async function checkFirstAccessCpf(cpf:string):Promise<boolean>{
 const {exists}=await cpfRequest({action:"check_cpf",cpf:cpfDigits(cpf)});
 if(typeof exists!=="boolean")throw Error(cpfUnavailable);
 return exists;
}

export async function verifyFirstAccessCode(challenge:string,code:string):Promise<string>{
 const {outcome,registrationToken}=await cpfRequest({action:"verify_contact",challenge,code});
 if(outcome==="registration"&&typeof registrationToken==="string")return registrationToken;
 throw Error(cpfUnavailable);
}

export async function requestCpfRecovery(cpf:string){
 const {challenge,maskedEmail}=await cpfRequest({action:"start_recovery",cpf:cpfDigits(cpf)});
 if(typeof challenge!=="string"||typeof maskedEmail!=="string"||!maskedEmail)throw Error(cpfUnavailable);
 return {challenge,maskedEmail};
}

export async function verifyCpfRecovery(challenge:string,code:string){
 await saveAccessSession(await cpfRequest({action:"verify_recovery",challenge,code}));
}

export async function findEmailHint(cpf:string,contactPhone:string){
 const digits=cpfDigits(cpf);
 const phone=brazilianContactPhone(contactPhone);
 if(!phone)throw Error("Informe o celular cadastrado com DDD.");
 const {maskedEmail}=await cpfRequest({action:"email_hint",cpf:digits,phone});
 if(typeof maskedEmail!=="string"||!maskedEmail)throw Error(cpfUnavailable);
 return maskedEmail;
}

export async function signUp(email:string,password:string,displayName:string,mode:RegistrationMode,contact:RegistrationContact):Promise<void>{
 const validated=validateRegistration(displayName,email,password);
 if(validated)throw Error(validated);
 const phone=brazilianContactPhone(contact.phone);
 if(!validCpf(contact.cpf))throw Error("Informe um CPF válido.");
 if(!phone)throw Error("Informe um telefone brasileiro com DDD.");
 const {created}=await cpfRequest({
  action:"finish_registration",cpf:contact.cpf.replace(/\D/g,""),phone,email:normalizedEmail(email),
  name:displayName.trim(),password,mode,registrationToken:contact.registrationToken,
 });
 if(created!==true)throw Error(cpfUnavailable);
 try{await signInWithIdentifier(email,password)}catch{
  throw Error("Conta criada. Use Entrar com seu e-mail e a senha que você acabou de criar.");
 }
}
export async function resendSignUpConfirmation(email:string):Promise<void>{
 if(!supabase)throw Error("Supabase não configurado");
 const normalized=normalizedEmail(email);
 if(!validEmail(normalized))throw Error("Informe um e-mail válido.");
 const {error}=await supabase.auth.resend({type:"signup",email:normalized,options:{emailRedirectTo:confirmationRedirectUrl()}});
 if(error)throw error;
}
export async function signOut(){
 if(!supabase)throw Error("Supabase não configurado");
 // End only this browser/device session. A global revoke can fail on unstable networks
 // and should not be needed to switch accounts on the same device.
 const {error}=await supabase.auth.signOut({scope:"local"});
 if(error)throw error;
}
export async function requestPasswordReset(email:string):Promise<void>{
 if(!supabase)throw Error("Supabase não configurado");
 const normalized=normalizedEmail(email);
 if(!validEmail(normalized))throw Error("Informe um endereço de e-mail válido");
 const {error}=await supabase.auth.resetPasswordForEmail(normalized,{redirectTo:recoveryRedirectUrl()});
 if(error)throw error;
}
export async function updateAccountPassword(password:string):Promise<void>{
 if(!supabase)throw Error("Supabase não configurado");
 if(password.length<8)throw Error("A nova senha deve ter pelo menos 8 caracteres");
 const {error}=await supabase.auth.updateUser({password});
 if(error)throw error;
}

/** Manual OTP fallback for email links opened in another browser or PWA context. */
export const EMAIL_CODE_TTL_MS=60_000;
export const validEmailCode=(value:string)=>/^\d{6,10}$/.test(value);
export async function verifyEmailCode(email:string,code:string,type:"email"|"recovery"){
 if(!supabase)throw Error("Supabase não configurado");
 const clean=normalizedEmail(email);
 const token=code.replace(/\s|-/g,"");
 if(!validEmail(clean))throw Error("Informe um e-mail válido.");
 if(!validEmailCode(token))throw Error("Informe o código completo de 6 a 10 dígitos recebido por e-mail.");
 const {data,error}=await supabase.auth.verifyOtp({email:clean,token,type});
 if(error)throw error;
 if(!data.session)throw Error("O código não criou uma sessão válida. Solicite um novo e-mail.");
}
