// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import HistoricalCohortPreview from "../src/components/HistoricalCohortPreview";
import {cohortRpc} from "../src/features/historical-cohort-preview";

vi.mock("../src/features/historical-cohort-preview",()=>({cohortRpc:vi.fn()}));
vi.mock("../src/features/open-bible",()=>({
 OPEN_BIBLE_TITLE:"Edição de teste",
 readOpenBibleVerses:vi.fn(async()=>[{number:1,text:"Texto do capítulo de teste"}])
}));

it("na interface autenticada, obedece ao capítulo e aos resultados do servidor",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const setup={stage_number:1,completed_stages:0,cohort_xp:0,participation:"active"};
 let enrollment:typeof setup|null=null;
 let chapter="1:1";
 let confirmed=0;
 vi.mocked(cohortRpc).mockImplementation(async<T,>(method:string,params:Record<string,string|number>):Promise<T>=>{
  let data:unknown;
  if(method==="list")data=[{id:"turma",title:"Turma de março",closed_at:null,opened_at:"2027-03-01T12:00:00Z",mine:enrollment,totals:{enrolled:1,active:1,completed:0,not_completed:0}}];
  else if(method==="join"){expect(params).toEqual({p_cohort_id:"turma"});enrollment=setup;data={code:"enrolled"}}
  else if(method==="reader_state")data={code:"ready",next_chapter_id:chapter,enrollment};
  else if(method==="begin_chapter"){expect(params).toEqual({p_cohort_id:"turma",p_stage:1,p_chapter_id:"1:1"});data={code:"reading_open"}}
  else if(method==="confirm_chapter"){
   expect(params).toEqual({p_cohort_id:"turma",p_stage:1,p_chapter_id:"1:1"});
   confirmed++;
   if(confirmed===1)data={code:"reading_too_fast"};
   else{chapter="19:1";data={code:"confirmed"}}
  }else throw Error("Unexpected RPC: "+method);
  return data as T;
 });
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 const click=async(label:string)=>{
  const button=[...host.querySelectorAll("button")].find(button=>button.textContent?.trim()===label);
  expect(button,label).toBeDefined();
  await act(async()=>button!.click());
 };
 try{
  await act(async()=>root.render(createElement(HistoricalCohortPreview,{gcId:"gc-teste",gcName:"GC de teste",canCreate:false,onBack:()=>{}})));
  expect(host.textContent).not.toContain("Criar turma");
  await click("Entrar no Dia 1 com 0 XP na turma");
  await click("Abrir Gênesis 1");
  expect(host.textContent).toContain("Texto do capítulo de teste");
  await click("Confirmar capítulo");
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("tempo mínimo");
  await click("Confirmar capítulo");
  expect(host.textContent).toContain("Abrir Salmos 1");
  expect(host.textContent).not.toContain("Texto do capítulo de teste");
 }finally{
  await act(async()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
 }
});
