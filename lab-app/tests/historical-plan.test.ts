import {describe,expect,it} from "vitest";
import {CANON,CHAPTERS} from "../src/domain/canon";
import {contextsForStage,historicalChapters,historicalContext,historicalPlan,historicalReadingDate} from "../src/domain/historical-plan";

const iso=(start:string,day:number)=>historicalReadingDate(start,day)?.toISOString().slice(0,10);
const stageWith=(id:string)=>historicalPlan.find(stage=>historicalChapters(stage).some(chapter=>chapter.id===id))!;
const names=(day:number)=>historicalChapters(historicalPlan[day-1]).map(chapter=>chapter.book+" "+chapter.chapter);

describe("roteiro histórico aprovado",()=>{
 it("cobre uma vez cada capítulo, na ordem interna de cada livro",()=>{
  expect(historicalPlan.map(stage=>stage.day)).toEqual(Array.from({length:365},(_,i)=>i+1));
  const all=historicalPlan.flatMap(historicalChapters);
  expect(all).toHaveLength(1189);
  expect(new Set(all.map(c=>c.id))).toEqual(new Set(CHAPTERS.map(c=>c.id)));
  for(const [book,count] of CANON){
   expect(all.filter(c=>c.book===book).map(c=>c.chapter)).toEqual(Array.from({length:count},(_,i)=>i+1));
  }
  for(const stage of historicalPlan){
   expect(historicalChapters(stage).length).toBeGreaterThanOrEqual(1);
   expect(historicalChapters(stage).length).toBeLessThanOrEqual(4);
   expect(stage.old.every(c=>c.testament==="AT")).toBe(true);
   expect(stage.poetry.every(c=>c.testament==="AT")).toBe(true);
   expect(stage.newTestament.every(c=>c.testament==="NT")).toBe(true);
  }
 });
 it("mantém os marcos do calendário de janeiro",()=>{
  expect(names(1)).toEqual(["Gênesis 1","Salmos 1","João 1"]);
  expect(names(119)).toEqual(["Salmos 119"]);
  expect(iso("2027-01-01",119)).toBe("2027-04-29");
  expect(names(365)).toEqual(["Malaquias 4","Apocalipse 21","Apocalipse 22"]);
  expect(iso("2027-01-01",365)).toBe("2027-12-31");
 });
 it("preserva os encaixes narrativos aprovados",()=>{
  expect(stageWith("44:1").day).toBe(stageWith("42:24").day+1);
  expect(stageWith("15:6").day).toBeLessThan(stageWith("17:1").day);
  const order=historicalPlan.flatMap(historicalChapters).map(chapter=>chapter.id);
  expect(order.indexOf("17:10")+1).toBe(order.indexOf("15:7"));
  expect(stageWith("12:19")).toBe(stageWith("23:37"));
  expect(stageWith("15:5")).toBe(stageWith("37:1"));
  expect(stageWith("15:5")).toBe(stageWith("38:1"));
  for(const context of historicalContext)expect(contextsForStage(stageWith(context.chapterId))).toContain(context);
 });
 it.each([
  ["2027-03-01","2028-02-28"],
  ["2027-07-01","2028-06-29"],
  ["2027-09-01","2028-08-30"],
 ])("desloca apenas as datas da turma que começa em %s", (start,finish)=>{
  expect(iso(start,1)).toBe(start);
  expect(iso(start,365)).toBe(finish);
  expect(new Set(historicalPlan.map(stage=>iso(start,stage.day))).size).toBe(365);
 });
 it("atravessa o ano bissexto sem pular datas ou criar etapa",()=>{
  expect(iso("2028-02-28",2)).toBe("2028-02-29");
  expect(iso("2028-02-28",3)).toBe("2028-03-01");
  expect(historicalReadingDate("2027-02-29",1)).toBeNull();
  expect(historicalReadingDate("2027-01-01",366)).toBeNull();
  expect(historicalReadingDate("",1)).toBeNull();
 });
});
