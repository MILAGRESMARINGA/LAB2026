// @vitest-environment jsdom
import {act} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {eligibleStudyChecks} from "../src/features/study-reading-history";
import {CHAPTERS} from "../src/domain/canon";
import {StudyReadingSelection} from "../src/components/StudyReadingSelection";

const {loadHistory}=vi.hoisted(()=>({loadHistory:vi.fn()}));
vi.mock("../src/features/study-reading-history",async importOriginal=>{
 const original=await importOriginal<typeof import("../src/features/study-reading-history")>();
 return {...original,loadStudyReadingHistory:loadHistory};
});

const confirmed=["1:1","1:2","1:3","1:4","1:5","19:1","43:2"];
const host=document.createElement("div");
let root:ReturnType<typeof createRoot>;
const click=(element:HTMLElement)=>act(()=>element.click());

beforeEach(()=>{
 document.body.append(host);
 root=createRoot(host);
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 Object.defineProperties(HTMLDialogElement.prototype,{
  showModal:{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute("open","")}},
  close:{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute("open")}},
 });
 loadHistory.mockResolvedValue({chapters:CHAPTERS.filter(chapter=>confirmed.includes(chapter.id)),v2:[]});
});

afterEach(()=>{
 act(()=>root.unmount());
 host.remove();
 vi.restoreAllMocks();
 vi.unstubAllGlobals();
});

it("opens a study only for the chapters chosen from confirmed history",async()=>{
 await act(async()=>root.render(<StudyReadingSelection signedIn includeV2={false} runId={null} planLength={null} layer={1}/>));
 const checks=[...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
 const choices=checks.map(check=>check.parentElement?.querySelector("strong")?.textContent?.trim());
 expect(choices).toEqual(["Gênesis 1","Gênesis 2","Gênesis 3","Gênesis 4","Gênesis 5","Salmos 1","João 2"]);
 const submit=[...host.querySelectorAll("button")].find(button=>button.textContent?.includes("Abrir estudo da seleção"))!;
 expect(submit.disabled).toBe(true);
 expect(host.querySelector("dialog")).toBeNull();
 click(checks[0]);
 click(checks[6]);
 click(submit);
 const dialog=host.querySelector("dialog")!;
 expect(dialog.open).toBe(true);
 expect([...dialog.querySelectorAll("h3")].map(heading=>heading.textContent)).toEqual(["Gênesis 1","João 2"]);
 expect(dialog.textContent).not.toContain("João 1");
});

it("unlocks only individually confirmed chapters of completed days in the same run",()=>{
 const check=(chapter_id:string,day_number:number,run_id:string)=>({chapter_id,day_number,run_id});
 const eligible=eligibleStudyChecks(
  [check("1:1",1,"classic"),check("1:2",2,"classic"),check("1:3",1,"another")],
  [check("19:1",1,"v2"),check("43:1",1,"older-v2"),check("1:4",2,"v2")],
  [{id:"classic",completed_days:1}],
  [{run_id:"v2",day_number:1}],
 );
 expect(eligible.classic.map(row=>row.chapter_id)).toEqual(["1:1"]);
 expect(eligible.v2.map(row=>row.chapter_id)).toEqual(["19:1"]);
});
