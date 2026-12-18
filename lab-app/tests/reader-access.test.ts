// @vitest-environment jsdom
import React,{act} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {BibleReader} from "../src/components/BibleReader";
const longVerse="A leitura segue com uma frase longa que inclui muitas palavras e continua por várias linhas, mantendo o texto original enquanto o leitor narra cada trecho do capítulo com cuidado.";
vi.mock("../src/features/bible",async()=>{
 const base=await vi.importActual<typeof import("../src/features/bible")>("../src/features/bible");
 return {...base,listBibleEditions:async()=>base.FALLBACK_BIBLE_EDITIONS,
  readBibleSpeechSpans:async()=>({}),
  readBibleChapter:async(id:string,edition:string)=>({edition,chapter_id:id,book_name:"Gênesis",chapter_number:2,
   verses:[{number:1,text:"Primeiro."},{number:2,text:"Segundo."},{number:3,text:longVerse}]})};
});

it("reads aloud only on request, cancels stale speech and saves only the font preference",async()=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
 const brazilianVoice={lang:"pt-BR",name:"Francisca Natural",localService:true,default:false};
 const engine={speak:vi.fn(),pause:vi.fn(),resume:vi.fn(),cancel:vi.fn(),getVoices:vi.fn(()=>[
  {lang:"pt-BR",name:"Voz padrão",localService:true,default:true},
  {lang:"pt-BR",name:"Voz Natural remota",localService:false,default:false},
  {lang:"pt-PT",name:"Voz Natural",localService:true,default:false},
  brazilianVoice,
 ])};
 vi.stubGlobal("speechSynthesis",engine);
 vi.stubGlobal("SpeechSynthesisUtterance",class{
  text:string;
  constructor(text:string){this.text=text}
 });
 const host=document.createElement("div"),root=createRoot(host);
 const begin=vi.fn(async()=>{}),confirm=vi.fn();
 const draw=(id:string)=>act(async()=>{
  root.render(React.createElement(BibleReader,{chapterId:id,journeyMode:true,onOpen:begin,onConfirm:confirm}));
 });
 const click=(title:string)=>act(async()=>{
  const button=Array.from(host.querySelectorAll("button")).find(b=>b.textContent===title||b.getAttribute("aria-label")===title);
  expect(button).toBeDefined();
  button!.click();
 });
 try{
  localStorage.setItem("lab.reader.fontSize","30");
  await draw("1:2");
  expect(engine.speak).not.toHaveBeenCalled();
  await click("Aumentar fonte");
  expect(localStorage.getItem("lab.reader.fontSize")).toBe("32");
  expect(host.querySelector<HTMLElement>(".bible-verse-scroll")?.style.fontSize).toBe("32px");
  await click("Ouvir");
  const first=engine.speak.mock.calls[0][0];
  expect(first.lang).toBe("pt-BR");
  expect(first.voice).toBe(brazilianVoice);
  expect(first.rate).toBe(0.95);
  expect(first.text).toBe("Primeiro. Segundo.");
  await click("Pausar");expect(engine.pause).toHaveBeenCalledOnce();
  await click("Retomar");expect(engine.resume).toHaveBeenCalledOnce();
  await act(async()=>{first.onend()});
  const second=engine.speak.mock.calls[1][0];
  await act(async()=>{second.onend()});
  const third=engine.speak.mock.calls[2][0];
  expect(second.text.length).toBeLessThanOrEqual(150);
  expect(third.text.length).toBeLessThanOrEqual(150);
  expect(second.text+" "+third.text).toBe(longVerse);
  await click("Parar");expect(engine.cancel).toHaveBeenCalledOnce();
  expect(begin).toHaveBeenCalledOnce();
  engine.getVoices.mockReturnValueOnce([]);
  await click("Ouvir");
  const old=engine.speak.mock.calls[3][0];
  expect(old.lang).toBe("pt-BR");
  expect(old.voice).toBeUndefined();
  await draw("1:3");
  expect(engine.cancel).toHaveBeenCalledTimes(2);
  await act(async()=>{old.onend()});
  expect(engine.speak).toHaveBeenCalledTimes(4);
  expect(confirm).not.toHaveBeenCalled();
 }finally{
  await act(async()=>root.unmount());
  localStorage.removeItem("lab.reader.fontSize");
  vi.unstubAllGlobals();
 }
});
