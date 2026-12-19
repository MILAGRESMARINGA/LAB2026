import {createClient} from "npm:@supabase/supabase-js@2";
import {createWhatsAppInviteHandler} from "./handler.ts";

const url=Deno.env.get("SUPABASE_URL");
const anon=Deno.env.get("SUPABASE_ANON_KEY");
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};

if(!url||!anon||!service){
 Deno.serve(()=>Response.json({message:"Canal de convites indisponível."},{status:503}));
}else{
 const admin=createClient(url,service,options);
 Deno.serve(createWhatsAppInviteHandler(name=>Deno.env.get(name),{
  async user(jwt){
   const {data,error}=await createClient(url,anon,options).auth.getUser(jwt);
   return error||!data.user?.email_confirmed_at?null:data.user.id;
  },
  async limit(id){
   const {data,error}=await admin.rpc("lab_whatsapp_invite_limit",{p_actor:id});
   return !error&&data===true;
  },
  async invite(jwt,userId,id){
   const client=createClient(url,anon,{...options,global:{headers:{Authorization:"Bearer "+jwt}}});
   const {data,error}=await client.from("reading_group_invites").select("invite_token,reading_groups!inner(name,owner_id,archived_at)")
    .eq("group_id",id).maybeSingle();
   if(error||!data)return null;
   const group=data.reading_groups as unknown as {name:string;owner_id:string;archived_at:string|null}|null;
   return group?.owner_id===userId&&group.archived_at===null?{name:group.name,token:data.invite_token}:null;
  },
 }));
}
