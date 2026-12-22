// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,expect,it,vi} from "vitest";
import {CohortDraftButton} from "../src/components/CohortDraftButton";
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{rpc}}));
afterEach(()=>{rpc.mockReset();vi.unstubAllGlobals();});
it("only group leaders see the explicit draft CTA and save only after a user submit",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const host=document.createElement("div");document.body.appendChild(host);
 const root=createRoot(host);
 const render=(role:"Líder"|"Colíder"|"Gestão"|"Participante",is_member=true)=>act(()=>root.render(
  createElement(CohortDraftButton,{group:{id:"g",role,is_member}})
 ));
 try{
  for(const [role,member] of [["Gestão",true],["Participante",true],["Líder",false]] as const){
   await render(role,member);expect(host.textContent).not.toContain("Criar turma");
  }
  await render("Colíder");expect(host.textContent).toContain("Criar turma (rascunho)");
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({data:null,error:null});
  await act(async()=>{host.querySelector("button")!.click()});
  expect(rpc.mock.calls).toEqual([["lab_reading_cohort_draft_get",{p_group_id:"g"}]]);
  expect(host.textContent).toContain("não inscreve ninguém");
  const input=host.querySelector("input")!;
  await act(()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"Turma A");
   input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  expect(rpc).toHaveBeenCalledTimes(1);
  rpc.mockResolvedValueOnce({data:{status:"draft",group_id:"g",title:"Turma A",created_at:"2026-12-22"},error:null});
  await act(async()=>{host.querySelector("form")!.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}))});
  expect(rpc.mock.calls[1]).toEqual(["lab_reading_cohort_draft_create",{p_group_id:"g",p_title:"Turma A"}]);
  expect(host.textContent).toContain("Rascunho salvo: Turma A");
 }finally{await act(()=>root.unmount());host.remove();}
});
