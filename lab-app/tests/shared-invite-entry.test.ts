// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {ReadingInvite} from "../src/components/ReadingGroups";
import {readingCommunity} from "../src/features/reading-community";

vi.mock("../src/features/reading-community",async (load)=>{
 const actual=await load<typeof import("../src/features/reading-community")>();
 return {...actual,readingCommunity:vi.fn()};
});
const rpc=vi.mocked(readingCommunity);
const token="1678b876-4b08-49d0-9490-48a125bcf472";
const href="/?tab=groups#convite="+token;
const onJoin=vi.fn();
let root:ReturnType<typeof createRoot>;
let el:HTMLElement;
const mount=()=>act(async()=>root.render(createElement(ReadingInvite,{onJoin})));
const request=()=>act(async()=>{
 const button=[...el.querySelectorAll("button")].find(e=>e.textContent==="Solicitar entrada");
 expect(button).toBeDefined();
 button?.click();
});
beforeEach(()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 history.replaceState(null,"",href);
 el=document.body.appendChild(document.createElement("div"));
 root=createRoot(el);
 rpc.mockReset();
 onJoin.mockReset();
});
afterEach(async()=>{
 await act(async()=>root.unmount());
 el.remove();
 history.replaceState(null,"","/");
});
describe("convite compartilhado na entrada autenticada",()=>{
 it("prévia não escreve; após o clique só pede e mostra a fila sem simular entrada",async()=>{
  rpc.mockResolvedValueOnce({name:"GC O Caminho",church:"Igreja A"}).mockResolvedValueOnce({joined:false,request_state:"pending"});
  await mount();
  expect(rpc.mock.calls).toEqual([["invite",{token}]]);
  await request();
  expect(rpc.mock.calls).toEqual([["invite",{token}],["request_shared_invite",{token}]]);
  expect(onJoin).not.toHaveBeenCalled();
  expect(el.querySelector('[role="status"]')?.textContent).toContain("Aguarde a aprovação");
  expect(location.hash).toBe("");
 });
 it("não tenta o RPC antigo de entrada quando o banco ainda não suporta a fila",async()=>{
  rpc.mockResolvedValueOnce({name:"GC O Caminho"}).mockRejectedValueOnce(new Error("Ação indisponível."));
  await mount();
  await request();
  expect(rpc.mock.calls.map(([action])=>action)).toEqual(["invite","request_shared_invite"]);
  expect(onJoin).not.toHaveBeenCalled();
  expect(el.querySelector('[role="alert"]')?.textContent).toBe("Ação indisponível.");
  expect(location.hash).toContain(token);
 });
 it.each([
  ["pending","Aguarde a aprovação"],
  ["declined","não aprovou"],
 ])("link repetido reflete estado %s sem novo pedido",async(state,message)=>{
  rpc.mockResolvedValueOnce({name:"GC O Caminho",request_state:state});
  await mount();
  expect(rpc.mock.calls).toEqual([["invite",{token}]]);
  expect(onJoin).not.toHaveBeenCalled();
  expect(el.querySelector('[role="status"]')?.textContent).toContain(message);
 });
 it("membro existente não é apresentado como um novo pedido",async()=>{
  rpc.mockResolvedValueOnce({name:"GC O Caminho",joined:true});
  await mount();
  expect(rpc.mock.calls).toEqual([["invite",{token}]]);
  expect(onJoin).not.toHaveBeenCalled();
  expect(el.querySelector("[role='status']")).toBeNull();
  expect(location.hash).toBe("");
 });
});
