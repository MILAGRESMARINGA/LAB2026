// @vitest-environment jsdom
import React,{act} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {BiblicalWorldMap} from "../src/components/BiblicalWorldMap";
import {createGamePlan} from "../src/domain/game-plan";
vi.mock("../src/features/useJourneyEditorialContext",()=>({useJourneyEditorialContext:()=>({evidence:[]})}));
vi.mock("../src/components/JourneyScene3D",()=>({JourneyScene3D:()=>null}));

it("keeps the seven-day footer outside the scene and blocks future or completed readings",async()=>{
 const host=document.createElement("div"),root=createRoot(host),onRead=vi.fn();
 const plan=createGamePlan();
 const show=(completedStages:number)=>root.render(React.createElement(BiblicalWorldMap,{stage:1,completedStages,chapters:[],plan,onRead}));
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 try{
  await act(async()=>show(0));
  const days=host.querySelectorAll<HTMLButtonElement>("footer [data-week-day]");
  expect(days).toHaveLength(7);
  expect(host.querySelector(".atlas-stage [data-week-day]")).toBeNull();
  await act(async()=>days[1].click());
  expect(onRead).not.toHaveBeenCalled();
  await act(async()=>days[0].click());
  expect(onRead).toHaveBeenCalledTimes(1);
  await act(async()=>show(1));
  await act(async()=>days[0].click());
  expect(onRead).toHaveBeenCalledTimes(1);
  expect(host.querySelector<HTMLButtonElement>("footer .atlas-read-now")?.disabled).toBe(true);
 }finally{
  await act(async()=>root.unmount());
  vi.unstubAllGlobals();
 }
});
