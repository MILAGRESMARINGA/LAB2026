// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {act,createElement} from "react";
import {createRoot,type Root} from "react-dom/client";
import {CHRISTIAN_FORMATION} from "../src/domain/christian-formation";
import {lessonSections} from "../src/domain/discipleship-lessons";
import {CHRISTIAN_LIFE_LESSONS} from "../src/domain/christian-life-lessons";
import {SYSTEMATIC_THEOLOGY_LESSONS} from "../src/domain/systematic-theology-lessons";
import {FormationLibrary} from "../src/components/FormationLibrary";

const theology=CHRISTIAN_FORMATION.find(t=>t.id==="teologia")!;
const life=CHRISTIAN_FORMATION.find(t=>t.id==="vida")!;
const studies=[
 {track:theology,texts:SYSTEMATIC_THEOLOGY_LESSONS},
 {track:life,texts:CHRISTIAN_LIFE_LESSONS},
];
const outline=[
 "Texto-base e contexto histórico-bíblico","Aprofundamento bíblico e exegético",
 "Diálogo com a tradição cristã","Aplicação para a vida cristã",
 "Perguntas para reflexão e grupo (GC)","Indicações de leitura",
];
const words=(s:string)=>(s.replace(/\]\(https:\/\/[^)]+\)/g,"]").match(/[\p{L}]+(?:[-’'][\p{L}]+)*/gu)??[]).length;

it.each(studies)("has complete editorial text for $track.title",({track,texts})=>{
 expect(Object.keys(texts)).toEqual(track.lessons.map(lesson=>lesson.id));
 for(const lesson of track.lessons){
  const markdown=texts[lesson.id];
  const sections=lessonSections(markdown);
  const count=words(sections.flatMap(section=>section.blocks).join(" "));
  expect(count,lesson.title).toBeGreaterThanOrEqual(800);
  expect(count,lesson.title).toBeLessThanOrEqual(1200);
  expect(sections.map(section=>section.heading.replace(/^\d+\. /,""))).toEqual(outline);
  expect(sections[0].blocks[0]).toMatch(/\d+:\d+/);
  expect(sections[4].blocks.join("\n").match(/^\d+\. .+\?$/gm)).toHaveLength(4);
  const references=sections[5].blocks.join("\n");
  expect(references.match(/^- .+/gm)?.length).toBeGreaterThanOrEqual(2);
  expect(references.match(/^- .+/gm)?.length).toBeLessThanOrEqual(3);
  expect(markdown).not.toMatch(/roteiro inicial|em breve|exegese concluída/i);
  expect(markdown).toMatch(/^> /m);
 }
});

let mount:HTMLDivElement, root:Root;
const dialogProto=HTMLDialogElement.prototype;
const savedModal=Object.getOwnPropertyDescriptor(dialogProto,"showModal");
const savedClose=Object.getOwnPropertyDescriptor(dialogProto,"close");
beforeEach(()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 mount=document.createElement("div");
 document.body.appendChild(mount);
 root=createRoot(mount);
 Object.defineProperty(dialogProto,"showModal",{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
 Object.defineProperty(dialogProto,"close",{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}});
});
afterEach(()=>{
 act(()=>root.unmount());
 mount.remove();
 for(const [key,descriptor] of [["showModal",savedModal],["close",savedClose]] as const){
  if(descriptor)Object.defineProperty(dialogProto,key,descriptor);else Reflect.deleteProperty(dialogProto,key);
 }
 vi.unstubAllGlobals();
});
function press(text:string){
 const button=Array.from(mount.querySelectorAll("button")).find(el=>el.textContent===text);
 expect(button,text).toBeDefined();
 act(()=>button!.click());
}
it.each(studies)("opens every encounter in $track.title in the real study reader",({track})=>{
 act(()=>root.render(createElement(FormationLibrary)));
 press(track.title+track.lessons.length+" encontros");
 expect(mount.textContent).not.toContain("Roteiro inicial de estudo");
 press(`${track.lessons[0].title} · Abrir estudo`);
 track.lessons.forEach((lesson,index)=>{
  const dialog=mount.querySelector("dialog");
  expect(dialog?.open).toBe(true);
  expect(dialog?.getAttribute("aria-label")).toBe(lesson.title);
  expect(dialog?.querySelectorAll("h3")).toHaveLength(6);
  expect(dialog?.querySelector("blockquote")).toBeTruthy();
  expect(dialog?.textContent).toContain(`Encontro ${index+1} de ${track.lessons.length}`);
  if(index<track.lessons.length-1){
   dialog!.scrollTop=300;
   press("Próximo estudo");
   expect(mount.querySelector("dialog")?.scrollTop).toBe(0);
   expect(document.activeElement?.classList.contains("formation-lesson-position")).toBe(true);
  }
 });
 expect(mount.textContent).toContain("Você chegou ao último encontro da trilha.");
 press("Estudo anterior");
 expect(mount.querySelector("dialog")?.textContent).toContain(`Encontro ${track.lessons.length-1} de ${track.lessons.length}`);
 press("Voltar aos estudos");
 expect(mount.querySelector("dialog")).toBeNull();
 expect(mount.textContent).not.toContain("Roteiro inicial de estudo");
});
