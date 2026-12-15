type Env=(name:string)=>string|undefined;

const utf8=new TextEncoder();
const phoneDigits=(value:unknown)=>{
 if(typeof value!=="string"||!/^\+?[\d\s()-]+$/.test(value))return null;
 const digits=value.replace(/\D/g,"");
 return /^55\d{2}9\d{8}$/.test(digits)?digits:null;
};
const respond=(status:number,message?:string)=>Response.json(
 message?{error:{http_code:status,message}}:{},
 {status,headers:{"Cache-Control":"no-store"}}
);

function decodeBase64(input:string){
 return Uint8Array.from(atob(input),char=>char.charCodeAt(0));
}

async function signedBySupabase(headers:Headers,body:string,secret:string,now:number){
 const id=headers.get("webhook-id");
 const timestamp=headers.get("webhook-timestamp");
 const signatures=headers.get("webhook-signature");
 if(!id||!timestamp||!/^\d{1,11}$/.test(timestamp)||!signatures)return false;
 if(Math.abs(Math.floor(now/1000)-Number(timestamp))>300)return false;
 try{
  const keyBytes=decodeBase64(secret.replace(/^v1,whsec_/,"").replace(/^whsec_/,""));
  if(keyBytes.length<32)return false;
  const key=await crypto.subtle.importKey("raw",keyBytes,{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const signed=utf8.encode(id+"."+timestamp+"."+body);
  for(const signature of signatures.split(/\s+/)){
   if(!/^v1,[A-Za-z0-9+/]+={0,2}$/.test(signature))continue;
   if(await crypto.subtle.verify("HMAC",key,decodeBase64(signature.slice(3)),signed))return true;
  }
 }catch{/* Malformed signatures and secrets fail closed. */}
 return false;
}

export function createWhatsAppCodeHandler(env:Env,http:typeof fetch=fetch,now=Date.now){
 return async (request:Request)=>{
  if(request.method!=="POST")return respond(405,"Método não permitido.");
  const secret=env("LAB_WHATSAPP_HOOK_SECRET");
  if(!secret)return respond(503,"Canal de verificação indisponível.");
  const body=await request.text();
  if(body.length>32768)return respond(413,"Solicitação inválida.");
  if(!await signedBySupabase(request.headers,body,secret,now()))return respond(401,"Solicitação não autorizada.");

  let payload:{sms?:{phone?:string;otp?:string}};
  try{payload=JSON.parse(body)}catch{return respond(400,"Solicitação de verificação inválida.");}
  // Auth sets sms.phone to the OTP recipient, which can differ from user.phone.
  const to=phoneDigits(payload?.sms?.phone);
  const otp=payload?.sms?.otp;
  if(!to||typeof otp!=="string"||!/^\d{6,10}$/.test(otp))
   return respond(400,"Solicitação de verificação inválida.");

  const mode=env("LAB_WHATSAPP_SEND_MODE");
  if(mode!=="pilot"&&mode!=="live")return respond(503,"Envio pelo WhatsApp indisponível.");
  // Pilot mode prevents paid traffic to anyone other than the approved recipient.
  if(mode==="pilot"&&to!==phoneDigits(env("LAB_WHATSAPP_PILOT_RECIPIENT")))
   return respond(403,"Envio disponível apenas no teste autorizado.");

  const phoneId=env("LAB_META_WHATSAPP_PHONE_ID");
  const token=env("LAB_META_WHATSAPP_ACCESS_TOKEN");
  const template=env("LAB_META_WHATSAPP_TEMPLATE");
  const authorizedSender=phoneDigits(env("LAB_WHATSAPP_SENDER"));
  if(!phoneId||!/^\d{5,30}$/.test(phoneId)||!token||!template||
     !/^[a-z0-9_]{1,512}$/.test(template)||!authorizedSender?.endsWith("0718")||to===authorizedSender)
   return respond(503,"Remetente do LABGAME indisponível.");

  const endpoint="https://graph.facebook.com/v26.0/"+phoneId;
  const headers={Authorization:"Bearer "+token};
  const signal=AbortSignal.timeout(3800);
  try{
   // Check the actual phone bound to this Graph ID before dispatching a code.
   const sender=await http(endpoint+"?fields=display_phone_number",{headers,signal,redirect:"error"});
   if(!sender.ok||phoneDigits((await sender.json())?.display_phone_number)!==authorizedSender)
    return respond(503,"Remetente do LABGAME indisponível.");

   const parameter={type:"text",text:otp};
   const delivery=await http(endpoint+"/messages",{
    method:"POST",headers:{...headers,"Content-Type":"application/json"},signal,redirect:"error",
    body:JSON.stringify({
     messaging_product:"whatsapp",recipient_type:"individual",to,type:"template",
     template:{
      name:template,language:{code:"pt_BR"},
      components:[
       {type:"body",parameters:[parameter]},
       {type:"button",sub_type:"url",index:"0",parameters:[parameter]}
      ]
     }
    })
   });
   if(!delivery.ok||typeof (await delivery.json())?.messages?.[0]?.id!=="string")
    return respond(502,"O WhatsApp não aceitou o envio do código. Tente novamente.");
   return respond(200);
  }catch{
   // Provider responses can include identifiers. Keep those, the OTP and the token out of logs.
   return respond(502,"Não foi possível solicitar o envio pelo WhatsApp.");
  }
 };
}
