import {createClient} from "npm:@supabase/supabase-js@2";
import {createCpfAccessHandler} from "./handler.ts";
import {createContactMailer} from "./contact-mail.ts";

const url=Deno.env.get("SUPABASE_URL");
const anonKey=Deno.env.get("SUPABASE_ANON_KEY");
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};

if(!url||!anonKey||!serviceKey){
 Deno.serve(()=>Response.json({message:"Serviço de acesso indisponível."},{status:503}));
}else{
 const admin=createClient(url,serviceKey,options);
 async function rpc<T>(name:string,args:Record<string,unknown>){
  const {data,error}=await admin.rpc(name,args);
  if(error)throw new Error("Falha no serviço de CPF.");
  return data as T;
 }
 Deno.serve(createCpfAccessHandler({
  consume:(scope,cpf,source)=>rpc<boolean>("lab_cpf_consume_attempt",{p_scope:scope,p_cpf:cpf,p_source:source}),
  consumeIp:(scope,source)=>rpc<boolean>("lab_access_consume_ip",{p_scope:scope,p_source:source}),
  cpfExists:cpf=>rpc<boolean>("lab_access_cpf_exists",{p_cpf:cpf}),
  sendContactCode:createContactMailer(
   Deno.env.get("LAB_ACCESS_RESEND_API_KEY")??Deno.env.get("RESEND_API_KEY"),
   Deno.env.get("LAB_ACCESS_EMAIL_FROM")??"LABGAME <acesso@lab.institutoavivamento.com.br>",
  ),
  startContact:(cpf,email,code,source)=>rpc("lab_access_open_signup",{p_cpf:cpf,p_email:email,p_code:code,p_source:source}),
  startRecovery:(cpf,code)=>rpc("lab_access_open_recovery",{p_cpf:cpf,p_code:code}),
  checkCode:(purpose,challenge,code)=>rpc("lab_access_check_code",{p_purpose:purpose,p_challenge:challenge,p_code:code}),
  emailHint:(cpf,phone)=>rpc<string|null>("lab_access_email_hint",{p_cpf:cpf,p_phone:phone}),
  async recoverSession(email,userId){
   const {data:generated,error:generateError}=await admin.auth.admin.generateLink({type:"recovery",email});
   if(generateError||generated.user.id!==userId||!generated.properties.hashed_token)return null;
   const isolated=createClient(url,anonKey,options);
   const {data,error}=await isolated.auth.verifyOtp({type:"recovery",token_hash:generated.properties.hashed_token});
   if(error||data.user?.id!==userId||!data.session)return null;
   return {accessToken:data.session.access_token,refreshToken:data.session.refresh_token};
  },
  prepareVerified:(registrationToken,cpf,email,phone)=>rpc<string|null>("lab_access_prepare_verified_signup",{p_registration:registrationToken,p_cpf:cpf,p_email:email,p_phone:phone}),
  async createAccount({email,password,name,mode,claim}){
   const {data,error}=await admin.auth.admin.createUser({
    email,password,email_confirm:true,
    user_metadata:{display_name:name,preferred_mode:mode,lab_cpf_signup_token:claim},
   });
   return !error&&Boolean(data.user);
  },
  consumeLogin:({kind,value},source)=>rpc<boolean>("lab_access_consume_login",{p_kind:kind,p_value:value,p_source:source}),
  lookup:({kind,value})=>kind==="cpf"
   ?rpc<string|null>("lab_cpf_lookup_email",{p_cpf:value})
   :rpc<string|null>("lab_access_lookup_phone",{p_phone:value}),
  async authenticate(email,password){
   const isolated=createClient(url,anonKey,options);
   const {data,error}=await isolated.auth.signInWithPassword({email,password});
   if(error||!data.session)return null;
   return {accessToken:data.session.access_token,refreshToken:data.session.refresh_token};
  },
  async getUser(jwt){
   const isolated=createClient(url,anonKey,options);
   const {data,error}=await isolated.auth.getUser(jwt);
   return error?null:data.user;
  },
  linked:user=>rpc<boolean>("lab_cpf_linked",{p_user_id:user}),
  link:(user,cpf,phone)=>rpc<boolean>("lab_access_link_user",{p_user_id:user,p_cpf:cpf,p_phone:phone}),
 },Deno.env.get("LAB_CPF_ALLOW_LOCALHOST")==="true"));
}
