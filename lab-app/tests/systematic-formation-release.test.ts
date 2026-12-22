import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {CHRISTIAN_FORMATION} from "../src/domain/christian-formation";
import {lessonSections} from "../src/domain/discipleship-lessons";
import {SYSTEMATIC_THEOLOGY_LESSONS} from "../src/domain/systematic-theology-lessons";
import {FormationLessonText} from "../src/components/FormationLessonText";

it("inclui cada encontro de Teologia Sistemática com seis seções e quatro perguntas",()=>{
 const track=CHRISTIAN_FORMATION.find(t=>t.id==="teologia")!;
 expect(Object.keys(SYSTEMATIC_THEOLOGY_LESSONS)).toEqual(track.lessons.map(l=>l.id));
 for(const [i,lesson] of track.lessons.entries()){
  const markdown=SYSTEMATIC_THEOLOGY_LESSONS[lesson.id];
  const sections=lessonSections(markdown);
  const words=markdown.trim().split(/\s+/).length;
  expect(words).toBeGreaterThanOrEqual(800);
  expect(words).toBeLessThanOrEqual(1200);
  expect(sections.map(s=>s.heading.slice(0,2))).toEqual(["1.","2.","3.","4.","5.","6."]);
  expect(sections[4].blocks.join("\n").match(/^\d+\. /gm)).toHaveLength(4);
  expect(sections[5].blocks.join("\n").match(/^- /gm)?.length).toBeGreaterThanOrEqual(2);
  expect(renderToStaticMarkup(createElement(FormationLessonText,{markdown,position:i+1,total:track.lessons.length}))).toContain("Aprofundamento bíblico e exegético");
 }
});
