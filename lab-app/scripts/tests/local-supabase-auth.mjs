import {createLocalAccount} from "./local-auth-fixture.mjs";
/**
 * Free local-only GoTrue/PostgREST P0 smoke, against ephemeral Docker Supabase.
 * Uses fake example.test accounts. Never read production env or hosted credentials.
 */
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createClient} from "@supabase/supabase-js";

const source=readFileSync(process.env.LAB_SUPABASE_LOCAL_ENV_FILE||"/tmp/labgame-supabase-ci.env","utf8");
const kv=Object.fromEntries(source.split(/\r?\n/).map(s=>s.trim()).filter(s=>/^[A-Z_]+=/.test(s))
 .map(s=>{const i=s.indexOf("=");return [s.slice(0,i),s.slice(i+1).replace(/^["']|["']$/g,"")]}));
const url=kv.API_URL;
const anon=kv.ANON_KEY||kv.PUBLISHABLE_KEY;
const service=kv.SERVICE_ROLE_KEY||kv.SECRET_KEY;
assert.ok(url?.startsWith("http://127.0.0.1:")||url?.startsWith("http://localhost:"),
 "Refusing to exercise a Supabase API outside localhost");
assert.ok(anon&&service,"Supabase local keys unavailable");
if(process.env.GITHUB_ACTIONS==="true"){
 const test=spawnSync("docker",["exec","-i","supabase_db_labgame-free-ci","psql","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],{
  input:["video-account-limits.sql","cup-smoke.sql","league-progress-smoke.sql","reading-community-smoke.sql","cpf-registration-smoke.sql","email-change-smoke.sql"].map(file=>readFileSync(new URL("./"+file,import.meta.url),"utf8")).join("\n"),encoding:"utf8"
 });
 console.log(test.stdout);
  if(test.status!==0)throw Error(test.stderr||"Falha nos testes de banco");
}
const opts={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
const admin=createClient(url,service,opts);
const userClient=()=>createClient(url,anon,opts);
const password="lab-LOCAL-TEST-2026-Strong-53!";
const prefix="lab-ci-"+process.pid+"-"+Date.now();
const emails=[prefix+"-a@example.test",prefix+"-b@example.test"];
const ids=[];
async function localEmailCode(recipient,previousMessageId){
 const mailBase=kv.MAILPIT_URL||kv.INBUCKET_URL||"http://127.0.0.1:55324";
 assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(mailBase),"Local mail catcher only");
 for(let attempt=0;attempt<25;attempt++){
  const response=await fetch(mailBase+"/api/v1/messages");
  if(response.ok){
   const box=await response.json();
   for(const message of box.messages??[]){
    const addresses=(message.To??[]).map(item=>String(item.Address||item.address||item.Email||"").toLowerCase());
    if(!addresses.includes(recipient.toLowerCase()))continue;
    if(message.ID===previousMessageId)continue;
    const detail=await fetch(mailBase+"/api/v1/message/"+encodeURIComponent(message.ID));
    if(!detail.ok)continue;
    const data=await detail.json();
    const body=[data.HTML,data.Text,data.HTMLBody,data.TextBody].filter(Boolean).join(" ");
    const token=body.match(/<p\b[^>]*\bdata-lab-otp[^>]*>\s*([0-9]{6,10})\s*<\/p>/i)?.[1];
    if(token)return {token,messageId:message.ID};
   }
  }
  await new Promise(resolve=>setTimeout(resolve,300));
 }
 throw Error("No one-time code arrived in the local mail catcher");
}
try{
 for(const email of emails){
  const {data,error}=await createLocalAccount(admin,{email,password});
  assert.ifError(error); assert.ok(data?.user?.id);
  ids.push(data.user.id);
 }
 const [a,b]=[userClient(),userClient()];
 for(const [client,email] of [[a,emails[0]],[b,emails[1]]]){
  const {data,error}=await client.auth.signInWithPassword({email,password});
  assert.ifError(error); assert.ok(data?.session?.access_token);
  assert.equal(data.user.email,email);
 }
 const competition=async(client,p_action,p_data={})=>{
  const {data,error}=await client.rpc("lab_cup",{p_action,p_data});
  assert.ifError(error);return data;
 };
 assert.ok((await userClient().rpc("lab_cup",{p_action:"home",p_data:{}})).error);
 for(const [client,alias] of [[a,"Dia"],[b,"Noite"]]){
  await competition(client,"enroll",{consent:true,alias,state:"PR",country:"BR",city:"Maringá"});
 }
 const both=await competition(a,"board",{scope:"world",period:"month",size:1});
 assert.equal(both.total,2);
 assert.equal(both.entries.length,1);
 assert.ok(!JSON.stringify(both).includes(ids[1]));
 assert.equal((await competition(b,"home")).me.alias,"Noite");
 await competition(b,"withdraw");
 assert.equal((await competition(a,"board",{scope:"state",period:"month"})).total,1);
 console.log("PASS: authenticated Cup, private IDs, pagination and instant opt-out");
 const {data:sessionA,error:errA}=await a.auth.getUser();
 assert.ifError(errA); assert.equal(sessionA.user.id,ids[0]);
 const {data:sessionB,error:errB}=await b.auth.getUser();
 assert.ifError(errB); assert.equal(sessionB.user.id,ids[1]);
 const {error:profileErr}=await a.from("lab_member_profiles").upsert({
  user_id:ids[0],full_name:"Usuário de teste A",profession:"Teste automatizado"
 });
 assert.ifError(profileErr);
 const {data:visible,error:profileReadErr}=await a.from("lab_member_profiles")
  .select("user_id,profession").eq("user_id",ids[0]);
 assert.ifError(profileReadErr);assert.equal(visible.length,1);
 const {data:forbidden,error:forbiddenErr}=await b.from("lab_member_profiles")
  .select("*").eq("user_id",ids[0]);
 assert.ifError(forbiddenErr);assert.deepEqual(forbidden,[]);
 const {error:evilErr}=await b.from("lab_member_profiles").upsert({
  user_id:ids[0],full_name:"Tentativa de alteração indevida"
 });
 assert.ok(evilErr,"RLS must block cross-user writes");
 const {data:unchanged,error:unchangedErr}=await a.from("lab_member_profiles")
  .select("full_name").eq("user_id",ids[0]).single();
 assert.ifError(unchangedErr);assert.equal(unchanged.full_name,"Usuário de teste A");

 const {error:settingsErr}=await a.from("lab_notification_preferences").upsert({
  user_id:ids[0],enabled:true,reading_popup:true,reading_email:false,
  gc_popup:false,gc_email:false,stage_popup:false,stage_email:false
 });
 assert.ifError(settingsErr);
 const {data:otherPrefs,error:otherErr}=await b.from("lab_notification_preferences")
  .select("*").eq("user_id",ids[0]);
 assert.ifError(otherErr);assert.deepEqual(otherPrefs,[]);
 const {data:ownPrefs,error:ownErr}=await a.from("lab_notification_preferences")
  .select("enabled,reading_popup,reading_email").eq("user_id",ids[0]).single();
 assert.ifError(ownErr);
 assert.deepEqual(ownPrefs,{enabled:true,reading_popup:true,reading_email:false});

 // Exercise private support conversations with the two real local sessions.
 const support=(client,p_action,p_data={})=>client.rpc("lab_support",{p_action,p_data});
 const opening={subject:"Ajuda em homologação",body:"Como acompanho meu chamado?",request_id:crypto.randomUUID()};
 const {data:ticket,error:supportOpenError}=await support(a,"open",opening);
 assert.ifError(supportOpenError);
 const {data:reopened,error:supportRetryError}=await support(a,"open",opening);
 assert.ifError(supportRetryError);assert.equal(reopened.id,ticket.id);
 const {data:ownTickets,error:ownTicketsError}=await support(a,"list");
 assert.ifError(ownTicketsError);assert.equal(ownTickets.can_manage,false);
 assert.deepEqual(ownTickets.tickets.map(row=>row.id),[ticket.id]);
 const {data:otherTickets,error:otherTicketsError}=await support(b,"list");
 assert.ifError(otherTicketsError);assert.deepEqual(otherTickets.tickets,[]);
 const {error:otherThreadError}=await support(b,"thread",{id:ticket.id});
 assert.equal(otherThreadError?.code,"42501");
 const {error:inboxDenied}=await support(b,"inbox");
 assert.equal(inboxDenied?.code,"42501");

 // Private manager memory: real user JWTs, fresh server-side admin checks.
 const {error:managerDenied}=await a.rpc("lab_agent_manager_state");
 assert.equal(managerDenied?.code,"42501");
 for(const id of ids.slice(0,2)){
  const {error}=await admin.auth.admin.updateUserById(id,{app_metadata:{labgame_orchestrator_admin:true}});
  assert.ifError(error);
 }
 const {data:inbox,error:inboxError}=await support(b,"inbox");
 assert.ifError(inboxError);assert.equal(inbox.can_manage,true);
 assert.ok(inbox.tickets.some(row=>row.id===ticket.id));
 const answer={id:ticket.id,body:"Você pode voltar pelo Perfil.",request_id:crypto.randomUUID()};
 const {data:reply,error:replyError}=await support(b,"reply",answer);
 assert.ifError(replyError);
 const {data:replyRetry,error:replyRetryError}=await support(b,"reply",answer);
 assert.ifError(replyRetryError);assert.equal(replyRetry.id,reply.id);
 const {error:closeError}=await support(b,"close",{id:ticket.id});
 assert.ifError(closeError);
 const {data:thread,error:threadError}=await support(a,"thread",{id:ticket.id});
 assert.ifError(threadError);assert.equal(thread.ticket.status,"closed");
 assert.deepEqual(thread.messages.map(row=>row.author),["reader","support"]);
 assert.deepEqual(thread.messages.map(row=>row.body),[opening.body,answer.body]);
 console.log("PASS: private support, idempotent sends, master reply and close");

 const managerArgs={p_request_id:crypto.randomUUID(),p_message:"lembrar: validar interface local",p_reply:"Decisão de teste salva",p_kind:"decision"};
 const {data:memory,error:memoryError}=await a.rpc("lab_agent_manager_state",managerArgs);
 assert.ifError(memoryError);assert.equal(memory.events.length,1);
 const {data:replayed,error:replayedError}=await a.rpc("lab_agent_manager_state",managerArgs);
 assert.ifError(replayedError);assert.equal(replayed.events.length,1);
 const {data:otherMemory,error:otherMemoryError}=await b.rpc("lab_agent_manager_state");
 assert.ifError(otherMemoryError);assert.deepEqual(otherMemory.events,[]);
 for(const id of ids.slice(0,2)){
  const {error}=await admin.auth.admin.updateUserById(id,{app_metadata:{labgame_orchestrator_admin:false}});
  assert.ifError(error);
 }
 const {error:revokedManager}=await a.rpc("lab_agent_manager_state");
 assert.equal(revokedManager?.code,"42501","Revocation takes effect without refreshing JWT claims");

 const {error:revokedInbox}=await support(b,"inbox");
 assert.equal(revokedInbox?.code,"42501","Support authorization is checked against the server record");

 const {data:noStage,error:notReady}=await a.rpc("lab_v2_start",{p_plan_length:365});
 assert.equal(noStage,null);
 assert.ok(notReady?.message?.includes("não liberada"),
  "V2 release-switch must reject real authenticated start");

 // An anonymous caller must never obtain access to an individual account RPC.
 const publicClient=userClient();
 const {error:anonymousError}=await publicClient.rpc("lab_v2_sync",{p_run:ids[0]});
 assert.ok(anonymousError,"Anonymous access to V2 RPC must fail");

 // Real signup must require email verification before the first login.
 const emailToVerify=prefix+"-verify@example.test";
 const unverified=userClient();
 const fixtureCpf="52998224725";
 const {data:signupToken,error:signupClaimError}=await admin.rpc("lab_cpf_prepare_signup",{
  p_cpf:fixtureCpf,p_email:emailToVerify,p_phone:"+5544999999999"
 });
 assert.ifError(signupClaimError);
 assert.ok(signupToken,"Registration must reserve CPF before Auth signup");
 const {data:signup,error:signupErr}=await unverified.auth.signUp({
  email:emailToVerify,password,options:{data:{lab_cpf_signup_token:signupToken}}
 });
 assert.ifError(signupErr);
 assert.ok(signup?.user?.id);
 assert.equal(signup.session,null,"Registration must wait for email confirmation");
 ids.push(signup.user.id);
 const {data:duplicateClaim,error:duplicateClaimError}=await admin.rpc("lab_cpf_prepare_signup",{
  p_cpf:fixtureCpf,p_email:prefix+"-duplicate@example.test",p_phone:"+5544999999999"
 });
 assert.ifError(duplicateClaimError);
 assert.equal(duplicateClaim,null,"CPF must belong to one Auth ID before email confirmation");
 const {error:deniedLogin}=await unverified.auth.signInWithPassword({
  email:emailToVerify,password
 });
 assert.ok(deniedLogin?.message?.match(/not confirmed/i),
  "Email not confirmed must prevent password authentication");
 const signupCode=await localEmailCode(emailToVerify);
 const {data:confirmed,error:confirmationError}=await unverified.auth.verifyOtp({
  email:emailToVerify,token:signupCode.token,type:"email",
 });
 assert.ifError(confirmationError);
 assert.equal(confirmed.user?.id,signup.user.id);
 const {data:verified,error:verifiedErr}=await unverified.auth.signInWithPassword({
  email:emailToVerify,password
 });
 assert.ifError(verifiedErr);
 assert.ok(verified.session);
 assert.equal(verified.user?.id,signup.user.id);
 const {data:loginEmail,error:lookupError}=await admin.rpc("lab_cpf_lookup_email",{p_cpf:fixtureCpf});
 assert.ifError(lookupError);
 assert.equal(loginEmail,emailToVerify,"CPF must resolve the confirmed email on the original account");
 await unverified.auth.signOut({scope:"local"});

 // Password recovery follows the real Mailpit message, not an admin bypass.
 const {error:recoveryRequestError}=await a.auth.resetPasswordForEmail(emails[0],{
  redirectTo:"http://localhost:5173/auth/reset-password"
 });
 assert.ifError(recoveryRequestError);
 const firstCode=await localEmailCode(emails[0]);
 // Age the challenge in the isolated local stack without delaying the CI runner.
 assert.match(ids[0],/^[a-f0-9-]{36}$/i);
 const ageRecovery=spawnSync("docker",["exec","-i","supabase_db_labgame-free-ci","psql","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],{
  input:`UPDATE auth.users SET recovery_sent_at=now()-interval '61 seconds' WHERE id='${ids[0]}'::uuid;`, encoding:"utf8"
 });
 assert.equal(ageRecovery.status,0,ageRecovery.stderr||"Could not age the local code");
 const recoveryClient=userClient();
 const expired=await recoveryClient.auth.verifyOtp({email:emails[0],token:firstCode.token,type:"recovery"});
 assert.equal(expired.data.session,null);
 assert.equal(expired.error?.code,"otp_expired");
 const resent=await a.auth.resetPasswordForEmail(emails[0]);
 assert.ifError(resent.error);
 const newCode=await localEmailCode(emails[0],firstCode.messageId);
 const recovered=await recoveryClient.auth.verifyOtp({email:emails[0],token:newCode.token,type:"recovery"});
 assert.ifError(recovered.error);
 assert.equal(recovered.data.user?.id,ids[0]);
 const newPassword=password+"-renewed";
 const {error:changePasswordError}=await recoveryClient.auth.updateUser({password:newPassword});
 assert.ifError(changePasswordError);
 const replay=await userClient().auth.verifyOtp({email:emails[0],token:newCode.token,type:"recovery"});
 assert.equal(replay.data.session,null,"Used recovery codes cannot be replayed");
 assert.ok(replay.error);
 await recoveryClient.auth.signOut({scope:"local"});
 const newLogin=userClient();
 const {data:passwordUpdated,error:passwordUpdatedError}=await newLogin.auth.signInWithPassword({
  email:emails[0],password:newPassword
 });
 assert.ifError(passwordUpdatedError);
 assert.ok(passwordUpdated.session,"Password recovery should allow login with the new password");
 await newLogin.auth.signOut({scope:"local"});

 const {error:signoutError}=await a.auth.signOut({scope:"local"});
 assert.ifError(signoutError);
 const {data:afterSignout}=await a.auth.getSession();
 assert.equal(afterSignout.session,null);

 console.log("PASS: Real local GoTrue sign-in, confirmed signup and password recovery via Mailpit, isolated profile and preferences, V2 kill switch and sign-out");
}finally{
 for(const id of ids){
  await admin.auth.admin.deleteUser(id).catch(()=>undefined);
 }
}
