// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot,type Root} from "react-dom/client";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {ManagedCohortReader} from "../src/components/ManagedCohortReader";
import {parseCohortReply} from "../src/features/cohort-reader";
import {historicalChapters,historicalPlan} from "../src/domain/historical-plan";
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{rpc}}));
vi.mock("../src/components/BibleReader",()=>({BibleReader:({chapterId,onOpen,onConfirm}:any)=>createElement("div",{},
 createElement("button",{onClick:()=>void onOpen(chapterId)},"Abrir capítulo"),
 createElement("button",{onClick:onConfirm},"Concluir capítulo"))}));
const id="turma",chapter=historicalChapters(historicalPlan[0])[0];
const enrollment={cohort_id:id,stage_number:1,completed_stages:0,cohort_xp:0,participation:"active"};
const snapshot={code:"ready",enrollment,next_chapter_id:chapter.id,remaining_lives:3,eligible_at:null};
let host:HTMLDivElement,root:Root;
beforeEach(()=>{vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);host=document.createElement("div");document.body.append(host);root=createRoot(host)});
afterEach(async()=>{await act(()=>root.unmount());host.remove();rpc.mockReset();vi.unstubAllGlobals()});
const answer=(data:unknown)=>({data,error:null});
async function render(){await act(async()=>root.render(createElement(ManagedCohortReader,{cohortId:id,startsOn:"2027-01-01"})))}
async function click(label:string){const b=[...host.querySelectorAll("button")].find(b=>b.textContent?.trim()===label);expect(b,label).toBeTruthy();await act(async()=>b!.click())}
it("does not query the competition until the approved reader opens it; respects server release gate",async()=>{
 rpc.mockResolvedValue(answer({code:"reader_disabled"}));await render();
 expect(rpc).not.toHaveBeenCalled();
 await click("Acessar leitura da turma");
 expect(host.textContent).toContain("ainda não foi liberada");
 expect(rpc.mock.calls).toEqual([["lab_reading_cohort_reader_state",{p_cohort_id:id}]]);
 expect(host.textContent).not.toContain("Começar no Dia 1");
});
it("starts with consent, records opening and confirmation on the server, and refreshes canonical XP",async()=>{
 let current:unknown={code:"enrollment_required"};
 rpc.mockImplementation(async(name,args)=>{
  expect(args.p_cohort_id).toBe(id);
  if(name==="lab_reading_cohort_reader_state")return answer(current);
  if(name==="lab_reading_cohort_join"){current=snapshot;return answer({code:"enrolled",enrollment})}
  if(name==="lab_reading_cohort_begin_chapter"){expect(args).toMatchObject({p_stage:1,p_chapter_id:chapter.id});return answer({code:"reading_open",enrollment})}
  if(name==="lab_reading_cohort_confirm_chapter"){expect(args).toMatchObject({p_stage:1,p_chapter_id:chapter.id});const updated={...enrollment,completed_stages:1,cohort_xp:70};current={code:"stage_wait",enrollment:updated,eligible_at:"2027-01-02T12:00:00Z"};return answer({code:"confirmed",enrollment:updated,earned_cohort_xp:70})}
  throw Error(name);
 });
 const event=vi.fn();window.addEventListener("labgame:account-xp-changed",event);
 try{
  await render();await click("Acessar leitura da turma");await click("Começar no Dia 1");
  expect(host.textContent).toContain("3/3");
  await click("Ler "+chapter.book+" "+chapter.chapter);await click("Abrir capítulo");await click("Concluir capítulo");
  expect(host.textContent).toContain("+70 XP na turma");expect(host.textContent).toContain("1/365");expect(host.textContent).toContain("Próxima liberação");
  expect(event).toHaveBeenCalledTimes(1);
 }finally{window.removeEventListener("labgame:account-xp-changed",event)}
});
it("rejects inconsistent server records, foreign cohort, and unassigned chapter",()=>{
 expect(()=>parseCohortReply({...snapshot,enrollment:{...enrollment,cohort_id:"elsewhere"}},id)).toThrow();
 expect(()=>parseCohortReply({...snapshot,next_chapter_id:"66:22"},id)).toThrow();
 expect(()=>parseCohortReply({...snapshot,remaining_lives:4},id)).toThrow();
 expect(()=>parseCohortReply({...snapshot,enrollment:{...enrollment,cohort_xp:-2}},id)).toThrow();
});
it("does not start a second journey or cancel personal history on a server denial",async()=>{
 rpc.mockResolvedValueOnce(answer({code:"enrollment_required"})).mockResolvedValueOnce(answer({code:"individual_journey_active"}));
 await render();await click("Acessar leitura da turma");await click("Começar no Dia 1");
 expect(host.textContent).toContain("jornada individual ativa");
 expect(rpc.mock.calls.map(c=>c[0])).toEqual(["lab_reading_cohort_reader_state","lab_reading_cohort_join"]);
});
