// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {JourneyRescue} from "../src/components/JourneyRescue";

it("uses a life only on explicit request and asks separately before ending a run",async()=>{
 const offer={stage:5,remaining_lives:2,expired_at:"2026-12-18T10:00:00.000Z"};
 const choose=vi.fn();
 const host=document.createElement("div");
 document.body.appendChild(host);
 const root=createRoot(host);
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const proto=HTMLDialogElement.prototype;
 const showModal=Object.getOwnPropertyDescriptor(proto,"showModal");
 const close=Object.getOwnPropertyDescriptor(proto,"close");
 Object.defineProperties(proto,{
  showModal:{configurable:true,value:function(this:HTMLDialogElement){this.open=true}},
  close:{configurable:true,value:function(this:HTMLDialogElement){this.open=false}},
 });
 const click=async(label:string)=>act(async()=>host.querySelectorAll("button").forEach(el=>{if(el.textContent?.trim()===label)el.click()}));
 try{
  await act(async()=>root.render(createElement(JourneyRescue,{offer,onDecide:choose})));
  expect(choose).not.toHaveBeenCalled();
  await click("Decidir depois");
  expect(host.querySelector("dialog")).toBeNull();
  await click("Resgatar etapa 5");
  await click("Encerrar tentativa");
  expect(choose).not.toHaveBeenCalled();
  await click("Manter minha tentativa");
  await click("Jesus, me salva");
  expect(choose).toHaveBeenLastCalledWith(offer,true);
  await click("Encerrar tentativa");
  await click("Confirmar encerramento");
  expect(choose).toHaveBeenLastCalledWith(offer,false);
 }finally{
  await act(async()=>root.unmount());
  host.remove();
  if(showModal)Object.defineProperty(proto,"showModal",showModal);else Reflect.deleteProperty(proto,"showModal");
  if(close)Object.defineProperty(proto,"close",close);else Reflect.deleteProperty(proto,"close");
  vi.unstubAllGlobals();
 }
});
