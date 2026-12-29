// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {cup} from "../src/features/cup";
import {GlobalRanking} from "../src/components/GlobalRanking";

vi.mock("../src/features/cup",()=>({cup:vi.fn()}));

it("mostra a posição pessoal fora do Top 100 e limita a lista a dez páginas",async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 vi.mocked(cup).mockImplementation(async(action,data)=>{
  if(action==="home")return {me:{alias:"Meu apelido"}};
  expect(action).toBe("board");
  expect(data).toMatchObject({scope:"world",period:"month",size:10});
  const page=Number(data?.page);
  const entries=Array.from({length:10},(_,index)=>{
   const place=page*10+index+1;
   return {place,name:"Leitor "+place,score:150-place,mine:false};
  });
  return {entries,page,total:125,mine:{name:"Meu apelido",place:123,score:27,page:12}};
 });
 const host=document.createElement("div");
 const root=createRoot(host);
 try{
  await act(async()=>root.render(createElement(GlobalRanking)));
  const mine=host.querySelector('[aria-label="Sua posição global"]');
  expect(mine?.textContent).toContain("123º lugar");
  expect(mine?.textContent).toContain("27 pontos");
  expect(mine?.querySelector("button")).toBeNull();
  const next=()=>host.querySelector<HTMLButtonElement>("nav button:last-child")!;
  for(let page=1;page<10;page++)await act(async()=>next().click());
  expect(next().disabled).toBe(true);
  expect(host.querySelector("table tbody tr:last-child")?.textContent).toContain("Leitor 100");
  expect(host.querySelectorAll("table tbody tr")).toHaveLength(10);
 }finally{await act(async()=>root.unmount())}
});
