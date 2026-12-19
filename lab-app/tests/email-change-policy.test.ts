import {describe,expect,it,vi} from "vitest";
import {createEmailChangeHandler,emailAddress,type Dependencies} from "../supabase/functions/labgame-email-change/handler";
import {createWhatsAppInviteHandler} from "../supabase/functions/labgame-whatsapp-code/handler";

const origin="https://labgame-biblia.vercel.app",id="87600000-0000-4000-8000-000000000001";
const other="87600000-0000-4000-8000-000000000002";
const jobId="87600000-0000-4000-8000-000000000003";
const user={id,email:"current@example.test",email_confirmed_at:"2026-01-01"};
const current="Current123",email="different@example.test";
const headers={origin,"content-type":"application/json",authorization:"Bearer test-session"};
const post=(body:object,withAuth=true)=>new Request(origin,{
 method:"POST",headers:withAuth?headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)
});
const mock=()=>({
 ready:vi.fn<Dependencies["ready"]>().mockResolvedValue(true),
 session:vi.fn<Dependencies["session"]>().mockResolvedValue(user),
 limit:vi.fn<Dependencies["limit"]>().mockResolvedValue(true),
 password:vi.fn<Dependencies["password"]>().mockResolvedValue(true),
 begin:vi.fn<Dependencies["begin"]>().mockResolvedValue({outcome:"started",id}),
 lost:vi.fn<Dependencies["lost"]>().mockResolvedValue({outcome:"submitted"}),
 list:vi.fn<Dependencies["list"]>().mockResolvedValue(null),
 authorize:vi.fn<Dependencies["authorize"]>().mockResolvedValue({outcome:"authorized",user_id:id,email,kind:"self"}),
 update:vi.fn<Dependencies["update"]>().mockResolvedValue(true),
 claimMail:vi.fn<Dependencies["claimMail"]>().mockResolvedValue({outcome:"done",id:jobId,lease:"lease",email:user.email,user_id:id,link:null}),
 saveLink:vi.fn<Dependencies["saveLink"]>().mockResolvedValue(true),
 finishMail:vi.fn<Dependencies["finishMail"]>().mockResolvedValue(true),
 recoveryToken:vi.fn<Dependencies["recoveryToken"]>().mockResolvedValue("test-recovery-hash"),
 mail:vi.fn<NonNullable<Dependencies["mail"]>>().mockResolvedValue(undefined),
});

