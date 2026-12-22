// @vitest-environment jsdom
import {act,createElement,type ReactNode} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {ReadingGroups} from "../src/components/ReadingGroups";
import type {WorkspaceGroup} from "../src/features/reading-community";

const mocks=vi.hoisted(()=>({enabled:true,rpc:vi.fn(),community:vi.fn()}));
vi.mock("../src/features/historical-cohort-preview",()=>({get historicalCohortUiEnabled(){return mocks.enabled},cohortRpc:mocks.rpc}));
vi.mock("../src/features/reading-community",()=>({readingCommunity:mocks.community}));
vi.mock("../src/lib/supabase",()=>({supabase:null}));
vi.mock("../src/components/GroupReaders",()=>({GroupPushControl:()=>null,GroupReaders:()=>null}));
vi.mock("../src/components/GroupDiscovery",()=>({PersonalInvites:()=>null}));
vi.mock("../src/components/GroupLeaderDashboard",()=>({
 GroupStatus:()=>null,GroupLeaderDashboard:({group,cohortActions}:{group:WorkspaceGroup;cohortActions?:ReactNode})=>createElement("section",null,createElement("h1",null,group.name),cohortActions),
}));

const group=(kind:WorkspaceGroup["kind"],role:WorkspaceGroup["role"]="Líder",is_member=true,can_invite=true):WorkspaceGroup=>({
 id:"grupo-"+kind,name:"Grupo "+kind,kind,role,is_member,can_invite,can_manage:true,
 church:kind==="church"?"Igreja de teste":null,member_count:3,formed:true,week:null,
});
let host:HTMLDivElement,root:ReturnType<typeof createRoot>;
beforeEach(()=>{
 mocks.enabled=true;
 mocks.rpc.mockReset();mocks.community.mockReset();
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);vi.stubGlobal("scrollTo",vi.fn());
 host=document.createElement("div");document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals()});
const button=(label:string)=>Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(b=>b.textContent?.trim()===label);
async function click(btn:HTMLButtonElement|undefined){
 expect(btn,host.textContent??"").toBeDefined();
 await act(async()=>{btn!.click(); await vi.dynamicImportSettled()});
}
async function formInput(){
 const find=()=>host.querySelector<HTMLInputElement>("label input");
 for(let i=0;i<40&&!find();i++)await act(async()=>{await new Promise(done=>setTimeout(done,12))});
 const input=find();
 expect(input,host.textContent??"").not.toBeNull();
 return input!;
}
async function render(items:WorkspaceGroup[]){
 mocks.community.mockResolvedValue({groups:items,church:null});
 await act(async()=>root.render(createElement(ReadingGroups,{revision:0,joined:false,onChanged:vi.fn(),onRead:vi.fn(),onLeave:vi.fn()})));
}
async function open(g:WorkspaceGroup){
 await render([g]);
 await click(host.querySelector<HTMLButtonElement>(`button[aria-label="${g.name}"]`)??undefined);
}

describe("Criar turma pelo detalhe dos Grupos",()=>{
 it.each([["church","Líder"],["independent","Líder"],["family","Líder"],["church","Colíder"]] as const)(
  "mostra ação no grupo %s para %s, sem escrever antes de confirmar",async(kind,role)=>{
   const g=group(kind,role);
   mocks.rpc.mockImplementation(async(action:string)=>{
    if(action==="list")return [];
    if(action==="create")return {id:"turma-criada",title:"Primeira turma"};
    throw Error("RPC inesperado: "+action);
   });
   await open(g);
   expect(mocks.rpc).not.toHaveBeenCalled();
   await click(button("Criar turma"));
   const input=await formInput();
   expect(input?.closest("label")?.textContent).toContain("Nome da turma");
   expect(button("Criar turma")?.disabled).toBe(true);
   expect(mocks.rpc.mock.calls.every(([action])=>action==="list")).toBe(true);
   await act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"Primeira turma");
    input!.dispatchEvent(new Event("input",{bubbles:true}));
   });
   await click(button("Criar turma"));
   expect(mocks.rpc.mock.calls.filter(([action])=>action!=="list"))
    .toEqual([["create",{p_gc_id:g.id,p_title:"Primeira turma"}]]);
   expect(host.textContent).toContain("Turma criada: Primeira turma");
  },
 );
 it.each([
  ["Participante",true,false],
  ["Gestão",true,false],
  ["Gestão",false,true],
  ["Líder",false,true],
 ] as const)("não mostra criação para %s, membro=%s, convites=%s",async(role,member,invite)=>{
  await open(group("church",role,member,invite));
  expect(button("Criar turma")).toBeUndefined();
  expect(mocks.rpc).not.toHaveBeenCalled();
 });
 it("sem flag de interface não oferece ação, ainda que seja líder",async()=>{
  mocks.enabled=false;
  await open(group("independent"));
  expect(button("Criar turma")).toBeUndefined();
  expect(button("Turmas de leitura (homologação)")).toBeUndefined();
  expect(mocks.rpc).not.toHaveBeenCalled();
 });
 it.each(["db-off","pilot-denied"])("não anuncia sucesso quando o servidor bloqueia a criação (%s)",async(block)=>{
  const g=group("independent");
  mocks.rpc.mockImplementation(async(action:string)=>{
   if(action==="list")return [];
   if(block==="db-off")return {code:"reader_disabled"};
   throw Error("As turmas deste grupo ainda não estão liberadas no piloto.");
  });
  await open(g);
  await click(button("Criar turma"));
  const input=await formInput();
  await act(async()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"Tentativa negada");
   input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await click(button("Criar turma"));
  expect(host.textContent).not.toContain("Turma criada:");
  expect(host.querySelector('[role="alert"]')?.textContent).toMatch(block==="db-off"?/não estão liberadas neste ambiente/i:/não estão liberadas no piloto/i);
 });
 it("um grupo que não pertence ao usuário não aparece na navegação",async()=>{
  await render([]);
  expect(host.querySelector('button[aria-label^="Grupo "]')).toBeNull();
  expect(button("Criar turma")).toBeUndefined();
  expect(mocks.rpc).not.toHaveBeenCalled();
 });
});
