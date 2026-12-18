// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {StudyLibrary} from "../src/components/StudyLibrary";

it("keeps the thematic and formation collections reachable before the daily study unlocks",()=>{
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const click=(label:string)=>act(()=>[...host.querySelectorAll("button")].find(button=>button.textContent?.trim()===label)?.click());
 try{
  act(()=>root.render(createElement(StudyLibrary,{completedDays:0,v2Game:null,onVideo:()=>{},onReward:async()=>{}})));
  expect(host.textContent).toContain("Biblioteca de estudos");
  click("Temas bíblicos");
  expect(host.querySelectorAll(".study-tile").length).toBeGreaterThan(1);
  expect(host.querySelector(".study-library-chapters")).toBeNull();
  click("Formação cristã");
  expect(host.textContent).toContain("Trilhas de formação cristã");
  click("Tipologia e panoramas");
  expect(host.textContent).toContain("Índice temático e tipologia bíblica");
  expect(host.textContent).toContain("Panoramas BibleProject");
 }finally{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
 }
});
