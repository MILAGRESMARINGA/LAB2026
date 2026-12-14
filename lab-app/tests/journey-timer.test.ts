import {describe,expect,it} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {formatJourneyDuration,JourneyTimer,parseJourneyTime} from "../src/components/JourneyTimer";

describe("Relógio da etapa",()=>{
 it("mantém a fronteira de São Paulo como instante absoluto",()=>{
  expect(parseJourneyTime("2026-12-15T00:00:00-03:00")).toBe(Date.UTC(2026,11,15,3));
  expect(parseJourneyTime("2026-12-15T03:00:00Z")).toBe(Date.UTC(2026,11,15,3));
  expect(parseJourneyTime("amanhã")).toBeNull();
 });

 it("evita mostrar zero antes do vencimento e permite mais de 24 horas",()=>{
  expect(formatJourneyDuration(1).elapsed).toBe("00:00:01");
  expect(formatJourneyDuration(-1).elapsed).toBe("00:00:00");
  expect(formatJourneyDuration(25*3600_000+61_000).elapsed).toBe("25:01:01");
 });

 it("explica a fase do relógio sem anunciar cada segundo",()=>{
  for(const [kind,label] of [
   ["wait","Próxima etapa em"],["reading","Tempo para concluir a leitura"],
   ["grace","Carência para concluir a leitura"]
  ] as const){
   const html=renderToStaticMarkup(createElement(JourneyTimer,{timing:{kind,remainingMs:61_000}}));
   expect(html).toContain(label);
   expect(html).toContain('role="timer"');
   expect(html).toContain("00:01:01");
   expect(html).not.toContain("aria-live");
  }
 });
});
