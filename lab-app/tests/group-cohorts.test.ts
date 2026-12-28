// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot,type Root} from "react-dom/client";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {GroupCohorts} from "../src/components/GroupCohorts";
import {listCohortRecords,parseCohortRecords} from "../src/features/cohort-list";
import type {WorkspaceGroup} from "../src/features/reading-community";
import type {GroupDashboard} from "../src/features/group-dashboard";

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{rpc}}));

const group:WorkspaceGroup={id:"g",name:"Grupo de teste",church:null,kind:"family",role:"Líder",is_member:true,
 can_invite:true,can_manage:true,member_count:21,formed:true,week:37};
const fixture={
 id:"c1",gc_id:"g",title:"Ciclo registrado",plan_id:"historica-2027-v1",opened_at:"2026-12-25T12:00:00Z",closed_at:null,outcome:null,
 totals:{enrolled:3,active:1,completed:1,not_completed:1},
 mine:{cohort_id:"c1",reader_id:"id-privado-proprio",participation:"left_cohort",completed_stages:4,cohort_xp:40},
 roster:[{reader_id:"id-privado-terceiro",name:"Nome confidencial",participation:"active"}],
};
const report:GroupDashboard={name:group.name,hierarchy:{},participants:[],official:false,
 day:12,week:38,month:25,previous_week:30,previous_month:27,member_count:22,active:5,inactive:17,consistency:1,members:[],trend:[]};

let host:HTMLDivElement,root:Root;
beforeEach(()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 host=document.createElement("div");document.body.append(host);root=createRoot(host);
 rpc.mockResolvedValue({data:[],error:null});
});
afterEach(async()=>{
 await act(()=>root.unmount());host.remove();rpc.mockReset();vi.unstubAllGlobals();
});
async function render(value:WorkspaceGroup=group,stats?:GroupDashboard){
 await act(()=>root.render(createElement(GroupCohorts,{group:value,report:stats})));
}
const button=(name:string)=>Array.from(host.querySelectorAll("button")).find(b=>b.textContent?.trim()===name)!;
const click=async (name:string)=>act(async()=>button(name).click());
const metric=(title:string,metricName:string)=>{
 const section=Array.from(host.querySelectorAll("section,article")).find(e=>e.querySelector("h2,h3")?.textContent?.trim()===title);
 return Array.from(section?.querySelectorAll("dt")??[]).find(e=>e.textContent===metricName)?.nextElementSibling?.textContent;
};

it("consults existing registered cycles only on demand, keeps group counts separate and discards rosters",async()=>{
 await render(group,report);
 expect(rpc.mock.calls).toEqual([["lab_reading_cohort_management_list",{p_gc_id:"g"}]]);
 expect(button("Criar turma de leitura")).toBeTruthy();
 expect(button("Criar turma (rascunho)")).toBeUndefined();
 expect(host.textContent).toContain("Guia da liderança e regras das turmas");
 expect(host.textContent).toContain("não confirma que a leitura competitiva esteja liberada");
 expect(metric("Acompanhamento do grupo","Pessoas no grupo")).toBe("22");
 expect(metric("Acompanhamento do grupo","Leitura em 7 dias")).toBe("38%");
 rpc.mockResolvedValueOnce({data:[fixture],error:null});
 await click("Consultar turmas registradas");
 expect(rpc.mock.calls).toEqual([["lab_reading_cohort_management_list",{p_gc_id:"g"}],["lab_reading_cohort_list",{p_gc_id:"g"}]]);
 expect(metric("Ciclo registrado","Inscritos")).toBe("3");
 expect(metric("Ciclo registrado","Com status ativo")).toBe("1");
 expect(metric("Ciclo registrado","Concluíram")).toBe("1");
 expect(host.textContent).toContain("Saída da turma");
 expect(host.textContent).toContain("40 XP desta turma");
 expect(host.textContent).not.toContain("Nome confidencial");
 expect(host.innerHTML).not.toContain("id-privado");
 expect(host.textContent).toContain("Sem encerramento registrado");
 expect(host.querySelector('a[href="/guia-do-lider"]')).not.toBeNull();
 rpc.mockResolvedValueOnce({data:[{...fixture,closed_at:"2026-12-26T13:00:00Z",outcome:"ended_early"}],error:null});
 await click("Atualizar registros");
 expect(host.textContent).toContain("Encerrada antes da conclusão em 26/12/2026");
 expect(host.textContent).not.toContain("Sem encerramento registrado");
});

