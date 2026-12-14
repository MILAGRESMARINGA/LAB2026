// @vitest-environment jsdom
import React,{act} from "react";
import {createRoot} from "react-dom/client";
import {describe,it,expect,vi} from "vitest";
import {ChallengeJourney} from "../src/components/ChallengeJourney";
import {createGamePlan} from "../src/domain/game-plan";
import {MAIN_TABS} from "../src/components/MainNavigation";
vi.mock("../src/components/JourneyScene3D",()=>({JourneyScene3D:()=>null}));

describe("Jornada integrada ao atlas",()=>{
 it("mostra a semana, abre baús sem conceder progresso e mantém a etapa ativa ao explorar o mundo",async()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const proto=HTMLDialogElement.prototype;
  const originals=["showModal","close"].map(key=>Object.getOwnPropertyDescriptor(proto,key));
  Object.defineProperty(proto,"showModal",{configurable:true,value:function(){this.setAttribute("open","")}});
  Object.defineProperty(proto,"close",{configurable:true,value:function(){this.removeAttribute("open")}});
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  const start=vi.fn();
  const click=async(selector:string)=>act(async()=>{container.querySelector<HTMLButtonElement>(selector)!.click()});
  try{
   localStorage.setItem("labgame.journey.layout.v1","atlas");
   await act(async()=>{root.render(React.createElement(ChallengeJourney,{
    plan:createGamePlan(),game:null,totalXP:0,preview:true,onStart:start
   }))});
   expect(container.querySelector('[data-layout="trail"]')).not.toBeNull();
   expect(container.querySelector(".vt-read")).not.toBeNull();
   expect(container.querySelectorAll('[data-trail-day]')).toHaveLength(7);
   expect(container.querySelector('.journey-world')).toBeNull();
   await click('[data-testid="switch-atlas"]');
   expect(container.querySelector('.journey-world[data-view-mode="episode"]')).not.toBeNull();
   expect(container.querySelectorAll("button[data-week-day]")).toHaveLength(7);
   expect(container.querySelectorAll('button[data-week-day][aria-disabled="true"]')).toHaveLength(6);
   await click(".demo-atlas-chest");
   const chest=container.querySelector('dialog[open][aria-label="Meus baús"]');
   expect(chest?.textContent).toContain("0 de 66 livros completos");
   expect(chest?.querySelectorAll("section")).toHaveLength(0);
   await click("dialog[open] header button");
   expect(container.querySelector("dialog[open]")).toBeNull();
   await click('button[aria-label="Ver o mundo"]');
   expect(container.querySelector('.journey-world[data-view-mode="world"]')).not.toBeNull();
   await click('button[aria-label="Minha etapa"]');
   expect(container.querySelector('button[data-week-day="1"][aria-current="step"]')).not.toBeNull();
   await click('button[data-week-day="2"]');
   expect(start).not.toHaveBeenCalled();
   await click(".atlas-read-now");
   expect(start).toHaveBeenCalledOnce();
  }finally{
   await act(async()=>root.unmount());
   container.remove();
   ["showModal","close"].forEach((key,index)=>{
    const original=originals[index];
    if(original)Object.defineProperty(proto,key,original);
    else Reflect.deleteProperty(proto,key);
   });
   localStorage.removeItem("labgame.journey.layout.v1");
   vi.unstubAllGlobals();
  }
 });
 it("mantém as sete seções do menu, com a Jornada em primeiro lugar",()=>{
  expect(MAIN_TABS.map(tab=>tab.label)).toEqual(["Jornada","Ranking","Estudos","Bíblia","Grupos","Perfil"]);
 });
});