describe("Troca segura de e-mail",()=>{
 it("só ativa solicitações com a proteção transacional habilitada",async()=>{
  const d=mock();
  d.ready.mockResolvedValue(false);
  expect((await createEmailChangeHandler(d)(post({action:"start",email,password:current}))).status).toBe(503);
  expect(d.begin).not.toHaveBeenCalled();
  expect(d.update).not.toHaveBeenCalled();
 });
 it("valida endereço estritamente sem aceitar formas ambíguas",()=>{
  expect(emailAddress(" Lia+teste@EXAMPLE.test ")).toBe("lia+teste@example.test");
  for(const bad of ["x..y@host.test","a@-test.com",".x@host.com","a@test","a@b-.com","a@b.co@x.org","a@b.test\ncc:x@y.test"])
   expect(emailAddress(bad)).toBeNull();
 });
 it("exige sessão, rate limit e senha atual antes de iniciar",async()=>{
  const d=mock(),handle=createEmailChangeHandler(d), body={action:"start",email,password:current};
  expect((await handle(post(body,false))).status).toBe(401);
  d.limit.mockResolvedValueOnce(false);
  expect((await handle(post(body))).status).toBe(429);
  expect(d.password).not.toHaveBeenCalled();
  d.password.mockResolvedValueOnce(false);
  expect((await handle(post(body))).status).toBe(401);
  expect(d.begin).not.toHaveBeenCalled();
  expect(d.mail).not.toHaveBeenCalled();
 });
 it("bloqueia endereço ocupado sem enviar mensagem nem atualizar Auth",async()=>{
  const d=mock(),handle=createEmailChangeHandler(d);
  d.begin.mockResolvedValueOnce({outcome:"occupied"});
  const result=await handle(post({action:"start",email,password:current}));
  expect(result.status).toBe(409);
  expect(d.password).toHaveBeenCalledWith(user.email,current,user.id);
  expect(d.mail).not.toHaveBeenCalled();
  expect(d.update).not.toHaveBeenCalled();
 });
 it("envia seis dígitos para o novo endereço e só altera depois da confirmação",async()=>{
  const d=mock(),handle=createEmailChangeHandler(d);
  expect(await (await handle(post({action:"start",email,password:current}))).json()).toEqual({id,expiresIn:60});
  expect(d.begin.mock.calls[0][2]).toMatch(/^\d{6}$/);
  expect(d.mail).toHaveBeenCalledWith(expect.objectContaining({to:email,text:expect.stringContaining("60 segundos")}));
  expect(d.update).not.toHaveBeenCalled();
  d.authorize.mockResolvedValueOnce({outcome:"exhausted"});
  expect((await handle(post({action:"confirm",id,code:"654321"}))).status).toBe(400);
  expect(d.update).not.toHaveBeenCalled();
  d.claimMail.mockImplementation(async(_id,_actor,kind)=>({
   outcome:kind==="security_alert"?"claimed":"done",id:jobId,lease:"lease",email:user.email,user_id:id,link:null
  }));
  expect(await (await handle(post({action:"confirm",id,code:"012345"}))).json()).toEqual({changed:true,notificationPending:false});
  expect(d.update).toHaveBeenCalledWith(id,email,"self");
  expect(d.mail).toHaveBeenLastCalledWith(expect.objectContaining({to:user.email,key:"email-change/"+jobId}));
 });
 it("registra perda de acesso sem iniciar sessão, enviar código ou atualizar Auth",async()=>{
  const d=mock(),handle=createEmailChangeHandler(d);
  const input={action:"lost",cpf:"529.982.247-25",phone:"(44) 99999-0000",name:"Pessoa Teste",email};
  const response=await handle(post(input,false));
  expect(response.status).toBe(202);
  expect(await response.json()).toEqual({status:"pendente_troca_email"});
  expect(d.lost).toHaveBeenCalledWith("52998224725","+5544999990000","Pessoa Teste",email,null);
  expect(d.session).not.toHaveBeenCalled();
  expect(d.update).not.toHaveBeenCalled();
  expect(d.mail).not.toHaveBeenCalled();
 });
 it("aprovação requer sessão e conferência; entrega redefinição ao novo endereço",async()=>{
  const d=mock(),handle=createEmailChangeHandler(d);
  expect((await handle(post({action:"approve",id,reviewed:true},false))).status).toBe(401);
  expect((await handle(post({action:"approve",id,reviewed:false}))).status).toBe(403);
  d.authorize.mockResolvedValueOnce({outcome:"forbidden"});
  expect((await handle(post({action:"approve",id,reviewed:true}))).status).toBe(403);
  expect(d.update).not.toHaveBeenCalled();
  d.authorize.mockResolvedValueOnce({outcome:"authorized",kind:"support",user_id:other,email});
  d.claimMail.mockImplementation(async(_id,_actor,kind)=>({
   outcome:"claimed",id:kind==="password_reset"?other:id,lease:"lease",
   email:kind==="password_reset"?email:user.email,user_id:other,link:null
  }));
  expect(await (await handle(post({action:"approve",id,reviewed:true}))).json()).toEqual({changed:true,notificationPending:false});
  expect(d.update).toHaveBeenCalledWith(other,email,"support");
  expect(d.saveLink).toHaveBeenCalledWith(other,"lease",expect.stringContaining("/auth/reset-password#token_hash="));
  expect(d.mail).toHaveBeenCalledWith(expect.objectContaining({to:email,subject:expect.stringContaining("Redefina")}));
  expect(d.mail).toHaveBeenCalledWith(expect.objectContaining({to:user.email,subject:expect.stringContaining("alterado")}));
 });
});

describe("WhatsApp restrito a convites",()=>{
 it("recusa o contrato antigo de OTP sem autenticação nem chamadas ao provedor",async()=>{
  const deps={user:vi.fn(),limit:vi.fn(),invite:vi.fn()};
  const http=vi.fn<typeof fetch>();
  const handle=createWhatsAppInviteHandler(()=>undefined,deps,http);
  expect((await handle(post({sms:{phone:"5544999990000",otp:"123456"}}))).status).toBe(400);
  expect(deps.user).not.toHaveBeenCalled();
  expect(http).not.toHaveBeenCalled();
 });
 it("envia o convite oficial somente com autorização e modelo de convite",async()=>{
  const deps={user:vi.fn().mockResolvedValue(id),limit:vi.fn().mockResolvedValue(true),
   invite:vi.fn().mockResolvedValue({name:"GC Teste",token:other})};
  const env:Record<string,string>={LAB_WHATSAPP_SEND_MODE:"pilot",LAB_WHATSAPP_PILOT_RECIPIENT:"5544999990000",
   LAB_META_WHATSAPP_PHONE_ID:"1234567",LAB_META_WHATSAPP_ACCESS_TOKEN:"synthetic",
   LAB_META_WHATSAPP_INVITE_TEMPLATE:"labgame_group_invite",LAB_META_WHATSAPP_TEMPLATE:"old_otp",
   LAB_WHATSAPP_SENDER:"5544999990718"};
  const http=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({display_phone_number:"5544999990718"}))
   .mockResolvedValueOnce(Response.json({messages:[{id:"fixture"}]}));
  const handle=createWhatsAppInviteHandler(key=>env[key],deps,http);
  const body={action:"send_group_invite",groupId:id,phone:"5544999990000"};
  expect((await handle(post({...body,recipientAuthorized:false}))).status).toBe(400);
  expect(http).not.toHaveBeenCalled();
  expect((await handle(post({...body,recipientAuthorized:true}))).status).toBe(200);
  const sent=JSON.parse(String(http.mock.calls[1][1]?.body));
  expect(sent.template.name).toBe("labgame_group_invite");
  expect(sent.template.components[0].parameters[1].text).toBe(origin+"/?tab=groups#convite="+other);
 });
});
