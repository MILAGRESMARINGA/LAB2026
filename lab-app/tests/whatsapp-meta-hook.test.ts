import {createHmac} from "node:crypto";
import {describe,expect,it,vi} from "vitest";
import {createWhatsAppCodeHandler} from "../supabase/functions/labgame-whatsapp-code/handler";

const now=1_800_000_000_000;
const key=Buffer.alloc(32,20);
const otp="034219";
const sender="5544990000718";
const recipient="5544990001001";
const phoneId="1234567890";
const url="https://graph.facebook.com/v26.0/"+phoneId;
const sample=JSON.stringify({user:{phone:"+5544990001010"},sms:{otp,phone:recipient}});
const settings:Record<string,string>={
 LAB_WHATSAPP_HOOK_SECRET:"v1,whsec_"+key.toString("base64"),
 LAB_WHATSAPP_SEND_MODE:"pilot",
 LAB_WHATSAPP_PILOT_RECIPIENT:"+"+recipient,
 LAB_WHATSAPP_SENDER:"+"+sender,
 LAB_META_WHATSAPP_PHONE_ID:phoneId,
 LAB_META_WHATSAPP_ACCESS_TOKEN:"fake-meta-token",
 LAB_META_WHATSAPP_TEMPLATE:"labgame_codigo"
};

function signedRequest(body=sample,signedBody=body,signedAt=now){
 const id="local-hook-test";
 const timestamp=String(signedAt/1000);
 const signature=createHmac("sha256",key).update(id+"."+timestamp+"."+signedBody).digest("base64");
 return new Request("https://test.invalid/",{
  method:"POST",body,headers:{"webhook-id":id,"webhook-timestamp":timestamp,"webhook-signature":"v1,"+signature}
 });
}

function setup(options:Record<string,string>={}){
 const values={...settings,...options};
 const http=vi.fn<typeof fetch>();
 return {http,handle:createWhatsAppCodeHandler(name=>values[name],http,()=>now)};
}

describe("Meta WhatsApp Auth hook",()=>{
 it("verifies signed requests before placing an OTP in both template parameters",async()=>{
  const {http,handle}=setup();
  http.mockResolvedValueOnce(Response.json({display_phone_number:"+55 (44) 99000-0718"}))
   .mockResolvedValueOnce(Response.json({messages:[{id:"wamid.simulated"}]}));
  const response=await handle(signedRequest());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({});
  expect(http.mock.calls[0][0]).toBe(url+"?fields=display_phone_number");
  expect(http.mock.calls[1][0]).toBe(url+"/messages");
  expect(JSON.parse(String(http.mock.calls[1][1]?.body))).toEqual({
   messaging_product:"whatsapp",recipient_type:"individual",to:recipient,type:"template",
   template:{name:"labgame_codigo",language:{code:"pt_BR"},components:[
    {type:"body",parameters:[{type:"text",text:otp}]},
    {type:"button",sub_type:"url",index:"0",parameters:[{type:"text",text:otp}]}
   ]}
  });
 });

 it("rejects missing, tampered and expired webhook signatures before contacting Meta",async()=>{
  const {http,handle}=setup();
  const unsigned=new Request("https://test.invalid/",{method:"POST",body:sample});
  expect((await handle(unsigned)).status).toBe(401);
  expect((await handle(signedRequest(sample.replace(otp,"123456"),sample))).status).toBe(401);
  expect((await handle(signedRequest(sample,sample,now-301000))).status).toBe(401);
  expect(http).not.toHaveBeenCalled();
 });

 it("rejects a missing OTP recipient instead of falling back to the account phone",async()=>{
  const {http,handle}=setup();
  const missing=JSON.stringify({user:{phone:recipient},sms:{otp}});
  expect((await handle(signedRequest(missing))).status).toBe(400);
  expect(http).not.toHaveBeenCalled();
 });

 it("has no default sending mode and limits the pilot to the authorized recipient",async()=>{
  const disabled=setup({LAB_WHATSAPP_SEND_MODE:""});
  expect((await disabled.handle(signedRequest())).status).toBe(503);
  expect(disabled.http).not.toHaveBeenCalled();
  const pilot=setup({LAB_WHATSAPP_PILOT_RECIPIENT:"+5544990001002"});
  expect((await pilot.handle(signedRequest())).status).toBe(403);
  expect(pilot.http).not.toHaveBeenCalled();
 });

 it("blocks the commercial sender even if its Graph ID is configured",async()=>{
  const {http,handle}=setup();
  http.mockResolvedValueOnce(Response.json({display_phone_number:"+55 (44) 99000-6163"}));
  expect((await handle(signedRequest())).status).toBe(503);
  expect(http).toHaveBeenCalledTimes(1);
  const mistyped=setup({LAB_WHATSAPP_SENDER:"+5544990006163"});
  expect((await mistyped.handle(signedRequest())).status).toBe(503);
  expect(mistyped.http).not.toHaveBeenCalled();
 });

 it("reports rejected delivery without leaking provider details or the code",async()=>{
  const {http,handle}=setup();
  http.mockResolvedValueOnce(Response.json({display_phone_number:sender}))
   .mockResolvedValueOnce(Response.json({error:{message:"Internal detail "+otp}},{status:429}));
  const response=await handle(signedRequest());
  expect(response.status).toBe(502);
  expect(await response.text()).not.toMatch(/Internal detail|034219|fake-meta-token/);
 });
});
