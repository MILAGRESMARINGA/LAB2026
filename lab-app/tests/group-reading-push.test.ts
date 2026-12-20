import {describe,expect,it,vi} from "vitest";
import {createGroupPushHandler,type Delivery} from "../supabase/functions/group-reading-push/handler";
import {readingReminderLink} from "../src/features/group-alerts";

const origin="https://labgame-biblia.vercel.app";
const alert="10000000-0000-4000-8000-000000000001";
const good={endpoint:"https://fcm.googleapis.com/fcm/send/test",p256dh:"example",auth_key:"example"};
const fake={...good,endpoint:"https://fcm.googleapis.com.example.test/fcm/send/test"};
const config={publicKey:"test-public",privateKey:"test-private"};

function fixture(delivery:Delivery|null={config,devices:[good,fake]}){
 const user=vi.fn(async(token:string)=>token==="signed-user"?"reader-a":null);
 const claim=vi.fn(async()=>delivery);
 const send=vi.fn(async()=>undefined);
 const confirm=vi.fn(async()=>undefined);
 const handler=createGroupPushHandler({user,claim,send,confirm},new Set([origin]));
 return {handler,user,claim,send,confirm};
}
const request=(token?:string,pageOrigin=origin,id=alert)=>new Request("https://example.test/",{
 method:"POST",headers:{origin:pageOrigin,...(token?{authorization:"Bearer "+token}:{})},
 body:JSON.stringify({alert:id}),
});

describe("alertas de leitura dos grupos",()=>{
 it("monta mensagem de WhatsApp codificada com nome e Jornada",()=>{
  const parsed=new URL(readingReminderLink("5544999999999","João Santos",origin));
  expect(parsed.origin).toBe("https://wa.me");
  expect(parsed.pathname).toBe("/5544999999999");
  expect(parsed.searchParams.get("text")).toContain("João");
  expect(parsed.searchParams.get("text")).toContain(origin+"/?tab=journey");
 });
 it("recusa origens, sessão inválida e recibo inválido antes da tentativa de push",async()=>{
  const {handler,claim}=fixture();
  expect((await handler(request("signed-user","https://outro.example"))).status).toBe(403);
  expect((await handler(request())).status).toBe(401);
  expect((await handler(request("invalid"))).status).toBe(401);
  expect((await handler(request("signed-user",origin,"invalid"))).status).toBe(400);
  expect(claim).not.toHaveBeenCalled();
 });
 it("entrega somente a dispositivos de provedores reconhecidos e confirma pelo recibo",async()=>{
  const {handler,claim,send,confirm}=fixture();
  expect(await (await handler(request("signed-user"))).json()).toEqual({sent:1});
  expect(claim).toHaveBeenCalledWith(alert,"reader-a");
  expect(send.mock.calls).toEqual([[good,config,undefined]]);
  expect(confirm.mock.calls).toEqual([[alert,"reader-a"]]);
 });
 it("deixa o aviso interno como alternativa se nenhum push for aceito",async()=>{
  const {handler,send,confirm}=fixture({config,devices:[good]});
  send.mockRejectedValueOnce(new Error("Not reachable"));
  expect(await (await handler(request("signed-user"))).json()).toEqual({sent:0});
  expect(confirm).not.toHaveBeenCalled();
 });
});
