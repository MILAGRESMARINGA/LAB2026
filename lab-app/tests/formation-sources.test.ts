// @vitest-environment jsdom
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {FormationSourceNotes} from "../src/components/FormationSourceNotes";
import {formationSourcesFor} from "../src/domain/formation-sources";

it("links grace-and-faith sources separately as biblical text, theology and bibliography",()=>{
 const sources=formationSourcesFor("salvacao-graca");
 expect(sources.map(s=>s.kind)).toEqual(["Texto bíblico","Texto bíblico","Leitura doutrinária","Comentário teológico"]);
 expect(sources.slice(0,2).map(s=>s.locator)).toEqual(["2:1–10","3:21–28"]);
 const html=renderToStaticMarkup(createElement(FormationSourceNotes,{lessonId:"salvacao-graca"}));
 expect(html).toContain("Fontes deste estudo");
 expect(html).toContain("Claudionor Corrêa de Andrade");
 expect(html).toContain("Karl Barth");
 expect(sources.every(s=>new URL(s.url).protocol==="https:"&&!new URL(s.url).pathname.endsWith(".pdf"))).toBe(true);
 expect(renderToStaticMarkup(createElement(FormationSourceNotes,{lessonId:"orar"}))).toBe("");
});
