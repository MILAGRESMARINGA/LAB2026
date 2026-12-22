import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {CHRISTIAN_FORMATION} from "../src/domain/christian-formation";
import {lessonSections} from "../src/domain/discipleship-lessons";
import {CHRISTIAN_LIFE_LESSONS} from "../src/domain/christian-life-lessons";
import {SYSTEMATIC_THEOLOGY_LESSONS} from "../src/domain/systematic-theology-lessons";
import {FormationLessonText} from "../src/components/FormationLessonText";

it.each([["teologia",SYSTEMATIC_THEOLOGY_LESSONS],["vida",CHRISTIAN_LIFE_LESSONS]] as const)("inclui todos os encontros de %s com seis seções e quatro perguntas",(id,lessons)=>{
 const track=CHRISTIAN_FORMATION.find(t=>t.id===id)!;
 expect(Object.keys(lessons)).toEqual(track.lessons.map(l=>l.id));
 for(const [i,lesson] of track.lessons.entries()){
  const markdown=lessons[lesson.id];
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
