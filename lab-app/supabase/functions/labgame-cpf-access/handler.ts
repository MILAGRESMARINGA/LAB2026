import {isIP} from "node:net";
import {randomInt} from "node:crypto";
import {brazilianContactPhone,parseLoginIdentifier,validCpf,type LoginIdentifier} from "../_shared/brazilian-access.ts";

const PRODUCTION="https://labgame-biblia.vercel.app";
const MAX_REQUEST_BYTES=4096;
const authFailure="Identificador ou senha incorretos.";
const failure="Serviço de acesso indisponível.";
const invalidCode="Código inválido ou expirado.";
const registrationFailure="Não foi possível concluir o cadastro. Confira seus dados ou volte ao acesso.";
const limited="Muitas tentativas. Aguarde alguns minutos.";
const opaqueId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type AuthUser={id:string;email_confirmed_at?:string};
type Result={accessToken:string;refreshToken:string};
type Purpose="signup"|"recovery";
type AccessScope="cpf_lookup"|"send_code"|"login"|"email_hint";
type SignupConflict="existing_cpf"|"existing_email";
type Started={outcome:"started";challenge:string};
type ContactStart=Started|{outcome:SignupConflict|"limited"|"invalid"};
type RecoveryStart=(Started&{email:string})|{outcome:"missing"|"limited"|"invalid"};
type ContactCheck={outcome:SignupConflict|"expired"|"exhausted"|"invalid"}|
 {outcome:"registration";registrationToken:string}|{outcome:"recovery";email:string;userId:string};
type NewAccount={email:string;password:string;name:string;mode:"individual"|"grupo";claim:string};
export type CpfDependencies={
 consume:(scope:"link",cpf:string,source:string|null)=>Promise<boolean>;
 consumeIp:(scope:AccessScope,source:string|null)=>Promise<boolean>;
 cpfExists:(cpf:string)=>Promise<boolean>;
 startContact:(cpf:string,email:string,code:string,source:string|null)=>Promise<ContactStart>;
 startRecovery:(cpf:string,code:string)=>Promise<RecoveryStart>;
 sendContactCode:((email:string,code:string,purpose:Purpose)=>Promise<void>)|null;
 checkCode:(purpose:Purpose,challenge:string,code:string)=>Promise<ContactCheck>;
 emailHint:(cpf:string,phone:string)=>Promise<string|null>;
 recoverSession:(email:string,userId:string)=>Promise<Result|null>;
 prepareVerified:(registrationToken:string,cpf:string,email:string,phone:string)=>Promise<string|null>;
 createAccount:(account:NewAccount)=>Promise<boolean>;
 consumeLogin:(identifier:LoginIdentifier,source:string|null)=>Promise<boolean>;
 lookup:(identifier:LoginIdentifier)=>Promise<string|null>;
 authenticate:(email:string,password:string)=>Promise<Result|null>;
 getUser:(jwt:string)=>Promise<AuthUser|null>;
 linked:(userId:string)=>Promise<boolean>;
 link:(userId:string,cpf:string,phone:string)=>Promise<boolean>;
};

function allowedOrigin(value:string|null,local:boolean){
 if(value===PRODUCTION||value==="https://labgame-demo.vercel.app")return value;
 if(value&&/^https:\/\/labgame-biblia-[a-z0-9-]+-antonios-projects-0bf892e8\.vercel\.app$/.test(value))return value;
 if(local&&value&&/^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(value))return value;
 return null;
}
function json(status:number,body:unknown,origin:string|null){
 return Response.json(body,{status,headers:{
  "cache-control":"no-store",
  "vary":"Origin",
  ...(origin?{"access-control-allow-origin":origin}:{}),
 }});
}

function sourceAddress(headers:Headers):string|null{
 // Use the hosted gateway's forwarded address only for an unambiguous single hop.
 // Ambiguous chains never select a caller-supplied element and use a shared bucket.
 const forwarded=headers.get("x-forwarded-for")?.trim();
 return forwarded&&isIP(forwarded)?forwarded:null;
}

const rateScopes={
 check_cpf:"cpf_lookup",start_contact:"send_code",start_recovery:"send_code",email_hint:"email_hint",login:"login",
} as const satisfies Record<string,AccessScope>;

