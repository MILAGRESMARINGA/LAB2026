// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {beforeEach,expect,it,vi} from "vitest";
import {DailyBread} from "../src/components/DailyBread";
import {loadDailyBread,loadSavedDailyBread} from "../src/features/daily-bread";
import fixture from "./daily-bread-fixtures.json";

const mocks=vi.hoisted(()=>({maybeSingle:vi.fn(),getSession:vi.fn(),invoke:vi.fn()}));
vi.mock("../src/lib/supabase",()=>{
 const query={select:()=>query,eq:()=>query,abortSignal:()=>query,maybeSingle:mocks.maybeSingle};
 return {supabase:{from:()=>query,auth:{getSession:mocks.getSession},functions:{invoke:mocks.invoke}}};
});

beforeEach(()=>{
 vi.resetAllMocks();
 mocks.getSession.mockResolvedValue({data:{session:{}},error:null});
});

it("reads a valid authenticated Supabase cache without invoking the Edge Function",async()=>{
 mocks.maybeSingle.mockResolvedValue({data:{schema_version:1,study:fixture.narrative},error:null});
 const result=await loadDailyBread("43:2",new AbortController().signal);
 expect(result.kind).toBe("ready");
 expect(mocks.getSession).toHaveBeenCalledTimes(1);
 expect(mocks.invoke).not.toHaveBeenCalled();
});

it("generates a missing genealogy on demand and rejects incomplete Edge responses",async()=>{
 mocks.maybeSingle.mockResolvedValue({data:null,error:null});
 mocks.invoke.mockResolvedValueOnce({data:{study:fixture.genealogy},error:null})
  .mockResolvedValueOnce({data:{study:{reflection:"Somente um trecho"}},error:null});
 await expect(loadDailyBread("1:5",new AbortController().signal)).resolves.toMatchObject({kind:"ready"});
 expect(mocks.invoke).toHaveBeenCalledWith("study-generate",expect.objectContaining({
  body:{mode:"daily_bread",book_id:1,chapter_number:5},
 }));
 await expect(loadDailyBread("1:5",new AbortController().signal)).rejects.toThrow("incompleto");
});

it("opens Pão Diário for the current chapter and shows the skeleton and complete devotional",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 Object.defineProperties(HTMLDialogElement.prototype,{
  showModal:{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute("open","")}},
  close:{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute("open")}},
 });
 let finish!:(data:unknown)=>void;
 mocks.maybeSingle.mockReturnValue(new Promise(resolve=>{finish=resolve}));
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 try{
  act(()=>root.render(createElement(DailyBread,{chapterId:"1:5"})));
  act(()=>host.querySelector("button")!.click());
  expect(host.querySelector(".daily-bread-skeleton")).not.toBeNull();
  expect(host.querySelector("dialog")?.getAttribute("aria-label")).toBe("Pão Diário · Gênesis 5");
  await act(async()=>finish({data:{schema_version:1,study:fixture.genealogy},error:null}));
  expect(host.textContent).toContain("Ponto de tensão");
  expect(host.textContent).toContain("Fontes e conexões-chave bíblicas");
  expect(host.textContent).toContain(fixture.genealogy.prayer);
  const actions=Array.from(host.querySelectorAll<HTMLButtonElement>(".exposition-modes button"));
  expect(actions.map(action=>action.textContent)).toContain("Roteiro para GC");
  act(()=>actions.find(action=>action.textContent==="Esboço de pregação")!.click());
  expect(host.querySelector("article h3")?.textContent).toBe("Esboço de pregação");
  expect(host.textContent).toContain(fixture.genealogy.theology);
  expect(host.querySelector(".daily-bread-skeleton")).toBeNull();
 }finally{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
 }
});

it("does not start a protected cache request from exegesis after the session expires",async()=>{
 mocks.getSession.mockResolvedValue({data:{session:null},error:null});
 await expect(loadSavedDailyBread("1:1",new AbortController().signal)).resolves.toBeNull();
 expect(mocks.maybeSingle).not.toHaveBeenCalled();
 expect(mocks.invoke).not.toHaveBeenCalled();
});

it("keeps the generation access boundary and turns an explicit expired-edge session into sign-in",async()=>{
 mocks.maybeSingle.mockResolvedValue({data:null,error:null});
 mocks.invoke.mockResolvedValueOnce({error:{context:new Response('{"error":"chapter_not_released"}',{status:403})}})
  .mockResolvedValueOnce({error:{context:new Response('{"error":"authentication_required"}',{status:401})}});
 await expect(loadDailyBread("43:2",new AbortController().signal)).rejects.toThrow("ainda não foi liberado");
 await expect(loadDailyBread("43:2",new AbortController().signal)).resolves.toEqual({kind:"sign-in"});
});
