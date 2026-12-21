import {describe,expect,it} from "vitest";

import {historicalCardForDay,historicalDailyCards} from "../src/domain/historical-daily-cards";
import {contextsForStage,historicalChapters,historicalPlan} from "../src/domain/historical-plan";

describe("guia editorial da edição histórica de 2027",()=>{
 it("vincula um card aos IDs exatos e na ordem das 365 etapas",()=>{
  expect(historicalDailyCards).toHaveLength(365);
  for(const stage of historicalPlan){
   const card=historicalCardForDay(stage.day);
   expect(card?.day).toBe(stage.day);
   expect(card?.chapterIds).toEqual(historicalChapters(stage).map(chapter=>chapter.id));
  }
 });
 it("mantém duas notas substantivas e não reaproveita texto entre dias",()=>{
  for(const field of ["context","connection"] as const){
   const values=historicalDailyCards.map(card=>card[field].trim());
   expect(values.every(text=>text.length>=30&&text.length<=400)).toBe(true);
   expect(new Set(values).size).toBe(365);
  }
 });
 it("separa o Salmo 119, preserva Lucas–Atos e distingue vínculo histórico",()=>{
  expect(historicalCardForDay(1)?.relation).toBe("thematic");
  expect(historicalCardForDay(119)).toMatchObject({chapterIds:["19:119"],relation:"single"});
  expect(historicalCardForDay(234)).toMatchObject({relation:"literary"});
  expect(historicalCardForDay(234)?.chapterIds).toContain("42:24");
  expect(historicalCardForDay(235)?.chapterIds).toContain("44:1");
  expect(historicalCardForDay(191)).toMatchObject({relation:"historical"});
  expect(historicalCardForDay(344)?.chapterIds).toContain("17:1");
  expect(historicalCardForDay(365)?.chapterIds).toEqual(["39:4","66:21","66:22"]);
 });
 it("preserva os 13 marcos editoriais e ignora dias fora da sequência",()=>{
  expect(historicalPlan.flatMap(contextsForStage)).toHaveLength(13);
  for(const bad of [0,-1,366,1.1,NaN])expect(historicalCardForDay(bad)).toBeUndefined();
 });
});
