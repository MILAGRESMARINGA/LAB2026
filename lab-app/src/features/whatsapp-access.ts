import {createIsolatedAuthClient,supabase} from "../lib/supabase";
import {authErrorMessage,passwordPolicyError} from "./auth";

type Client=NonNullable<typeof supabase>;

export function createWhatsAppAccess(){
 const isolated=createIsolatedAuthClient();
 if(!isolated||!supabase)throw Error("A conexão de contas está indisponível.");
 const primary=supabase;
 // The Supabase Send SMS hook delivers these phone OTPs through Meta Cloud API.
 // Using the native WhatsApp channel selects a built-in Twilio integration instead.
 const authChannel="sms";
 return {
  async register(phone:string,name:string,password:string){
   const displayName=name.trim();
   if(displayName.length<2||displayName.length>60)throw Error("Informe seu nome com 2 a 60 caracteres.");
   const problem=passwordPolicyError(password);
   if(problem)throw Error(problem);
   const {data,error}=await isolated.auth.signUp({phone,password,options:{
    channel:authChannel,data:{display_name:displayName,preferred_mode:"individual"}
   }});
   if(error)throw error;
   if(data.session){
    await isolated.auth.signOut({scope:"local"});
    throw Error("A confirmação do celular está indisponível.");
   }
  },
  async signIn(phone:string,password:string){
   const {data,error}=await primary.auth.signInWithPassword({phone,password});
   if(error)throw error;
   if(!data.session)throw Error("Não foi possível entrar.");
  },
  async requestCode(phone:string){
   const {error}=await isolated.auth.signInWithOtp({
    phone,options:{channel:authChannel,shouldCreateUser:false}
   });
   // Use the same response for unknown and known accounts to avoid account discovery.
   if(error&&!["otp_disabled","user_not_found"].includes(error.code??""))throw error;
  },
  async confirmCode(phone:string,token:string,createAccount:boolean){
   const {data,error}=await isolated.auth.verifyOtp({phone,token,type:"sms"});
   if(error)throw error;
   if(!data.session||!data.user?.phone_confirmed_at)throw Error("Não foi possível confirmar o celular.");
   if(createAccount){
    await transferSession(primary,data.session);
   }
  },
  async resetPassword(password:string){
   const problem=passwordPolicyError(password);
   if(problem)throw Error(problem);
   const {data,error}=await isolated.auth.updateUser({password});
   if(error)throw error;
   if(!data.user?.phone_confirmed_at)throw Error("Não foi possível alterar a senha.");
   await isolated.auth.signOut({scope:"local"});
  }
 };
}

async function transferSession(client:Client,session:{access_token:string;refresh_token:string}){
 const {error}=await client.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
 if(error)throw error;
}

export function whatsAppAccessError(error:unknown){
 const code=typeof error==="object"&&error!==null&&"code" in error?String(error.code):"";
 switch(code){
  case "invalid_credentials":return "Celular ou senha incorretos. Confira seus dados ou recupere a senha.";
  case "phone_not_confirmed":return "Confirme seu celular para entrar. Você pode solicitar outro código.";
  case "user_already_exists":
  case "phone_exists":return "Já existe um cadastro para este celular. Tente entrar ou recuperar a senha.";
  case "over_sms_send_rate_limit":
  case "over_request_rate_limit":return "Aguarde antes de pedir outro código.";
  case "sms_send_failed":
  case "phone_provider_disabled":
  case "hook_timeout":return "O envio pelo WhatsApp está indisponível. Tente novamente mais tarde.";
 }
 return authErrorMessage(error);
}
