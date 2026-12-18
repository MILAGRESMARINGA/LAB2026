// @vitest-environment jsdom
import {act,createElement,Fragment} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {DailyJourneyStudy} from "../src/components/FirstWeekStudies";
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
it("keeps future studies off the trail and opens a daily theme only after confirmation",()=>{
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 Object.defineProperties(HTMLDialogElement.prototype,{
  showModal:{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute("open","")}},
  close:{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute("open")}},
 });
 function draw(completedDays:number,initialDay?:number){
  act(()=>root.render(createElement(Fragment,null,
   createElement(VerticalTrail,{plan:plans[0],stage:6,completedStages:completedDays,readingAvailable:true,onRead:()=>{},simple:false}),
   createElement(DailyJourneyStudy,{plan:plans[0],currentDay:6,completedDays,initialDay,onRead:()=>{}}),
  )));
 }
 try{
  draw(5);
  expect(host.querySelector(".vertical-trail")?.textContent).not.toMatch(/Abrir estudo|Dons e fruto/);
  expect(host.querySelector(".daily-journey-study")?.textContent).toContain("Confirme a leitura do dia");
  expect(host.querySelector(".daily-study-card .primary-cta")).toBeNull();
  draw(6);
  act(()=>host.querySelector<HTMLButtonElement>(".daily-study-card .primary-cta")!.click());
  const dialog=host.querySelector("dialog");
  expect(dialog?.getAttribute("aria-label")).toBe("Vivendo pela fé");
  expect(dialog?.textContent).toContain("João 4");
  act(()=>dialog!.querySelector<HTMLButtonElement>("button")!.click());
  expect(host.querySelector("dialog")).toBeNull();
  const select=host.querySelector<HTMLSelectElement>(".daily-study-day-picker select")!;
  expect(Array.from(select.options,v=>v.value)).toEqual(["6","5","4","3","2","1"]);
  act(()=>{select.value="1";select.dispatchEvent(new Event("change",{bubbles:true}))});
  act(()=>host.querySelector<HTMLButtonElement>(".daily-study-card .primary-cta")!.click());
  expect(host.querySelector("dialog")?.textContent).toContain("Salmos 1");
 }finally{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
 }
});
