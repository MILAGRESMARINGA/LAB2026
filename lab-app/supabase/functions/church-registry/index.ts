import {createClient} from "npm:@supabase/supabase-js@2";
import {registryLookup,validCnpj} from "./lookup.ts";

const url=Deno.env.get("SUPABASE_URL")!;
const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{headers,status});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({},405);
 const auth=req.headers.get("authorization")??"";
 if(!auth.startsWith("Bearer "))return reply({},401);
 const client=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
 try{
  const {data:{user},error}=await client.auth.getUser(auth.slice(7));
  if(error||!user||user.is_anonymous)return reply({},401);
  const {kind,key}=await req.json();
  if(typeof key!=="string"||!(kind==="cnpj"?validCnpj(key):kind==="cep"&&/^\d{8}$/.test(key)))return reply({error:"Confira o número informado."},400);
  const cached=await client.rpc("lab_reading_community",{p_action:"registry_lookup",p_data:{kind,key}});
  if(cached.error)return reply({error:cached.error.message},429);
  if(cached.data)return reply(cached.data);
  const details=await registryLookup(kind,key);
  const saved=await admin.rpc("lab_cache_registry",{p_kind:kind,p_key:key,p_details:details});
  if(saved.error)return reply({error:"Não foi possível registrar a consulta."},503);
  return reply(kind==="cnpj"?{...details,branches:[]}:details);
 }catch(e){return reply({error:e instanceof Error&&/^(Confira|Consulta|Cadastro|Este CEP|O cadastro)/.test(e.message)?e.message:"Consulta indisponível. Tente novamente."},422)}
});
