// @vitest-environment jsdom
import React,{act} from "react";
import {createRoot} from "react-dom/client";
import {describe,it,expect,vi} from "vitest";
import {GroupRankings} from "../src/components/GroupRankings";

const {groups,members,league}=vi.hoisted(()=>({groups:vi.fn(),members:vi.fn(),league:vi.fn()}));
vi.mock("../src/features/groups",()=>({listReadingGroups:groups}));
vi.mock("../src/features/lab-game",()=>({getGameRanking:members,getGCLeague:league}));
vi.mock("../src/features/journey-v2",()=>({getV2GroupRanking:members,getV2GCLeague:league}));

describe("Ranking privado",()=>{
 it("isola os GCs e não consulta a Liga sem participação",async()=>{
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.createElement("div");
  const root=createRoot(host);
  groups.mockResolvedValue([{id:"g1",name:"Um",competition_opt_in:false},{id:"g2",name:"Dois",competition_opt_in:false}]);
  let finish:(rows:unknown[])=>void=()=>{};
  members.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve})).mockResolvedValueOnce([
   {participant:"Leitor B",best_days:3,completed_days:4,total_xp:72}
  ]);
  try{
   await act(async()=>root.render(React.createElement(GroupRankings,{onGroups:vi.fn(),onProfile:vi.fn()})));
   expect(members).toHaveBeenCalledWith("g1");
   const select=host.querySelector("select")!;
   await act(async()=>{select.value="g2";select.dispatchEvent(new Event("change",{bubbles:true}))});
   await act(async()=>finish([{participant:"Leitor A"}]));
   expect(members).toHaveBeenCalledWith("g2");
   expect(host.textContent).toContain("Leitor B");
   expect(host.textContent).toContain("72 XP");
   expect(host.textContent).not.toContain("Leitor A");
   const button=Array.from(host.querySelectorAll("button")).find(b=>b.textContent==="Liga de grupos")!;
   await act(async()=>button.click());
   expect(host.textContent).not.toContain("Leitor B");
   expect(league).not.toHaveBeenCalled();
  }finally{await act(async()=>root.unmount())}
 });
});

describe("Paginação da classificação",()=>{
 it("mantém posições e reinicia ao mudar de GC ou Liga",async()=>{
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.createElement("div");
  const root=createRoot(host);
  const group=(id:string)=>({id,name:id,competition_opt_in:true});
  const reader=(i:number)=>({participant:"Nome "+i,best_days:1,completed_days:5,total_xp:102-i});
  groups.mockResolvedValue([group("A"),group("B")]);
  members.mockResolvedValueOnce(Array.from({length:15},(_,i)=>reader(i+1))).mockResolvedValueOnce([reader(25)]);
  league.mockResolvedValue(Array.from({length:13},(_,i)=>({group_name:"Grupo "+i,group_id:String(i),rank_position:15-i,score:50+i})));
  const click=async(text:string)=>{await act(async()=>{Array.from(host.querySelectorAll("button")).find(b=>b.textContent===text)!.click()})};
  const rows=()=>host.querySelectorAll("li");
  try{
   await act(async()=>root.render(React.createElement(GroupRankings,{onGroups:vi.fn(),onProfile:vi.fn(),v2:true})));
   const size=rows().length;
   expect(size).toBeGreaterThan(0);
   expect(size).toBeLessThan(15);
   expect(rows()[0].textContent).toContain("Recorde de 1 dia");
   await click("Próxima");
   expect(rows()[0].textContent).toContain("#"+(size+1)+"Nome "+(size+1));
   await click("Anterior");
   expect(rows()[0].textContent).toContain("#1Nome 1");
   await click("Próxima");
   const select=host.querySelector("select")!;
   await act(async()=>{select.value="B";select.dispatchEvent(new Event("change",{bubbles:true}))});
   expect(rows()[0].textContent).toContain("#1Nome 25");
   expect(host.querySelector("nav")).toBeNull();
   await click("Liga de grupos");
   expect(rows()[0].textContent).toContain("#3Grupo 12");
   await click("Próxima");
   expect(rows()[0].textContent).toContain("#"+(size+3)+"Grupo ");
   expect(host.textContent).not.toContain("Nome 25");
  }finally{await act(async()=>root.unmount())}
 });
});