it("supports participants without fake numbers or leadership actions, and hides the section for nonmembers",async()=>{
 await render({...group,role:"Participante",can_invite:false,can_manage:false,week:null});
 expect(button("Criar turma (rascunho)")).toBeUndefined();
 expect(host.textContent).not.toContain("Leitura em 7 dias");
 expect(rpc).toHaveBeenCalledTimes(1);
 expect(button("Criar turma de leitura")).toBeUndefined();
 rpc.mockResolvedValueOnce({data:[{...fixture,mine:null}],error:null});
 await click("Consultar turmas registradas");
 expect(host.textContent).toContain("Você não tem inscrição registrada");
 expect(host.textContent).not.toContain("Nome confidencial");
 expect(rpc).toHaveBeenCalledTimes(2);
 await render({...group,is_member:false});
 expect(host.textContent).toBe("");
 expect(rpc).toHaveBeenCalledTimes(2);
});

it("distinguishes unsupported read, no permission, malformed data, network failure and zero registered cohorts",async()=>{
 await render(group);
 for(const [answer,message] of [
  [{data:null,error:{code:"PGRST202"}},"Consulta de turmas indisponível neste ambiente."],
  [{data:null,error:{code:"42883"}},"Consulta de turmas indisponível neste ambiente."],
  [{data:null,error:{code:"42501"}},"Você não tem acesso aos registros deste grupo."],
  [{data:null,error:null},"Não foi possível confirmar os registros."],
  [{data:[{...fixture,gc_id:"outro-grupo"}],error:null},"Não foi possível confirmar os registros."],
  [{data:null,error:{code:"503"}},"Não foi possível confirmar os registros."],
  [{data:[],error:null},"Nenhuma turma registrada neste grupo."],
 ] as const){
  rpc.mockResolvedValueOnce(answer);
  await click(button("Consultar turmas registradas")?"Consultar turmas registradas":"Atualizar registros");
  expect(host.textContent).toContain(message);
  expect(host.textContent).not.toContain("Ciclo registrado");
  expect(button("Criar turma de leitura")).toBeTruthy();
 }
 rpc.mockRejectedValueOnce(Error("network failure"));
 await click("Atualizar registros");
 expect(host.textContent).toContain("Não foi possível confirmar os registros.");
});

it("does not expose a pending prior group's records when switching groups",async()=>{
 await render(group);
 let resolve!:(data:unknown)=>void;
 rpc.mockImplementationOnce(()=>new Promise(r=>{resolve=r}));
 await click("Consultar turmas registradas");
 expect(host.textContent).toContain("Consultando registros");
 await render({...group,id:"g2"});
 await act(async()=>{resolve({data:[fixture],error:null})});
 expect(host.textContent).not.toContain("Ciclo registrado");
 expect(button("Consultar turmas registradas")).toBeTruthy();
 expect(rpc).toHaveBeenCalledTimes(3);
});

it("validates totals, closed outcome and scope and retains only public collective fields",async()=>{
 const records=parseCohortRecords([fixture],"g")!;
 expect(records[0]).toEqual({id:"c1",title:"Ciclo registrado",opened_at:fixture.opened_at,closed_at:null,outcome:null,
  totals:fixture.totals,mine:{participation:"left_cohort",completed_stages:4,cohort_xp:40}});
 for(const row of [
  {...fixture,gc_id:"x"},{...fixture,plan_id:"unknown"},{...fixture,totals:{...fixture.totals,enrolled:2}},
  {...fixture,totals:{...fixture.totals,active:-1}},{...fixture,closed_at:"2026-12-20",outcome:"completed"},
  {...fixture,mine:{...fixture.mine,cohort_id:"x"}},{...fixture,mine:{...fixture.mine,participation:"constructor"}},
  {...fixture,mine:{...fixture.mine,completed_stages:366}},
 ])expect(parseCohortRecords([row],"g")).toBeNull();
 expect(parseCohortRecords([fixture,fixture],"g")).toBeNull();
 expect(parseCohortRecords([fixture,{...fixture,id:"managed",management_mode:"administrative"}],"g")).toEqual(records);
 rpc.mockResolvedValueOnce({data:[fixture],error:null});
 expect(await listCohortRecords("g")).toEqual({kind:"available",records});
});
