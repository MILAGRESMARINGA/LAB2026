// @vitest-environment jsdom
import {act,createElement,Fragment,useState} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {FirstWeekStudies} from "../src/components/FirstWeekStudies";
import {VerticalTrail} from "../src/components/VerticalTrail";
import {FIRST_WEEK_GUIDES,FIRST_WEEK_STUDIES} from "../src/domain/first-week-studies";
import {createGamePlan} from "../src/domain/game-plan";
import {createNextGamePlan} from "../src/domain/game-plan-next";

const plans=[createGamePlan(),createNextGamePlan(365).stages,createNextGamePlan(366).stages];
it("provides one distinct study and every observed reading for each day of all three plans",()=>{
 expect(FIRST_WEEK_STUDIES).toHaveLength(7);
 expect(new Set(FIRST_WEEK_STUDIES.map(study=>study.title)).size).toBe(7);
 for(const plan of plans){
  for(const day of plan.slice(0,7)){
   const study=FIRST_WEEK_STUDIES[day.day-1];
   expect([study.interpretation,study.practice,study.prayer].every(text=>text.length>40)).toBe(true);
   expect(day.chapters.every(chapter=>FIRST_WEEK_GUIDES[chapter.id]?.observation)).toBe(true);
  }
 }
});
it("opens the matching prepared study from a future trail day and from the study list",()=>{
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 Object.defineProperties(HTMLDialogElement.prototype,{
  showModal:{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute("open","")}},
  close:{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute("open")}},
 });
 function Screen(){
  const [day,setDay]=useState<number|null>(null);
  return createElement(Fragment,null,
   createElement(VerticalTrail,{plan:plans[0],stage:1,completedStages:0,readingAvailable:true,onRead:()=>{},simple:false,onStudy:value=>setDay(value??null)}),
   createElement(FirstWeekStudies,{plan:plans[0],selectedDay:day,onSelect:setDay}),
  );
 }
 try{
  act(()=>root.render(createElement(Screen)));
  expect(host.querySelectorAll(".first-week-study-list button")).toHaveLength(7);
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Abrir estudo do dia 6"]')!.click());
  let dialog=host.querySelector("dialog");
  expect(dialog?.getAttribute("aria-label")).toBe("Vivendo pela fé");
  expect(dialog?.textContent).toContain("João 4");
  expect(dialog?.textContent).toContain("Ore");
  act(()=>dialog!.querySelector<HTMLButtonElement>("button")!.click());
  expect(host.querySelector("dialog")).toBeNull();
  act(()=>host.querySelector<HTMLButtonElement>(".first-week-study-list button")!.click());
  dialog=host.querySelector("dialog");
  expect(dialog?.textContent).toContain("Salmos 1");
  expect(dialog?.textContent).toContain("A Palavra dá o primeiro passo");
 }finally{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
 }
});
