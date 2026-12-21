import {describe,it,expect} from "vitest";
import {createParallelPlan,verifyParallelPlan} from "../src/domain/parallel-plan";
import {chaptersForDay,readingDate} from "../src/domain/calendar";

const references=(day:ReturnType<typeof createParallelPlan>[number])=>
 chaptersForDay(day).map(c=>c.book+" "+c.chapter);

describe("calendário anual do LABGAME",()=>{
 it.each([4,100,400,2025,2026,2027,2028,2100,2400])("percorre o cânon sem quebras em %i",year=>{
  const plan=createParallelPlan(year);
  expect(plan).toHaveLength([4,400,2028,2400].includes(year)?366:365);
  expect(verifyParallelPlan(plan)).toBe(true);
  expect(plan.flatMap(chaptersForDay)).toHaveLength(1189);
  expect(new Set(plan.flatMap(chaptersForDay).map(c=>c.id)).size).toBe(1189);
  expect(plan.every(day=>chaptersForDay(day).length<=4)).toBe(true);
  const april29=plan.find(day=>{
   const date=readingDate(year,day.day);
   return date.getUTCMonth()===3&&date.getUTCDate()===29;
  })!;
  expect(references(plan[0])).toEqual(["Gênesis 1","Salmos 1","João 1"]);
  expect(references(april29)).toEqual(["Salmos 119"]);
  expect(references(plan.at(-1)!)).toEqual(["Malaquias 4","Apocalipse 21","Apocalipse 22"]);
  expect(verifyParallelPlan(plan.map(day=>day.day===april29.day?{...day,psalms:[]}:day))).toBe(false);
 });
});
