import {expect,it} from "vitest";
import {CHRISTIAN_FORMATION} from "../src/domain/christian-formation";
import {DISCIPLESHIP_LESSONS,lessonSections} from "../src/domain/discipleship-lessons";
const strip=(s:string)=>s.replace(/\]\(https:\/\/[^)]+\)/g,"]");
it("contains six complete, correctly structured discipleship encounters",()=>{
 const track=CHRISTIAN_FORMATION.find(t=>t.id==="discipulado")!;
 expect(Object.keys(DISCIPLESHIP_LESSONS)).toEqual(track.lessons.map(l=>l.id));
 for(const lesson of track.lessons){
  const markdown=DISCIPLESHIP_LESSONS[lesson.id], sections=lessonSections(markdown);
  const words=strip(sections.flatMap(s=>s.blocks).join(" ")).match(/[\p{L}]+(?:[-’'][\p{L}]+)*/gu)?.length??0;
  expect(words,lesson.title).toBeGreaterThanOrEqual(800);
  expect(words,lesson.title).toBeLessThanOrEqual(1200);
  expect(sections.map(s=>s.heading.replace(/^\d+\. /,"").toLowerCase())).toEqual([
   "texto-base e contexto histórico-bíblico","aprofundamento bíblico e exegético","diálogo com a tradição cristã",
   "aplicação para a vida cristã","perguntas para reflexão e grupo (gc)","indicações de leitura"]);
  expect(sections[4].blocks.join("\n").match(/^\d+\. .+\?$/gm)).toHaveLength(4);
  expect(sections[5].blocks.join("\n").match(/^- .+/gm)?.length).toBeGreaterThanOrEqual(2);
  expect(sections[5].blocks.join("\n").match(/^- .+/gm)?.length).toBeLessThanOrEqual(3);
  expect(markdown).not.toMatch(/roteiro inicial|em breve|exegese concluída/i);
  expect(markdown).toMatch(/^> /m);
 }
});
