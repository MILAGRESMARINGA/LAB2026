import {brazilianContactPhone} from "../_shared/brazilian-access.ts";

type Invite={name:string;token:string};
type Env=(key:string)=>string|undefined;
type Dependencies={
 user:(jwt:string)=>Promise<string|null>;
 invite:(jwt:string,userId:string,groupId:string)=>Promise<Invite|null>;
 limit:(userId:string)=>Promise<boolean>;
};
const canonical="https://labgame-biblia.vercel.app";
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function createWhatsAppInviteHandler(env:Env,deps:Dependencies,http=fetch){
 return async(request:Request)=>{
  const origin=request.headers.get("origin")??"";
  const trusted=origin===canonical||/^https:\/\/labgame-biblia-[a-z0-9-]+-antonios-projects-0bf892e8\.vercel\.app$/.test(origin);
  const headers={"Cache-Control":"no-store",Vary:"Origin",...(trusted?{"Access-Control-Allow-Origin":origin}:{})};
  const json=(status:number,message?:string)=>Response.json(message?{message}:{sent:true},{status,headers});
  if(origin&&!trusted)return json(403,"Origem não autorizada.");
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{...headers,
   "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"}});
  if(request.method!=="POST")return json(405,"Método não permitido.");
  let body:Record<string,unknown>;
  try{
   const raw=await request.text();
   if(raw.length>1024)return json(413,"Solicitação inválida.");
   body=JSON.parse(raw);
  }catch{return json(400,"Solicitação inválida.")}
  if(!body||body.action!=="send_group_invite"||Object.keys(body).some(key=>!["action","groupId","phone","recipientAuthorized"].includes(key)))
   return json(400,"Este canal aceita apenas convites de grupo.");
  const jwt=request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if(!jwt)return json(401,"Sessão necessária.");
  const to=typeof body.phone==="string"?brazilianContactPhone(body.phone)?.slice(1):undefined;
  if(!to||!/^55\d{2}9\d{8}$/.test(to)||body.recipientAuthorized!==true||typeof body.groupId!=="string"||!uuid.test(body.groupId))
   return json(400,"Informe um celular autorizado e um grupo válido.");

  try{
   const user=await deps.user(jwt);
   if(!user)return json(401,"Sessão inválida.");
   if(!await deps.limit(user))return json(429,"Muitos convites. Aguarde antes de enviar outro.");
   const invite=await deps.invite(jwt,user,body.groupId);
   if(!invite||!uuid.test(invite.token))return json(403,"Convite indisponível para esta conta.");

   const mode=env("LAB_WHATSAPP_SEND_MODE");
   if(mode!=="pilot"&&mode!=="live")return json(503,"Canal de convites indisponível.");
   const pilot=env("LAB_WHATSAPP_PILOT_RECIPIENT")??"";
   if(mode==="pilot"&&to!==brazilianContactPhone(pilot)?.slice(1))return json(403,"Convidado fora do piloto autorizado.");
   const phoneId=env("LAB_META_WHATSAPP_PHONE_ID");
   const token=env("LAB_META_WHATSAPP_ACCESS_TOKEN");
   const template=env("LAB_META_WHATSAPP_INVITE_TEMPLATE");
   const sender=brazilianContactPhone(env("LAB_WHATSAPP_SENDER")??"")?.slice(1);
   if(!phoneId||!/^\d{5,30}$/.test(phoneId)||!token||!template||!/^[a-z0-9_]{1,512}$/.test(template)||
      template===env("LAB_META_WHATSAPP_TEMPLATE")||!sender?.endsWith("0718")||sender===to)
    return json(503,"Remetente ou modelo de convite indisponível.");

   const endpoint="https://graph.facebook.com/v26.0/"+phoneId;
   const auth={Authorization:"Bearer "+token};
   const signal=AbortSignal.timeout(4500);
   const bound=await http(endpoint+"?fields=display_phone_number",{headers:auth,signal,redirect:"error"});
   if(!bound.ok||brazilianContactPhone(String((await bound.json()).display_phone_number??""))?.slice(1)!==sender)
    return json(503,"Remetente de convites indisponível.");
   const url=canonical+"/?tab=groups#"+new URLSearchParams({convite:invite.token});
   const name=invite.name.replace(/\s+/g," ").trim().slice(0,120);
   const sent=await http(endpoint+"/messages",{method:"POST",headers:{...auth,"Content-Type":"application/json"},signal,redirect:"error",
    body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to,type:"template",
     template:{name:template,language:{code:"pt_BR"},components:[{
      type:"body",parameters:[{type:"text",text:name},{type:"text",text:url}]
     }]}})});
   if(!sent.ok||typeof (await sent.json()).messages?.[0]?.id!=="string")return json(502,"O WhatsApp não aceitou o convite.");
   return json(200);
  }catch{return json(503,"Canal de convites temporariamente indisponível.")}
 };
}
