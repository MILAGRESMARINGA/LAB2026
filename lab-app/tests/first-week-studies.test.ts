// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {DailyJourneyStudy} from "../src/components/FirstWeekStudies";
import {JourneyHome} from "../src/components/JourneyHome";
import {FIRST_WEEK_GUIDES,FIRST_WEEK_STUDIES} from "../src/domain/first-week-studies";
import {createGamePlan} from "../src/domain/game-plan";
import {historicalPlan,historicalChapters} from "../src/domain/historical-plan";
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
it("keeps the most recent Pão Diário openable until the following reading is fully confirmed",()=>{
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 Object.defineProperties(HTMLDialogElement.prototype,{
  showModal:{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute("open","")}},
  close:{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute("open")}},
 });
 const selectStudy=vi.fn();
 function draw(completedDays:number,stage:number){
  act(()=>root.render(createElement("div",null,
   createElement(JourneyHome,{plan:plans[0],stage,completedStages:completedDays,chapters:[],readingAvailable:true,onRead:()=>{},onStudyUnlocked:selectStudy}),
   createElement(DailyJourneyStudy,{plan:plans[0],completedDays,onRead:()=>{}}),
  )));
 }
 const open=()=>act(()=>host.querySelector<HTMLButtonElement>(".daily-study-card .primary-cta")!.click());
 const close=()=>act(()=>host.querySelector<HTMLButtonElement>("dialog header button")!.click());
 try{
  draw(0,1);
  expect(host.querySelector(".journey-daily-bread")).toBeNull();
  expect(host.querySelector(".daily-study-card .primary-cta")).toBeNull();

  draw(1,1);
  open();
  expect(host.querySelector("dialog")?.textContent).toContain("Salmos 1");
  close();
  draw(1,2);
  expect(host.querySelector(".daily-study-card .daily-study-kicker")?.textContent).toContain("Dia 1");
  expect(host.querySelector(".daily-study-next")?.textContent).toContain("Dia 2 libera");
  expect(host.querySelector(".daily-study-day-picker select")).toBeNull();
  const shortcut=host.querySelector<HTMLButtonElement>(".journey-daily-bread")!;
  expect(shortcut.textContent).toContain("Dia 1");
  act(()=>shortcut.click());
  expect(selectStudy).toHaveBeenCalledWith(1);
  open();
  expect(host.querySelector("dialog header")?.textContent).toContain("Dia 1");
  close();

  draw(2,2);
  expect(host.querySelector(".journey-daily-bread")?.textContent).toContain("Dia 2");
  open();
  expect(host.querySelector("dialog header")?.textContent).toContain("Dia 2");
  close();
  const history=host.querySelector<HTMLSelectElement>(".daily-study-day-picker select")!;
  expect(Array.from(history.options,item=>item.value)).toEqual(["2","1"]);
  act(()=>{history.value="1";history.dispatchEvent(new Event("change",{bubbles:true}))});
  open();
  expect(host.querySelector("dialog header")?.textContent).toContain("Dia 1");

  act(()=>root.render(createElement(DailyJourneyStudy,{key:"shortcut",plan:plans[0],completedDays:2,initialDay:2,onRead:()=>{}})));
  expect(host.querySelector("dialog header")?.textContent).toContain("Dia 2");
  act(()=>root.render(createElement(DailyJourneyStudy,{key:"future",plan:plans[0],completedDays:2,initialDay:3,onRead:()=>{}})));
  expect(host.querySelector("dialog")).toBeNull();
 }finally{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
 }
});

it("abre uma reflexão específica de Salmo 119 só depois da confirmação da etapa",async()=>{
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const plan=historicalPlan.map(entry=>({day:entry.day,old:entry.old,psalms:entry.poetry,newTestament:entry.newTestament,chapters:historicalChapters(entry)}));
 try{
  const draw=(completedDays:number,initialDay:number)=>act(async()=>root.render(
   createElement(DailyJourneyStudy,{plan,completedDays,initialDay,onRead:()=>{},historical:true,key:initialDay+"-"+completedDays})
  ));
  await draw(118,119);
  expect(host.querySelector("dialog")).toBeNull();
  await draw(119,119);
  const dialog=host.querySelector("dialog");
  expect(dialog?.querySelector("header")?.textContent).toContain("Salmo 119");
  expect(dialog?.querySelector(".editorial-study")?.textContent).toContain("Salmo 119:105–114");
  expect(dialog?.querySelector(".editorial-study")?.textContent).not.toMatch(/Juízes|Rute/);
  await draw(119,118);
  expect(host.querySelector("dialog .editorial-study")?.textContent).toContain("Para refletir sobre o bloco");
  expect(host.querySelector("dialog .editorial-study")?.textContent).not.toContain("leitura de hoje");
 }finally{
  await act(async()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
 }
});
