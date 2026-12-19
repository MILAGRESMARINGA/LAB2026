import {randomInt} from "node:crypto";
import {isIP} from "node:net";
import {brazilianContactPhone,validCpf} from "../_shared/brazilian-access.ts";

const app="https://labgame-biblia.vercel.app";
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fragment=/^[a-z0-9!#$%&'*+/=?^_{}|~-]+$/;
const label=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const tld=/^(?:[a-z]{2,63}|xn--[a-z0-9](?:[a-z0-9-]{0,57}[a-z0-9])?)$/;
export function emailAddress(value:unknown){
 if(typeof value!=="string")return null;
 const email=value.trim().toLowerCase();
 const segments=email.split("@");
 if(email.length>254||segments.length!==2||segments[0].length>64||!segments[0].split(".").every(x=>fragment.test(x)))return null;
 const labels=segments[1].split(".");
 return labels.length>=2&&labels.every(x=>label.test(x))&&tld.test(labels.at(-1)!)?email:null;
}

type Scope="email_change"|"email_change_lost"|"email_change_review";
type Kind="self"|"support";
type MailKind="security_alert"|"password_reset";
type Outcome={outcome:string;id?:string;user_id?:string;email?:string;kind?:Kind};
type MailJob={outcome:string;id:string;lease:string;email:string;user_id:string;link:string|null};
type User={id:string;email?:string;email_confirmed_at?:string};
export type Mail={to:string;subject:string;text:string;key:string};
export type Dependencies={
 ready:()=>Promise<boolean>;
 session:(token:string)=>Promise<User|null>;
 limit:(scope:Scope,ip:string|null)=>Promise<boolean>;
 password:(email:string,password:string,id:string)=>Promise<boolean>;
 begin:(id:string,email:string,code:string,ip:string|null)=>Promise<Outcome>;
 lost:(cpf:string,phone:string,name:string,email:string,ip:string|null)=>Promise<Outcome>;
 list:(actor:string)=>Promise<unknown[]|null>;
 authorize:(id:string,actor:string,code:string|null,reviewed:boolean)=>Promise<Outcome>;
 update:(userId:string,email:string,kind:Kind)=>Promise<boolean>;
 claimMail:(id:string,actor:string,kind:MailKind)=>Promise<MailJob>;
 saveLink:(id:string,lease:string,link:string)=>Promise<boolean>;
 finishMail:(id:string,lease:string,sent:boolean)=>Promise<boolean>;
 recoveryToken:(email:string,userId:string)=>Promise<string|null>;
 mail:((mail:Mail)=>Promise<void>)|null;
};

const errors:Record<string,[number,string]>={
 invalid:[400,"Confira os dados e informe um novo e-mail válido."],
 wrong_password:[401,"Senha atual incorreta."],
 occupied:[409,"Este e-mail já está em uso ou indisponível para esta conta."],
 pending:[409,"Há uma solicitação em andamento. Aguarde antes de tentar novamente."],
 limited:[429,"Muitas solicitações. Aguarde alguns minutos."],
 wrong:[400,"Código incorreto."],
 exhausted:[400,"Código invalidado após três erros. Solicite outro."],
 expired:[400,"O código expirou. Solicite outro."],
 missing:[404,"Solicitação indisponível."],
 forbidden:[403,"Operação não autorizada."],
 unavailable:[503,"Serviço temporariamente indisponível."],
};

async function read(request:Request):Promise<Record<string,unknown>|null>{
 const reader=request.body?.getReader();
 if(!reader)return null;
 let size=0,body="";
 const decoder=new TextDecoder();
 while(true){
  const part=await reader.read();
  if(part.done)break;
  size+=part.value.length;
  if(size>4096){await reader.cancel();return null}
  body+=decoder.decode(part.value,{stream:true});
 }
 const data=JSON.parse(body+decoder.decode());
 return data&&typeof data==="object"&&!Array.isArray(data)?data:null;
}

export function createEmailChangeHandler(d:Dependencies,local=false){
 async function notice(id:string,actor:string,kind:MailKind){
  const job=await d.claimMail(id,actor,kind);
  if(job.outcome!=="claimed")return job.outcome;
  let sent=false;
  try{
   if(d.mail){
    let link=job.link;
    if(kind==="password_reset"&&!link){
     const token=await d.recoveryToken(job.email,job.user_id);
     if(!token)throw Error("Link indisponível.");
     link=app+"/auth/reset-password#"+new URLSearchParams({token_hash:token,type:"recovery"});
     if(!await d.saveLink(job.id,job.lease,link))throw Error("Link indisponível.");
    }
    const text=kind==="security_alert"
     ?"O e-mail vinculado à sua conta LABGAME foi alterado. Se você não reconhece a alteração, procure a equipe de suporte do LABGAME: "+app+"/?tab=support"
     :"Sua solicitação foi aprovada. Redefina a senha da sua conta LABGAME: "+link+
      "\n\nSe o link tiver expirado, solicite um novo código pelo CPF: "+app+"/?auth=reset";
    await d.mail({to:job.email,subject:kind==="security_alert"?"LABGAME — Seu e-mail de acesso foi alterado":"LABGAME — Redefina sua senha",text,key:"email-change/"+job.id});
    sent=true;
   }
  }catch{/* Leave the notice available for retry. */}
  const saved=await d.finishMail(job.id,job.lease,sent).catch(()=>false);
  return sent&&saved?"done":"pending";
 }
 async function notify(id:string,actor:string){
  const outcomes=await Promise.allSettled([notice(id,actor,"security_alert"),notice(id,actor,"password_reset")]);
  const values=outcomes.map(v=>v.status==="fulfilled"?v.value:"pending");
  return {denied:values.every(v=>v==="forbidden"),notificationPending:values.some(v=>v!=="done")};
 }

 return async(request:Request):Promise<Response>=>{
  const origin=request.headers.get("origin")??"";
  const allowed=origin===app||/^https:\/\/labgame-biblia-[a-z0-9-]+-antonios-projects-0bf892e8\.vercel\.app$/.test(origin)||
   local&&/^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/.test(origin);
  const headers={"Cache-Control":"no-store",Vary:"Origin",...(allowed?{"Access-Control-Allow-Origin":origin}:{})};
  const json=(status:number,data:unknown)=>Response.json(data,{status,headers});
  const fail=(outcome:string)=>{const [status,message]=errors[outcome]||errors.unavailable;return json(status,{reason:outcome,message})};
  if(origin&&!allowed)return fail("forbidden");
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{...headers,
   "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"}});
  if(request.method!=="POST")return json(405,{message:"Método não permitido."});
  let body:Record<string,unknown>|null;
  try{body=await read(request)}catch{return fail("invalid")}
  if(!body)return fail("invalid");
  const ip=request.headers.get("cf-connecting-ip")?.trim()||"";
  const source=isIP(ip)?ip:null;
  try{
   if(!await d.ready())return fail("unavailable");
   if(body.action==="lost"){
    if(!await d.limit("email_change_lost",source))return fail("limited");
    const cpf=typeof body.cpf==="string"&&validCpf(body.cpf)?body.cpf.replace(/\D/g,""):null;
    const mobile=typeof body.phone==="string"?brazilianContactPhone(body.phone):null;
    const name=typeof body.name==="string"?body.name.trim():"";
    const email=emailAddress(body.email);
    if(!cpf||!mobile||name.length<3||name.length>120||/[\p{Cc}\p{Cf}]/u.test(name)||!email)return fail("invalid");
    const result=await d.lost(cpf,mobile,name,email,source);
    return result.outcome==="submitted"?json(202,{status:"pendente_troca_email"}):fail(result.outcome);
   }

   const jwt=request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
   const user=jwt?await d.session(jwt):null;
   if(!user?.email||!user.email_confirmed_at)return json(401,{message:"Entre na sua conta para continuar."});

   if(body.action==="start"){
    if(!await d.limit("email_change",source))return fail("limited");
    const email=emailAddress(body.email);
    if(!email||email===user.email.toLowerCase()||typeof body.password!=="string"||body.password.length<1||body.password.length>256)return fail("invalid");
    if(!await d.password(user.email,body.password,user.id))return fail("wrong_password");
    if(!d.mail)return fail("unavailable");
    const code=String(randomInt(1_000_000)).padStart(6,"0");
    const result=await d.begin(user.id,email,code,source);
    if(result.outcome!=="started"||!result.id)return fail(result.outcome);
    await d.mail({to:email,subject:"LABGAME — Confirme seu novo e-mail",
     text:"Seu código para alterar o e-mail é "+code+". Ele expira em 60 segundos. Se você não fez o pedido, ignore esta mensagem.",
     key:"email-change-code/"+result.id});
    return json(200,{id:result.id,expiresIn:60});
   }

   if(body.action==="review_list"){
    const requests=await d.list(user.id);
    return requests?json(200,{requests}):fail("forbidden");
   }

   if(typeof body.id!=="string"||!uuid.test(body.id))return fail("invalid");
   const id=body.id;
   if(body.action==="notify"){
    if(!await d.limit("email_change_review",source))return fail("limited");
    const result=await notify(id,user.id);
    return result.denied?fail("forbidden"):json(200,{notificationPending:result.notificationPending});
   }
   const reviewing=body.action==="approve";
   if(!reviewing&&body.action!=="confirm")return fail("invalid");
   if(reviewing&&!await d.limit("email_change_review",source))return fail("limited");
   if(reviewing&&body.reviewed!==true)return fail("forbidden");
   const code=reviewing?null:typeof body.code==="string"&&/^\d{6}$/.test(body.code)?body.code:"";
   const authorized=await d.authorize(id,user.id,code,reviewing);
   if(authorized.outcome==="authorized"){
    if(!authorized.user_id||!authorized.email||authorized.kind!==(reviewing?"support":"self"))return fail("forbidden");
    if(!await d.update(authorized.user_id,authorized.email,authorized.kind))return fail("unavailable");
   }else if(authorized.outcome!=="completed")return fail(authorized.outcome);
   const result=await notify(id,user.id);
   return json(200,{changed:true,notificationPending:result.notificationPending});
  }catch{return fail("unavailable")}
 };
}
