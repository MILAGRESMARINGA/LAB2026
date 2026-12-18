// @vitest-environment jsdom
import React,{act} from "react";
import {createRoot,type Root} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
const mock=vi.hoisted(()=>({read:vi.fn(),editions:vi.fn(),speech:vi.fn()}));
vi.mock("../src/features/bible",async()=>{const actual=await vi.importActual<typeof import('../src/features/bible')>("../src/features/bible");return {...actual,readBibleChapter:mock.read,listBibleEditions:mock.editions,readBibleSpeechSpans:mock.speech}});
import {BibleReader} from "../src/components/BibleReader";
let host:HTMLDivElement,root:Root;
const chapter=(text:string,chapterId="1:1",edition="ONBV")=>({edition,chapter_id:chapterId,book_name:"Gênesis",chapter_number:Number(chapterId.split(":")[1]),verses:[{number:1,text}]});
const flush=()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,0))});
const draw=(chapterId="1:1",onVideo=vi.fn())=>act(async()=>{root.render(React.createElement(BibleReader,{chapterId,onVideo}));await new Promise(resolve=>setTimeout(resolve,0))});
beforeEach(()=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
 mock.read.mockReset();mock.editions.mockReset();mock.speech.mockReset();
 mock.speech.mockResolvedValue({});mock.read.mockResolvedValue(chapter("Texto principal"));
 mock.editions.mockResolvedValue([{code:"ONBV",title:"Nova Bíblia Viva",available:true},{code:"KJV",title:"King James",available:true}]);
 host=document.createElement("div");document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove()});
describe("Reader optional introductions and edition isolation",()=>{
 it("keeps chapter text available without video and opens the existing internal callback",async()=>{
  localStorage.setItem("lab.reader.edition","ALM1911");
  const open=vi.fn();await draw("1:1",open);
  expect(mock.read).toHaveBeenCalledWith("1:1","ONBV");
  expect(host.querySelector<HTMLSelectElement>('select[aria-label="Tradução"]')?.value).toBe("ONBV");
  localStorage.removeItem("lab.reader.edition");
  expect(host.textContent).toContain("Texto principal");
  const video=[...host.querySelectorAll('button')].find(item=>item.textContent?.includes("Assistir &"))!;
  await act(async()=>video.click());expect(open).toHaveBeenCalledWith(expect.objectContaining({title:"Gênesis 1–11"}),"Gênesis");
  expect(host.querySelector('a[href="#bible-chapter-text"]')).not.toBeNull();
 });
 it("does not display a stale chapter after navigation",async()=>{
  let oldResolve!:(value:unknown)=>void;
  mock.read.mockImplementation((id:string)=>id==="1:1"?new Promise(resolve=>{oldResolve=resolve}):Promise.resolve(chapter("Capítulo novo",id)));
  await draw();await draw("1:2");await act(async()=>oldResolve(chapter("Capítulo antigo")));await flush();
  expect(host.textContent).toContain("Capítulo novo");expect(host.textContent).not.toContain("Capítulo antigo");
  expect(host.textContent).not.toContain("Conheça Gênesis antes");
 });
 it("clears comparison on navigation and ignores stale translation responses",async()=>{
  let oldResolve!:(value:unknown)=>void;
  mock.read.mockImplementation((id:string,edition:string)=>edition==="KJV"&&id==="1:1"?new Promise(resolve=>{oldResolve=resolve}):Promise.resolve(chapter(edition==="KJV"?"Tradução nova":"Texto principal",id,edition)));
  await draw();const toggle=[...host.querySelectorAll('button')].find(item=>item.textContent?.includes("Comparar 2"))!;
  await act(async()=>toggle.click());await draw("1:2");
  await act(async()=>oldResolve(chapter("Tradução obsoleta","1:1","KJV")));await flush();
  expect(host.textContent).toContain("Tradução nova");expect(host.textContent).not.toContain("Tradução obsoleta");
  expect(host.querySelector('option[value="NVI"]')).toBeNull();
 });
 it("keeps journey reading immediate and lets the reader skip the optional panorama",async()=>{
  const open=vi.fn(),confirm=vi.fn(),begin=vi.fn(async()=>{});
  await act(async()=>{root.render(React.createElement(BibleReader,{chapterId:'1:1',journeyMode:true,onVideo:open,onConfirm:confirm,onOpen:begin}));await new Promise(resolve=>setTimeout(resolve,0))});
  expect(begin).toHaveBeenCalledWith('1:1');
  expect(host.querySelector('.bible-verse-scroll')?.textContent).toContain('Texto principal');
  expect(host.querySelector('.book-introduction')).toBeNull();
  expect(host.querySelector('.journey-panorama-offer')).not.toBeNull();
  await act(async()=>{[...host.querySelectorAll('button')].find(b=>b.textContent==='Agora não')!.click()});
  expect(open).not.toHaveBeenCalled();expect(confirm).not.toHaveBeenCalled();
  expect(host.querySelector('.journey-panorama-offer')).toBeNull();
  expect(host.querySelector('.bible-verse-scroll')?.textContent).toContain('Texto principal');
 });

});
