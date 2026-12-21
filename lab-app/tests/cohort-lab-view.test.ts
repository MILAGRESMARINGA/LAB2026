// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {readFileSync} from "node:fs";
import App from "../src/App";

it("permite ler arquivos ONBV na entrada tardia e ver a quarta falta",async()=>{
 history.replaceState(null,"","/laboratorio/jornada");
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 vi.stubGlobal("fetch",vi.fn(async(url:string)=>{
  const book=url.match(/^\/bible\/onbv\/([0-9A-Z]+\.json)$/)?.[1];
  if(!book)throw new Error("Fluxo de teste tentou acessar serviço externo");
  return {ok:true,json:async()=>JSON.parse(readFileSync("public/bible/onbv/"+book,"utf8"))};
 }));
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 const tick=async()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,5))});
 const until=async(check:()=>boolean)=>{for(let i=0;i<80;i++){if(check())return;await tick()}throw new Error(host.textContent??"Sem tela")};
 const click=async(label:string)=>{
  const button=[...host.querySelectorAll("button")].find(button=>button.textContent?.trim()===label);
  expect(button,label).toBeDefined();
  await act(async()=>button!.click());
 };
 try{
  await act(async()=>root.render(createElement(App)));
  await until(()=>Boolean(host.querySelector(".cohort-lab")));
  await click("Grupos");
  await click("Entrar no Dia 1");
  await click("Leitura");
  expect(host.textContent).toMatch(/Dia 1 de 365/);
  expect(host.textContent).toContain("120 XP pessoal");
  expect(host.textContent).toContain("0 XP na turma");
  for(const [chapter,verses] of [["Gênesis 1",31],["Salmos 1",6],["João 1",51]] as const){
   await click("Abrir "+chapter);
   await until(()=>host.querySelectorAll(".lab-verses p").length===verses);
   await click("Confirmar capítulo");
  }
  expect(host.textContent).toContain("150 XP pessoal");
  expect(host.textContent).toContain("30 XP na turma");
  expect(host.querySelector(".lab-reminder")?.textContent).toContain("Não é possível antecipar");
  for(let i=0;i<6;i++)await click("Avançar 24h");
  expect(host.textContent).toContain("Leitura individual reiniciada no Dia 1");
  expect(host.textContent).toContain("150 XP pessoal");
  await click("Grupos");
  await click("Testar reentrada");
  expect(host.querySelector(".lab-status")?.textContent).toContain("só pode entrar em uma nova turma");
 }finally{
  await act(async()=>root.unmount());
  host.remove();
  history.replaceState(null,"","/");
  vi.unstubAllGlobals();
 }
});