function maskedEmail(email:string){
 const split=email.lastIndexOf("@");
 return split>0?Array.from(email.slice(0,split))[0]+"***"+email.slice(split):"";
}

async function readBody(request:Request):Promise<Record<string,unknown>|null>{
 const reader=request.body?.getReader();
 if(!reader)return null;
 let total=0;
 let body="";
 const decoder=new TextDecoder();
 while(true){
  const part=await reader.read();
  if(part.done)break;
  total+=part.value.byteLength;
  if(total>MAX_REQUEST_BYTES){await reader.cancel();return null}
  body+=decoder.decode(part.value,{stream:true});
 }
 const parsed=JSON.parse(body+decoder.decode());
 return typeof parsed==="object"&&parsed!==null&&!Array.isArray(parsed)?parsed:null;
}

export function createCpfAccessHandler(deps:CpfDependencies,local=false){
 return async function access(request:Request):Promise<Response>{
  const origin=allowedOrigin(request.headers.get("origin"),local);
  if(request.headers.has("origin")&&!origin)return json(403,{message:"Origem não autorizada."},null);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{
   "access-control-allow-origin":origin??PRODUCTION,
   "access-control-allow-headers":"authorization,apikey,content-type,x-client-info",
   "access-control-allow-methods":"POST,OPTIONS",
   "vary":"Origin",
  }});
  if(request.method!=="POST")return json(405,{message:"Método não permitido."},origin);
  let body:Record<string,unknown>|null;
  try{body=await readBody(request)}catch{body=null}
  if(!body)return json(400,{message:"Solicitação inválida."},origin);
  const action=body.action;
  if(action==="prepare_registration")return json(409,{message:registrationFailure},origin);
  if(action!=="login"&&action!=="status"&&action!=="link"&&action!=="check_cpf"&&
     action!=="start_contact"&&action!=="verify_contact"&&action!=="finish_registration"&&
     action!=="start_recovery"&&action!=="verify_recovery"&&action!=="email_hint")
   return json(400,{message:"Solicitação inválida."},origin);
  try{
   const source=sourceAddress(request.headers);
   if(action in rateScopes&&!await deps.consumeIp(rateScopes[action as keyof typeof rateScopes],source))
    return json(429,{message:limited},origin);
   function conflict(reason:SignupConflict){
    return json(409,{reason,message:reason==="existing_cpf"?"Este CPF já tem cadastro no LABGAME":"Este e-mail já está em uso."},origin);
   }
   if(action==="verify_contact"||action==="verify_recovery"){
    if(typeof body.challenge!=="string"||!opaqueId.test(body.challenge))
     return json(400,{message:invalidCode},origin);
    const code=typeof body.code==="string"&&/^\d{8}$/.test(body.code)?body.code:"";
    const purpose=action==="verify_contact"?"signup":"recovery";
    const result=await deps.checkCode(purpose,body.challenge,code);
    if(result.outcome==="existing_cpf"||result.outcome==="existing_email")return conflict(result.outcome);
    if(result.outcome==="registration"&&purpose==="signup")return json(200,result,origin);
    if(result.outcome==="recovery"&&purpose==="recovery"){
     const session=await deps.recoverSession(result.email,result.userId);
     return session?json(200,session,origin):json(503,{reason:"recovery_failed",message:failure},origin);
    }
    return json(400,{reason:result.outcome,message:invalidCode},origin);
   }
   let user:AuthUser|null=null;
   if(action==="status"||action==="link"){
    const authorization=request.headers.get("authorization");
    const jwt=authorization?.match(/^Bearer (\S+)$/i)?.[1];
    user=jwt?await deps.getUser(jwt):null;
    if(!user?.email_confirmed_at)return json(401,{message:"Sessão inválida."},origin);
    if(action==="status")return json(200,{linked:await deps.linked(user.id)},origin);
   }
   if(action==="login"){
    // Keep the original CPF request shape valid for installed builds.
    const raw=typeof body.identifier==="string"?body.identifier:
     typeof body.cpf==="string"&&validCpf(body.cpf)?body.cpf:"";
    const identifier=parseLoginIdentifier(raw);
    if(!identifier||identifier.kind==="phone"||typeof body.password!=="string"||!body.password||body.password.length>256)
     return json(401,{message:authFailure},origin);
    if(!await deps.consumeLogin(identifier,source))
     return json(429,{message:limited},origin);
    const email=identifier.kind==="email"?identifier.value:await deps.lookup(identifier);
    const session=await deps.authenticate(email??`${crypto.randomUUID()}@invalid.example`,body.password);
    return email&&session?json(200,session,origin):json(401,{message:authFailure},origin);
   }
   if(typeof body.cpf!=="string"||!validCpf(body.cpf))
    return json(400,{message:"CPF inválido."},origin);
   const cpf=body.cpf.replace(/\D/g,"");
   if(action==="check_cpf")return json(200,{exists:await deps.cpfExists(cpf)},origin);
   if(action==="start_recovery"){
    const code=String(randomInt(100_000_000)).padStart(8,"0");
    const result=await deps.startRecovery(cpf,code);
    if(result.outcome==="missing")return json(404,{message:"Não foi possível localizar um e-mail confirmado para esse CPF."},origin);
    if(result.outcome==="limited")return json(429,{message:limited},origin);
    if(result.outcome!=="started"||!deps.sendContactCode)return json(503,{message:failure},origin);
    await deps.sendContactCode(result.email,code,"recovery");
    return json(200,{challenge:result.challenge,maskedEmail:maskedEmail(result.email)},origin);
   }
   if(action==="start_contact"||action==="finish_registration"){
    const email=typeof body.email==="string"?parseLoginIdentifier(body.email):null;
    if(email?.kind!=="email")return json(400,{message:"Informe um e-mail válido."},origin);
    if(action==="start_contact"){
     const code=String(randomInt(100_000_000)).padStart(8,"0");
     const result=await deps.startContact(cpf,email.value,code,source);
     if(result.outcome==="existing_cpf"||result.outcome==="existing_email")return conflict(result.outcome);
     if(result.outcome==="limited")return json(429,{message:limited},origin);
     if(result.outcome!=="started"||!deps.sendContactCode)return json(503,{message:failure},origin);
     await deps.sendContactCode(email.value,code,"signup");
     return json(200,{challenge:result.challenge},origin);
    }
    const name=typeof body.name==="string"?body.name.trim():"";
    const password=typeof body.password==="string"?body.password:"";
    const phone=typeof body.phone==="string"?brazilianContactPhone(body.phone):null;
    const mode=body.mode;
    if(typeof body.registrationToken!=="string"||!opaqueId.test(body.registrationToken)||!phone||
       name.length<2||name.length>60||password.length<8||password.length>256||
       !/[A-Za-zÀ-ÿ]/.test(password)||!/[0-9]/.test(password)||(mode!=="individual"&&mode!=="grupo"))
     return json(400,{message:registrationFailure},origin);
    const claim=await deps.prepareVerified(body.registrationToken,cpf,email.value,phone);
    const created=claim&&await deps.createAccount({email:email.value,password,name,mode,claim});
    return created?json(200,{created:true},origin):json(409,{message:registrationFailure},origin);
   }
   const phone=typeof body.phone==="string"?brazilianContactPhone(body.phone):null;
   if(!phone)return json(400,{message:"Informe um telefone brasileiro com DDD."},origin);
   if(action==="email_hint"){
    const email=await deps.emailHint(cpf,phone);
    return email?json(200,{maskedEmail:maskedEmail(email)},origin):
     json(404,{message:"O CPF e o celular informados não correspondem a uma conta."},origin);
   }
   if(!await deps.consume("link",cpf,source))
    return json(429,{message:"Muitas tentativas. Aguarde alguns minutos."},origin);

   const linked=await deps.link(user!.id,cpf,phone);
   return linked?json(200,{linked},origin):json(409,{message:"Não foi possível vincular os dados de acesso."},origin);
  }catch{
   // Request data and upstream auth messages never enter the application logs.
   return json(503,{message:failure},origin);
  }
 };
}
