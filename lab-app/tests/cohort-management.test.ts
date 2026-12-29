// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot,type Root} from "react-dom/client";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {ManagedCohorts} from "../src/components/ManagedCohorts";
import {listManagedCohorts,parseManagedCohort} from "../src/features/cohort-management";

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{rpc}}));
const now="2026-12-26T12:00:00Z";
const pending={status:"pending",requested_at:now,decided_at:null};
const approved={...pending,status:"approved",decided_at:now};
const totals={pending:0,approved:0,declined:0,left_gc:0,cancelled:0};
const base={id:"turma-1",gc_id:"gc",title:"Turma 2027",starts_on:"2027-01-01",created_at:now,
 closed_at:null,status:"scheduled",close_reason:null,mine:null,totals,requests:[]};
const reader={...pending,reader_id:"reader-1",name:"Leitora"};
let host:HTMLDivElement,root:Root;
beforeEach(()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 host=document.createElement("div");document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(()=>root.unmount());host.remove();rpc.mockReset();vi.unstubAllGlobals()});
const answer=(data:unknown)=>({data,error:null});
async function render(leader:boolean){await act(async()=>root.render(createElement(ManagedCohorts,{groupId:"gc",groupName:"Grupo de teste",leader})))}
const button=(name:string)=>[...host.querySelectorAll("button")].find(b=>b.textContent?.trim()===name)!;
async function click(name:string){const b=button(name);expect(b,name).toBeTruthy();await act(async()=>b.click())}
async function value(input:HTMLInputElement,text:string){
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,text);input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}))})
}

it("loads automatically, creates a real dated cohort using the idempotency key and confirms only the server record",async()=>{
 let rows:unknown[]=[];
 rpc.mockImplementation(async(rpcName,args)=>{
  if(rpcName==="lab_reading_cohort_management_list")return answer(rows);
  if(rpcName==="lab_reading_cohort_management_create"){
   expect(args).toMatchObject({p_gc_id:"gc",p_title:"Turma 2027",p_starts_on:"2027-01-01"});
   expect(args.p_request_id).toMatch(/^[a-f0-9-]{36}$/i);
   rows=[base];return answer(base);
  }
  throw Error(rpcName);
 });
 await render(true);
 expect(host.textContent).toContain("Nenhuma turma registrada");
 await click("Criar turma de leitura");
 await value(host.querySelector('input:not([type="date"])')!,"Turma 2027");
 await value(host.querySelector('input[type="date"]')!,"2027-01-01");
 expect(button("Criar turma").disabled).toBe(false);
 await act(async()=>host.querySelector("form")!.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
 expect(host.textContent).toContain("Turma criada e registrada.");
 expect(host.textContent).toContain("Turma 2027");
 expect(rpc.mock.calls.map(c=>c[0])).toEqual(["lab_reading_cohort_management_list","lab_reading_cohort_management_create","lab_reading_cohort_management_list"]);
});

it("lets a member request their own inscription without ever disclosing a leadership roster",async()=>{
 let row={...base,requests:[reader],totals:{...totals,pending:1}};
 rpc.mockImplementation(async(name,args)=>{
  if(name==="lab_reading_cohort_management_list")return answer([row]);
  if(name==="lab_reading_cohort_management_request"){
   expect(args).toEqual({p_cohort_id:base.id});
   row={...row,mine:pending as any};return answer(pending);
  }
  throw Error(name);
 });
 await render(false);
 expect(host.textContent).not.toContain("Criar turma de leitura");
 await act(async()=>host.querySelector<HTMLButtonElement>(".managed-cohort-open")!.click());
 expect(host.textContent).not.toContain("Leitora");
 await click("Solicitar inscrição na turma");
 expect(host.textContent).toContain("Aguardando aprovação");
 expect(button("Solicitar inscrição na turma")).toBeUndefined();
 expect(rpc.mock.calls.map(c=>c[0])).toEqual(["lab_reading_cohort_management_list","lab_reading_cohort_management_request","lab_reading_cohort_management_list"]);
});

it("leader decides a request and confirms closure with no competitive RPC or fake enrollment",async()=>{
 let row:any={...base,requests:[reader],totals:{...totals,pending:1}};
 rpc.mockImplementation(async(name,args)=>{
  switch(name){
   case "lab_reading_cohort_management_list":return answer([row]);
   case "lab_reading_cohort_management_decide":
    expect(args).toEqual({p_cohort_id:base.id,p_reader_id:reader.reader_id,p_approve:true});
    row={...row,requests:[{...reader,...approved}],totals:{...totals,approved:1}};return answer(approved);
   case "lab_reading_cohort_management_close":
    expect(args).toEqual({p_cohort_id:base.id});
    row={...row,status:"closed",closed_at:now,close_reason:"leader"};return answer(row);
   default:throw Error(name);
  }
 });
 await render(true);
 await act(async()=>host.querySelector<HTMLButtonElement>(".managed-cohort-open")!.click());
 expect(host.textContent).toContain("Leitora");
 await click("Aprovar");
 expect(host.textContent).toContain("Inscrição aprovada");
 await click("Encerrar turma");
 expect(rpc.mock.calls.filter(c=>c[0].includes("_close"))).toHaveLength(0);
 await click("Confirmar encerramento");
 expect(host.textContent).toContain("Turma encerrada.");
 expect(button("Encerrar turma")).toBeUndefined();
 expect(rpc.mock.calls.every(c=>c[0].startsWith("lab_reading_cohort_management_"))).toBe(true);
});

it("fails closed if backend unavailable and distinguishes a true empty list",async()=>{
 rpc.mockResolvedValue({data:null,error:{code:"PGRST202"}});
 await render(true);
 expect(host.textContent).toContain("ainda não está instalada");
 expect(button("Criar turma de leitura")).toBeUndefined();
 rpc.mockResolvedValue(answer([]));
 await click("Atualizar turmas");
 expect(button("Criar turma de leitura")).toBeTruthy();
 expect(host.textContent).toContain("Nenhuma turma registrada");
});

it("rejects malformed shape and scope, strips nonmember roster",async()=>{
 expect(parseManagedCohort({...base,gc_id:"other"},"gc",true)).toBeNull();
 expect(parseManagedCohort({...base,starts_on:"2027-02-30"},"gc",true)).toBeNull();
 expect(parseManagedCohort({...base,totals:{...totals,approved:-1}},"gc",true)).toBeNull();
 expect(parseManagedCohort({...base,requests:[reader]},"gc",false)?.requests).toBeNull();
 rpc.mockResolvedValue(answer([base,base]));
 expect(await listManagedCohorts("gc",true)).toEqual({kind:"error"});
});

it("accepts automatic terminal outcomes without making the old roster disappear",()=>{
 for(const reason of ["completed","no_active_readers"]){
  const record=parseManagedCohort({...base,status:"closed",closed_at:now,close_reason:reason},"gc",true);
  expect(record?.close_reason).toBe(reason);
 }
 expect(parseManagedCohort({...base,status:"open",close_reason:"completed"},"gc",true)).toBeNull();
});
