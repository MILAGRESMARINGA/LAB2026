// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import HistoricalCohortPreview from "../src/components/HistoricalCohortPreview";
import {cohortRpc} from "../src/features/historical-cohort-preview";
import {loadDailyBread} from "../src/features/daily-bread";

vi.mock("../src/features/historical-cohort-preview",()=>({cohortRpc:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:null}));
vi.mock("../src/features/open-bible",async(importOriginal)=>{
 const original=await importOriginal<typeof import("../src/features/open-bible")>();
 return {...original,readOpenBibleVerses:vi.fn(async()=>[{number:1,text:"Texto do capítulo de teste"}])};
});
vi.mock("../src/features/daily-bread",()=>({loadDailyBread:vi.fn(async()=>({kind:"provider-unavailable"}))}));

it("na interface autenticada, obedece ao capítulo e aos resultados do servidor",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const proto=HTMLDialogElement.prototype;
 const show=Object.getOwnPropertyDescriptor(proto,"showModal");
 const close=Object.getOwnPropertyDescriptor(proto,"close");
 Object.defineProperty(proto,"showModal",{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
 Object.defineProperty(proto,"close",{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}});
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
  const link=host.querySelector<HTMLAnchorElement>('a[href="https://bibleproject.com/pt-br/videos/genesis-1-11/"]');
  expect(link?.textContent).toContain("Panorama · Gênesis 1–11");
  expect(host.textContent).not.toContain("CONCLUÍ A LEITURA");
  expect(confirmed).toBe(0);
  await click("Estudo do capítulo");
  expect(vi.mocked(loadDailyBread)).toHaveBeenCalledWith("1:1",expect.any(AbortSignal));
  expect(host.textContent).toContain("Pão Diário · Gênesis 1");
  await click("Voltar à leitura");
  const passage=host.querySelector("#bible-chapter-text");
  expect(passage).not.toBeNull();
  await act(async()=>passage!.dispatchEvent(new Event("scroll",{bubbles:true})));
  await click("CONCLUÍ A LEITURA");
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("tempo mínimo");
  await click("CONCLUÍ A LEITURA");
  expect(host.textContent).toContain("Abrir Salmos 1");
  expect(host.textContent).not.toContain("Texto do capítulo de teste");
 }finally{
  await act(async()=>root.unmount());
  host.remove();
  if(show)Object.defineProperty(proto,"showModal",show);else Reflect.deleteProperty(proto,"showModal");
  if(close)Object.defineProperty(proto,"close",close);else Reflect.deleteProperty(proto,"close");
  vi.unstubAllGlobals();
 }
});
