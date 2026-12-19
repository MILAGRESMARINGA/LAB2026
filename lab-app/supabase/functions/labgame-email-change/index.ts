import {createClient} from "npm:@supabase/supabase-js@2";
import {createEmailChangeHandler,type Mail} from "./handler.ts";

const url=Deno.env.get("SUPABASE_URL");
const anon=Deno.env.get("SUPABASE_ANON_KEY");
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const resend=Deno.env.get("LAB_ACCESS_RESEND_API_KEY")??Deno.env.get("RESEND_API_KEY");
const sender=Deno.env.get("LAB_ACCESS_EMAIL_FROM")??"LABGAME <acesso@lab.institutoavivamento.com.br>";
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};

if(!url||!anon||!service){
 Deno.serve(()=>Response.json({message:"Serviço indisponível."},{status:503}));
}else{
 const admin=createClient(url,service,options);
 const client=()=>createClient(url,anon,options);
 async function rpc<T>(name:string,args:Record<string,unknown>){
  const result=await admin.rpc("lab_email_change_"+name,args);
  if(result.error)throw Error("Falha na operação de e-mail.");
  return result.data as T;
 }
 async function delivery(mail:Mail){
  const response=await fetch("https://api.resend.com/emails",{method:"POST",redirect:"error",
   headers:{authorization:"Bearer "+resend,"content-type":"application/json","Idempotency-Key":mail.key},
   body:JSON.stringify({from:sender,to:[mail.to],subject:mail.subject,text:mail.text}),
   signal:AbortSignal.timeout(7000)
  });
  await response.body?.cancel();
  if(!response.ok)throw Error("Falha de entrega.");
 }
 Deno.serve(createEmailChangeHandler({
  ready:()=>rpc("ready",{}),
  async session(token){
   const {data,error}=await client().auth.getUser(token);
   return error?null:data.user;
  },
  limit:(scope,ip)=>rpc("limit",{p_scope:scope,p_source:ip}),
  async password(email,password,id){
   const {data,error}=await client().auth.signInWithPassword({email,password});
   if(error||!data.session)return false;
   const revoked=await admin.auth.admin.signOut(data.session.access_token,"local");
   return !revoked.error&&data.user?.id===id;
  },
  begin:(id,email,code,ip)=>rpc("start",{p_user:id,p_email:email,p_code:code,p_source:ip}),
  lost:(cpf,phone,name,email,ip)=>rpc("lost",{p_cpf:cpf,p_mobile:phone,p_name:name,p_email:email,p_source:ip}),
  list:id=>rpc("list",{p_actor:id}),
  authorize:(id,actor,code,reviewed)=>rpc("authorize",{p_id:id,p_actor:actor,p_code:code,p_reviewed:reviewed}),
  async update(id,email,kind){
   const password=kind==="support"?crypto.randomUUID()+crypto.randomUUID()+"!Aa0":undefined;
   const {data,error}=await admin.auth.admin.updateUserById(id,{email,email_confirm:true,...(password?{password}:{})});
   return !error&&data.user?.id===id&&data.user?.email?.toLowerCase()===email;
  },
  claimMail:(id,actor,kind)=>rpc("claim_mail",{p_id:id,p_actor:actor,p_kind:kind}),
  saveLink:(id,lease,link)=>rpc("save_link",{p_id:id,p_lease:lease,p_link:link}),
  finishMail:(id,lease,sent)=>rpc("finish_mail",{p_id:id,p_lease:lease,p_sent:sent}),
  async recoveryToken(email,id){
   const {data,error}=await admin.auth.admin.generateLink({type:"recovery",email,options:{redirectTo:"https://labgame-biblia.vercel.app/auth/reset-password"}});
   return !error&&data.user?.id===id?data.properties.hashed_token||null:null;
  },
  mail:resend?delivery:null,
 },Deno.env.get("LAB_CPF_ALLOW_LOCALHOST")==="true"));
}
