import {isIP} from "node:net";
import {brazilianContactPhone,parseLoginIdentifier,validCpf,type LoginIdentifier} from "../_shared/brazilian-access.ts";

const PRODUCTION="https://labgame-biblia.vercel.app";
const MAX_REQUEST_BYTES=4096;
const authFailure="Identificador ou senha incorretos.";
const failure="Serviço de acesso indisponível.";

type AuthUser={id:string;email_confirmed_at?:string};
type Result={accessToken:string;refreshToken:string};
type Scope="login"|"prepare_registration"|"link";
export type CpfDependencies={
 consume:(scope:Scope,cpf:string,source:string|null)=>Promise<boolean>;
 prepare:(cpf:string,email:string,phone:string)=>Promise<string|null>;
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
 // Ambiguous chains never select a caller-supplied first element. Global and CPF
 // limits are always enforced independently of this supplemental bucket.
 const forwarded=headers.get("x-forwarded-for")?.trim();
 return forwarded&&isIP(forwarded)?forwarded:null;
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
  if(action!=="login"&&action!=="prepare_registration"&&action!=="status"&&action!=="link")
   return json(400,{message:"Solicitação inválida."},origin);
  try{
   let user:AuthUser|null=null;
   if(action==="status"||action==="link"){
    const authorization=request.headers.get("authorization");
    const jwt=authorization?.match(/^Bearer (\S+)$/i)?.[1];
    user=jwt?await deps.getUser(jwt):null;
    if(!user?.email_confirmed_at)return json(401,{message:"Sessão inválida."},origin);
    if(action==="status")return json(200,{linked:await deps.linked(user.id)},origin);
   }
   const source=sourceAddress(request.headers);
   if(action==="login"){
    // Keep the original CPF request shape valid for installed builds.
    const raw=typeof body.identifier==="string"?body.identifier:
     typeof body.cpf==="string"&&validCpf(body.cpf)?body.cpf:"";
    const identifier=parseLoginIdentifier(raw);
    if(!identifier||typeof body.password!=="string"||!body.password||body.password.length>256)
     return json(401,{message:authFailure},origin);
    if(!await deps.consumeLogin(identifier,source))
     return json(429,{message:"Muitas tentativas. Aguarde alguns minutos."},origin);
    const email=identifier.kind==="email"?identifier.value:await deps.lookup(identifier);
    const session=await deps.authenticate(email??`${crypto.randomUUID()}@invalid.example`,body.password);
    return email&&session?json(200,session,origin):json(401,{message:authFailure},origin);
   }
   if(typeof body.cpf!=="string"||!validCpf(body.cpf))
    return json(400,{message:"CPF inválido."},origin);
   const cpf=body.cpf.replace(/\D/g,"");
   const phone=typeof body.phone==="string"?brazilianContactPhone(body.phone):null;
   if(!phone)return json(400,{message:"Informe um telefone brasileiro com DDD."},origin);
   if(!await deps.consume(action,cpf,source))
    return json(429,{message:"Muitas tentativas. Aguarde alguns minutos."},origin);

   if(action==="link"){
    const linked=await deps.link(user!.id,cpf,phone);
    return linked?json(200,{linked},origin):json(409,{message:"Não foi possível vincular os dados de acesso."},origin);
   }
   const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
   if(email.length>254||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return json(400,{message:"Informe um e-mail válido."},origin);
   const signupToken=await deps.prepare(cpf,email,phone);
   return signupToken?json(200,{signupToken},origin):json(409,{message:"Não foi possível iniciar este cadastro."},origin);
  }catch{
   // Request data and upstream auth messages never enter the application logs.
   return json(503,{message:failure},origin);
  }
 };
}
