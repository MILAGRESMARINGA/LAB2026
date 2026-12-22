import {describe,it,expect} from "vitest";
import {flameEnergy,flamePresentation,journeyFlameSignal} from "../src/domain/flame-presentation";

describe("visual da Chama Viva",()=>{
 it("altera tamanho e intensidade pelos dias confirmados",()=>{
  expect(flamePresentation(0,"inactive").tone).toBe("quiet");
  expect(flamePresentation(1).tone).toBe("growing");
  expect(flamePresentation(7).tone).toBe("steady");
  expect(flamePresentation(30).tone).toBe("intense");
  expect(flamePresentation(1).iconSize).toBeLessThan(flamePresentation(7).iconSize);
  expect(flamePresentation(7).iconSize).toBeLessThan(flamePresentation(30).iconSize);
 });
 it("mostra brasa quando a tentativa foi encerrada sem apagar a contagem registrada",()=>{
  const view=flamePresentation(8,"failed");
  expect(view.tone).toBe("ember");
  expect(view.completedDays).toBe(8);
  expect(view.description).toContain("recorde");
 });
 it("sanitiza valores ausentes ou inválidos e não cria recompensas",()=>{
  expect(flamePresentation(Number.NaN).completedDays).toBe(0);
  expect(flamePresentation(-3).completedDays).toBe(0);
  expect(flamePresentation(31,"completed").title).toBe("Jornada concluída");
 });
 it("mostra alerta de uma hora usando o relógio do servidor",()=>{
  const view=flamePresentation(4,"active",{
   serverNow:"2026-10-17T13:00:00Z",
   deadlineAt:"2026-10-17T13:45:00Z",
   graceDeadlineAt:"2026-10-17T19:45:00Z"
  });
  expect(view.urgency).toBe("watch");
  expect(view.tone).toBe("ember");
  expect(view.title).toContain("Proteja");
 });
 it("diferencia a carência sem depender do relógio do celular",()=>{
  const view=flamePresentation(4,"active",{
   serverNow:"2026-10-17T14:00:00Z",
   deadlineAt:"2026-10-17T13:45:00Z",
   graceDeadlineAt:"2026-10-17T19:45:00Z"
  });
  expect(view.urgency).toBe("grace");
  expect(view.title).toContain("alerta");
 });
 it("cools and shrinks progressively as lives are lost",()=>{
  const full=flameEnergy(10,undefined,1);
  const reduced=flameEnergy(10,undefined,1/3);
  const lost=flameEnergy(10,undefined,0);
  expect(full.warmth).toBeGreaterThan(reduced.warmth);
  expect(reduced.scale).toBeGreaterThan(lost.scale);
  expect(flameEnergy(10,undefined,1,true).warmth).toBe(0);
 });
 it("keeps the reading flame large and warm and grows with scrolling",()=>{
  const start=flameEnergy(0,0,0);
  const end=flameEnergy(0,1,0);
  expect(start.warmth).toBe(1);
  expect(start.scale).toBeGreaterThan(.75);
  expect(end.scale).toBeGreaterThan(start.scale);
  expect(flameEnergy(0,2).scale).toBe(end.scale);
 });
});

describe("Chama Viva no cabeçalho",()=>{
 const base={days:10,monthlyLives:3,lives:3,studies:1,
  serverAt:"2026-12-22T10:00:00Z",deadlineAt:"2026-12-22T12:00:00Z"};
 it("fica intensa em dia e encolhe conforme perde vidas",()=>{
  expect(journeyFlameSignal(base).warmth).toBe(1);
  const sizes=[3,2,1,0].map(lives=>journeyFlameSignal({...base,lives}).warmth);
  expect(sizes[0]).toBeGreaterThan(sizes[1]);
  expect(sizes[1]).toBeGreaterThan(sizes[2]);
  expect(sizes[2]).toBeGreaterThan(sizes[3]);
 });
 it("diminui em atraso e diferencia etapa já confirmada",()=>{
  const late={...base,serverAt:"2026-12-22T12:00:00Z"};
  expect(journeyFlameSignal(late).note).toContain("atraso");
  expect(journeyFlameSignal(late).warmth).toBeLessThan(1);
  expect(journeyFlameSignal({...late,stageCompleted:true}).warmth).toBe(1);
 });
 it("valoriza estudo confirmado, sem penalizar dado indisponível",()=>{
  expect(journeyFlameSignal({...base,studies:0}).warmth).toBeLessThan(1);
  expect(journeyFlameSignal({...base,studies:undefined}).warmth).toBe(1);
 });
 it("representa encerramento e conclusão sem penalidade residual",()=>{
  expect(journeyFlameSignal({...base,failed:true}).warmth).toBe(0);
  expect(journeyFlameSignal({...base,completed:true,lives:0,studies:0}).warmth).toBe(1);
  expect(journeyFlameSignal({...base,days:0}).warmth).toBeLessThan(1);
 });
});
