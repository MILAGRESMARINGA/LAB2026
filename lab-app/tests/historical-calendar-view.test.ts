// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import AnnualReadingCalendar from "../src/components/AnnualReadingCalendar";

it("exibe o roteiro, simula outra data e preserva o modo de leitura", async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 try {
  await act(()=>root.render(createElement(AnnualReadingCalendar)));
  expect(host.querySelector("h1")?.textContent).toBe("Jornada Histórica 2027");
  expect(host.querySelector("li")?.textContent).toContain("Gênesis 1 · Salmos 1 · João 1");
  expect(host.textContent).toContain("Somente consulta");
  expect(host.querySelectorAll(".historical-guide")).toHaveLength(31);
  expect(host.querySelector(".historical-guide")?.textContent).toContain("Por que ler juntos?");
  const month=host.querySelector("select")!;
  const changeMonth=async(value:string)=>act(()=>{
   month.value=value;
   month.dispatchEvent(new Event("change",{bubbles:true}));
  });
  await changeMonth("2027-04");
  const psalmDay=host.querySelector('time[datetime="2027-04-29"]')?.closest("li");
  expect(psalmDay?.querySelector("small")?.textContent).toContain("Dia 119");
  expect(psalmDay?.querySelector("span")?.textContent).toBe("Salmos 119");
  expect(psalmDay?.querySelector(".historical-guide")?.textContent).toContain("Por que ler sozinho?");
  await changeMonth("2027-12");
  expect(host.querySelector('time[datetime="2027-12-31"]')?.closest("li")?.textContent).toContain("Apocalipse 22");
  expect(host.textContent).toContain("Ester entre Esdras 6 e 7");
  const input=host.querySelector('input[type="date"]')!;
  await act(()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"2027-09-01");
   input.dispatchEvent(new Event("input",{bubbles:true}));
   input.dispatchEvent(new Event("change",{bubbles:true}));
  });
  expect(host.querySelector("time")?.dateTime).toBe("2027-09-01");
  expect(host.querySelector("li")?.textContent).toContain("Gênesis 1 · Salmos 1 · João 1");
  expect(host.querySelector('[role="status"]')?.textContent).toContain("30 de agosto de 2028");
  const theme=host.querySelector("main")!.dataset.theme;
  await act(()=>host.querySelector<HTMLButtonElement>("header button")!.click());
  expect(host.querySelector("main")!.dataset.theme).not.toBe(theme);
 }finally{
  await act(()=>root.unmount());
  host.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
 }
});
