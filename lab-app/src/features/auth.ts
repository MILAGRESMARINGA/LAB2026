import {supabase} from "../lib/supabase";
import {brazilianContactPhone,validCpf} from "../domain/brazilian-access";
import {confirmationRedirectUrl,recoveryRedirectUrl} from "../lib/auth-urls";
export type RegistrationResult={emailConfirmationRequired:boolean};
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
type RegistrationContact={cpf:string;phone:string};
type CpfRequest={action:"prepare_registration";cpf:string;phone:string;email:string}|
 {action:"login";cpf:string;password:string}|{action:"status"}|{action:"link";cpf:string};
type CpfResult={signupToken?:string;accessToken?:string;refreshToken?:string;linked?:boolean};
const cpfUnavailable="A conexão para acesso com CPF está indisponível. Tente novamente.";
const cpfCredentialsError="CPF ou senha incorretos. Confira seus dados ou entre com e-mail.";
async function cpfRequest(body:CpfRequest):Promise<CpfResult>{
 if(!supabase)throw Error(cpfUnavailable);
 const {data,error}=await supabase.functions.invoke<CpfResult>("labgame-cpf-access",{body});
 if(error){
  // Translate only server status codes. Upstream errors can include account details.
  const status=(error.context as Response|undefined)?.status;
  if(status===429)throw Error("Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.");
  if(body.action==="login"&&status===401)throw Error(cpfCredentialsError);
  if(body.action==="prepare_registration"&&status===409)throw Error("Não foi possível iniciar este cadastro. Se você já tem conta, entre com seu CPF ou e-mail, ou recupere a senha.");
  if(body.action==="link"&&status===409)throw Error("Não foi possível vincular esse CPF à sua conta.");
  if((body.action==="status"||body.action==="link")&&status===401)throw Error("Entre novamente para vincular seu CPF.");
  throw Error(cpfUnavailable);
 }
 if(!data||typeof data!=="object")throw Error(cpfUnavailable);
 return data;
}
export async function signInWithCpf(cpf:string,password:string){
 if(!supabase)throw Error(cpfUnavailable);
 if(!validCpf(cpf)||!password)throw Error("Informe um CPF válido e sua senha.");
 const {accessToken,refreshToken}=await cpfRequest({action:"login",cpf:cpf.replace(/\D/g,""),password});
 if(!accessToken||!refreshToken)throw Error(cpfUnavailable);
 const {data,error}=await supabase.auth.setSession({access_token:accessToken,refresh_token:refreshToken});
 if(error||!data.session)throw Error(cpfUnavailable);
}
export async function getCpfLinked():Promise<boolean>{
 const {linked}=await cpfRequest({action:"status"});
 if(typeof linked!=="boolean")throw Error(cpfUnavailable);
 return linked;
}
export async function linkCpf(cpf:string):Promise<void>{
 if(!validCpf(cpf))throw Error("Informe um CPF válido.");
 const {linked}=await cpfRequest({action:"link",cpf:cpf.replace(/\D/g,"")});
 if(linked!==true)throw Error(cpfUnavailable);
}

export async function signUp(email:string,password:string,displayName:string,mode:RegistrationMode,contact:RegistrationContact):Promise<RegistrationResult>{
 if(!supabase)throw Error("Supabase não configurado");
 const clean=displayName.trim();
 if(clean.length<2||clean.length>60)throw Error("Informe um nome com 2 a 60 caracteres.");
 const validated=validateRegistration(clean,email,password);
 if(validated)throw Error(validated);
 const phone=brazilianContactPhone(contact.phone);
 if(!validCpf(contact.cpf))throw Error("Informe um CPF válido.");
 if(!phone)throw Error("Informe um telefone brasileiro com DDD.");
 const {signupToken}=await cpfRequest({action:"prepare_registration",cpf:contact.cpf.replace(/\D/g,""),phone,email:normalizedEmail(email)});
 if(!signupToken)throw Error(cpfUnavailable);
 const {data,error}=await supabase.auth.signUp({
  email:normalizedEmail(email),
  password,
  options:{
   emailRedirectTo:confirmationRedirectUrl(),
   data:{display_name:clean,preferred_mode:mode,lab_cpf_signup_token:signupToken}
  }
 });
 if(error){
  if(/database error saving new user/i.test(error.message))
   throw Error("Não foi possível concluir este cadastro. Se você já tem conta, entre ou recupere a senha.");
  throw error;
 }
 if(!data.user)throw Error("O cadastro não foi concluído. Tente novamente.");
 return {emailConfirmationRequired:!data.session};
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
