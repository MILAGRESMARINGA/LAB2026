// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {BibleLibrary} from "../src/components/BibleLibrary";
import {CHAPTERS} from "../src/domain/canon";
import {bibleReferenceById} from "../src/domain/bible-navigation";
import fixture from "./daily-bread-fixtures.json";

const mock=vi.hoisted(()=>({read:vi.fn(),getSession:vi.fn(),from:vi.fn(),invoke:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{
 from:mock.from,auth:{getSession:mock.getSession},functions:{invoke:mock.invoke},
}}));
vi.mock("../src/features/bible",async importOriginal=>({
 ...await importOriginal<typeof import("../src/features/bible")>(),
 readBibleChapter:mock.read,listBibleEditions:async()=>[],readBibleSpeechSpans:async()=>({}),
}));
vi.mock("../src/features/reader-access",()=>({
 loadReleasedReaderChapters:async()=>CHAPTERS.filter(chapter=>["1:1","43:2"].includes(chapter.id)),
}));
vi.mock("../src/features/bible-favorites",()=>({listBibleFavorites:async()=>[],saveBibleFavorite:vi.fn()}));

describe("Pão Diário na aba Bíblia",()=>{
 let host:HTMLElement;
 let root:ReturnType<typeof createRoot>;
 type BreadCache={data:unknown;error:unknown};
 const cache=(find:(book:number,chapter:number)=>BreadCache|Promise<BreadCache>)=>{
  mock.from.mockImplementation((table:string)=>{
   expect(table).toBe("chapter_daily_bread");
   let book=0, chapter=0;
   const q={
    select:()=>q, abortSignal:()=>q,
    eq:(column:string,value:number)=>{if(column==="book_id")book=value;if(column==="chapter_number")chapter=value;return q;},
    maybeSingle:()=>find(book,chapter),
   };
   return q;
  });
 };
 const button=(label:string)=>[...host.querySelectorAll("button")].find(el=>el.textContent?.trim()===label)!;
 const click=async(label:string)=>act(async()=>button(label).click());
 const activeDialog=()=>host.querySelector("dialog.study-reading-dialog");
 beforeEach(async()=>{
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  vi.spyOn(window,"scrollTo").mockImplementation(()=>{});
  Object.defineProperties(HTMLDialogElement.prototype,{
   showModal:{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute("open","")}},
   close:{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute("open")}},
  });
  mock.getSession.mockResolvedValue({data:{session:{user:{id:"fictitious"}}},error:null});
  mock.read.mockImplementation(async(id:string)=>{
   const ref=bibleReferenceById(id);
   return {book_name:ref.book,chapter_number:ref.chapter,edition:"ONBV",verses:[
    {number:1,text:`Texto de teste: ${ref.book} ${ref.chapter} versículo 1`},
    {number:2,text:`Texto de teste: ${ref.book} ${ref.chapter} versículo 2`},
   ]};
  });
  host=document.createElement("div");document.body.append(host);
  root=createRoot(host);
  await act(async()=>root.render(createElement(BibleLibrary,{signedIn:true,onVideo:vi.fn()})));
 });
 afterEach(()=>{
  act(()=>root.unmount());host.remove();vi.restoreAllMocks();vi.unstubAllGlobals();
 });

 it("mostra login quando a sessão expirou sem consultar o cache reservado a leitores autenticados",async()=>{
  mock.getSession.mockResolvedValue({data:{session:null},error:null});
  cache(()=>({data:null,error:{code:"42501",message:"permission denied for table chapter_daily_bread"}}));
  await click("Estudo do capítulo");
  expect(activeDialog()?.getAttribute("aria-label")).toBe("Pão Diário · Gênesis 1");
  expect(activeDialog()?.textContent).toContain("Entre no LABGAME");
  expect(mock.from).not.toHaveBeenCalled();
  expect(mock.invoke).not.toHaveBeenCalled();
 });

 it("mantém o capítulo selecionado e transfere para o estudo por versículo sem trocar de capítulo",async()=>{
  const requests:number[][]=[];
  cache((book,chapter)=>{
   requests.push([book,chapter]);
   return book===43&&chapter===2
    ?{data:{schema_version:1,study:fixture.narrative,source_kind:"editorial"},error:null}
    :{data:null,error:null};
  });
  await act(async()=>{
   const book=host.querySelector<HTMLSelectElement>("#bible-book-select")!;
   book.value="João";book.dispatchEvent(new Event("change",{bubbles:true}));
  });
  await click("Estudo do capítulo");
  expect(activeDialog()?.getAttribute("aria-label")).toBe("Pão Diário · João 2");
  expect(activeDialog()?.querySelector(".daily-bread-content")?.textContent).toContain(fixture.narrative.reflection);
  expect(activeDialog()?.querySelector("select")).toBeNull();
  expect(mock.invoke).not.toHaveBeenCalled();
  await click("Abrir exegese no texto bíblico");
  expect(host.querySelectorAll("dialog.study-reading-dialog[open]")).toHaveLength(1);
  expect(activeDialog()?.getAttribute("aria-label")).toBe("João 2:1");
  expect(activeDialog()?.textContent).toContain("Léxico Strong");
  const next=activeDialog()?.querySelector<HTMLButtonElement>(".verse-study-pagination button:last-child");
  expect(next).toBeDefined();
  await act(async()=>next?.click());
  expect(activeDialog()?.getAttribute("aria-label")).toBe("João 2:2");
  expect(requests).toEqual([[43,2],[43,2]]);
 });
});
