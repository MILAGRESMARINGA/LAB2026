const allowedHosts=new Set(["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"]);
const receiptPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export type Device={endpoint:string;p256dh:string;auth_key:string};
export type Delivery={kind?:"group-invite";config:{publicKey:string;privateKey:string};devices:Device[]};
type Dependencies={
 user:(token:string)=>Promise<string|null>;
 claim:(alert:string,sender:string)=>Promise<Delivery|null>;
 send:(device:Device,config:Delivery["config"],kind?:"group-invite")=>Promise<void>;
 confirm:(alert:string,sender:string)=>Promise<void>;
};

function validEndpoint(endpoint:string){
 try{
  const url=new URL(endpoint);
  return url.protocol==="https:"&&allowedHosts.has(url.hostname)&&!url.username&&!url.password&&!url.port&&!url.hash;
 }catch{return false}
}

export function createGroupPushHandler({user,claim,send,confirm}:Dependencies,origins:ReadonlySet<string>){
 return async(request:Request)=>{
  const origin=request.headers.get("origin");
  if(origin&&!origins.has(origin))return new Response(null,{status:403});
  const headers={
   "cache-control":"no-store",
   "access-control-allow-origin":origin??"https://labgame-biblia.vercel.app",
   "access-control-allow-methods":"OPTIONS, POST",
   "access-control-allow-headers":"authorization, apikey, x-client-info, content-type",
   "vary":"Origin",
  };
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST")return Response.json({sent:0},{status:405,headers});
  const token=request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return Response.json({sent:0},{status:401,headers});
  try{
   const sender=await user(token);
   if(!sender)return Response.json({sent:0},{status:401,headers});
   const {alert}=await request.json().catch(()=>({alert:null}))??{};
   if(typeof alert!=="string"||!receiptPattern.test(alert))return Response.json({sent:0},{status:400,headers});
   const delivery=await claim(alert,sender);
   if(!delivery)return Response.json({sent:0},{headers});
   const results=await Promise.allSettled(delivery.devices.filter(device=>validEndpoint(device.endpoint))
    .map(device=>send(device,delivery.config,delivery.kind)));
   const sent=results.filter(value=>value.status==="fulfilled").length;
   if(sent)await confirm(alert,sender);
   return Response.json({sent},{headers});
  }catch{
   return Response.json({sent:0},{status:503,headers});
  }
 };
}
