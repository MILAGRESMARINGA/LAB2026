import {createClient} from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import {createGroupPushHandler,type Delivery} from "./handler.ts";

const url=Deno.env.get("SUPABASE_URL")??"";
const anon=Deno.env.get("SUPABASE_ANON_KEY")??"";
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const origins=new Set(["https://labgame-biblia.vercel.app"]);
if(Deno.env.get("LAB_GROUP_PUSH_ALLOW_LOCALHOST")==="true")origins.add("http://127.0.0.1:5173");

if(!url||!anon||!service){
 Deno.serve(()=>Response.json({sent:0},{status:503}));
}else{
 const auth=createClient(url,anon,options);
 const admin=createClient(url,service,options);
 Deno.serve(createGroupPushHandler({
  async user(token){
   const {data,error}=await auth.auth.getUser(token);
   return !error&&data.user?.email_confirmed_at&&!data.user.is_anonymous?data.user.id:null;
  },
  async claim(alert,sender){
   const {data,error}=await admin.rpc("lab_group_push_claim",{p_alert:alert,p_sender:sender});
   if(error)throw Error("Push receipt unavailable");
   return data as Delivery|null;
  },
  async send(device,config,kind){
   await webpush.sendNotification({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth_key}},
    JSON.stringify({kind:kind??"group-reading"}),{TTL:900,urgency:"high",timeout:4500,
     vapidDetails:{subject:"https://labgame-biblia.vercel.app",...config}});
  },
  async confirm(alert,sender){
   const {error}=await admin.rpc("lab_group_push_ack",{p_alert:alert,p_sender:sender});
   if(error)throw Error("Push confirmation unavailable");
  },
 },origins));
}
