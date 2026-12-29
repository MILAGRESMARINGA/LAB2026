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

it("opens contextual verse tools, preserves the study text, and reviews a selection in canonical order",async()=>{
 Object.defineProperties(HTMLDialogElement.prototype,{
  showModal:{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute("open","")}},
  close:{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute("open")}},
 });
 mock.read.mockResolvedValue({...chapter("No princípio Deus criou os céus e a terra."),verses:[
  {number:1,text:"No princípio Deus criou os céus e a terra."},{number:2,text:"A terra era vazia e sem forma definida."},
 ]});
 await draw();
 const click=async(selector:string)=>act(async()=>host.querySelector<HTMLElement>(selector)!.click());
 const clickText=async(text:string)=>act(async()=>[...host.querySelectorAll("button")].find(button=>button.textContent?.trim()===text)!.click());
 await click('[aria-label="Opções do versículo 1"]');
 await clickText("Exegese do versículo");
 expect(host.querySelector("blockquote")?.textContent).toBe("No princípio Deus criou os céus e a terra.");
 expect(host.querySelector("dialog")?.textContent).not.toContain("H7225");
 await click("dialog .reader-study-tabs button:nth-child(2)");
 expect(host.querySelector("dialog")?.textContent).toContain("H7225");
 expect(host.querySelector("dialog")?.textContent).not.toContain("Comentário exegético");
 await click("dialog .reader-study-tabs button:last-child");
 expect(host.querySelector("dialog")?.textContent).toContain("João 1:1–5");
 await click('[aria-label="Fechar estudo"]');
 await clickText("Selecionar versículos");
 await click('[aria-label="Selecionar versículo 2"]');
 await click('[aria-label="Selecionar versículo 1"]');
 await clickText("Estudar seleção");
 expect(host.querySelector("dialog")?.getAttribute("aria-label")).toBe("Gênesis 1:1");
 await clickText("Próximo");
 expect(host.querySelector("dialog")?.getAttribute("aria-label")).toBe("Gênesis 1:2");
 expect(host.querySelector("dialog")?.textContent).toContain("terra ainda vazia");
});

it('moves one context panel before Bible text, navigates released references, and focuses the current verse without triggering progress',async()=>{
 const reference=vi.fn(),begin=vi.fn(),confirm=vi.fn();
 mock.read.mockResolvedValue({...chapter('Rute começa na colheita','8:1'),book_name:'Rute',verses:[{number:22,text:'Rute chega a Belém.'}]});
 await act(async()=>{root.render(React.createElement(BibleReader,{chapterId:'8:1',libraryActions:React.createElement('button',null,'Salvar'),referenceScope:new Set(['8:1','8:2']),onReferenceChapter:reference,onOpen:begin,onConfirm:confirm}));await new Promise(resolve=>setTimeout(resolve,0))});
 const panel=host.querySelector<HTMLDetailsElement>('.biblical-context-panel--compact')!,text=host.querySelector('.bible-verse-scroll')!;
 expect(host.querySelectorAll('.biblical-context-panel')).toHaveLength(1);
 expect(panel.compareDocumentPosition(text)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 const related=panel.querySelector('[aria-label="Contexto cultural deste capítulo"]')!;
 const self=related.querySelector<HTMLButtonElement>('[aria-label="Ler Rt 1.22"]')!;
 panel.open=true;await act(async()=>self.click());
 expect(panel.open).toBe(false);
 expect(document.activeElement).toBe(text.querySelector('[data-verse-number="22"]'));
 expect(begin).toHaveBeenCalledTimes(1);expect(confirm).not.toHaveBeenCalled();expect(reference).not.toHaveBeenCalled();
 panel.open=true;
 await act(async()=>related.querySelector<HTMLButtonElement>('[aria-label="Ler Rt 2.23"]')!.click());
 expect(reference).toHaveBeenCalledWith('8:2',23);expect(begin).toHaveBeenCalledTimes(1);expect(confirm).not.toHaveBeenCalled();
 await act(async()=>{root.render(React.createElement(BibleReader,{chapterId:'8:1',journeyMode:true,referenceScope:new Set(['8:1','8:2']),onReferenceChapter:reference}));await new Promise(resolve=>setTimeout(resolve,0))});
 expect(host.querySelector('.biblical-context-panel--compact')).toBeNull();
 expect(host.querySelector('dialog .biblical-context-panel')).not.toBeNull();
 expect(host.querySelector('.biblical-reference-button')).toBeNull();
});
