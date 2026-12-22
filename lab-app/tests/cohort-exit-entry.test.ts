// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {ReadingGroups} from "../src/components/ReadingGroups";
import {cohortRpc} from "../src/features/historical-cohort-preview";
import {readingCommunity} from "../src/features/reading-community";

vi.mock("../src/features/historical-cohort-preview",()=>({historicalCohortUiEnabled:true,cohortRpc:vi.fn()}));
vi.mock("../src/features/reading-community",()=>({readingCommunity:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:null}));
vi.mock("../src/components/GroupReaders",()=>({GroupPushControl:()=>null,GroupReaders:()=>null}));
vi.mock("../src/components/GroupDiscovery",()=>({PersonalInvites:()=>null}));

it("navega por Grupos e sai apenas da turma, com confirmação e sem voltar à turma encerrada",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 vi.stubGlobal("scrollTo",vi.fn());
 const confirm=vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true).mockReturnValueOnce(false);
 vi.stubGlobal("confirm",confirm);
 const onLeaveGroup=vi.fn();
 const changes=vi.fn();
 let enrollment={stage_number:4,completed_stages:3,cohort_xp:60,participation:"active"};
 vi.mocked(readingCommunity).mockResolvedValue({church:"CIA",groups:[{id:"gc",name:"GC O Caminho",church:"CIA",role:"Participante",member_count:2,kind:"church",can_invite:false,is_member:true}]});
 vi.mocked(cohortRpc).mockImplementation(async<T,>(method:string,args:Record<string,string|number>):Promise<T>=>{
  if(method==="list") return [{id:"turma",title:"Primeira turma",opened_at:"2027-01-01T12:00:00Z",closed_at:null,
    mine:enrollment,totals:{enrolled:2,active:enrollment.participation==="active"?2:1,completed:0,not_completed:enrollment.participation==="active"?0:1}}] as T;
  if(method==="reader_state")return {code:enrollment.participation==="active"?"ready":"enrollment_terminal",enrollment} as T;
  if(method==="leave"){
   expect(args).toEqual({p_cohort_id:"turma"});
   enrollment={...enrollment,participation:"left_cohort"};
   return {code:"left_cohort",enrollment} as T;
  }
  throw Error("RPC inesperado: "+method);
 });
 const host=document.createElement("div");
 document.body.append(host);
 const root=createRoot(host);
 const text=()=>host.textContent??"";
 const click=async(label:string)=>{
  const findButton=()=>Array.from(host.querySelectorAll("button")).find(item=>item.textContent?.trim()===label);
  for(let i=0;i<40&&!findButton();i++)await act(async()=>{await new Promise(done=>setTimeout(done,12));});
  const btn=findButton();
  expect(btn,label+": "+text()).toBeDefined();
  await act(async()=>{btn!.click();await vi.dynamicImportSettled();});
 };
 try{
  await act(async()=>root.render(createElement(ReadingGroups,{revision:0,joined:false,onChanged:changes,onRead:vi.fn(),onLeave:onLeaveGroup})));
  const group=host.querySelector<HTMLButtonElement>('button[aria-label="GC O Caminho"]');
  expect(group).toBeTruthy();
  await act(async()=>group!.click());
  await click("Turmas de leitura (homologação)");
  await click("Em leitura · ver minha tentativa");
  await click("Sair da turma");
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("continua no grupo"));
  expect(cohortRpc).not.toHaveBeenCalledWith("leave",expect.anything());
  await click("Sair da turma");
  expect(text()).toContain("Você saiu da turma e continua no grupo");
  expect(text()).toContain("60 XP na turma");
  expect(onLeaveGroup).not.toHaveBeenCalled();
  expect(changes).not.toHaveBeenCalled();
  await click("Voltar");
  expect(text()).toContain("Saiu da turma · ver minha tentativa");
  expect(text()).not.toContain("Entrar no Dia 1");
  await click("Voltar");
  await click("Sair do grupo");
  expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining("não pode ser retomada"));
  expect(onLeaveGroup).not.toHaveBeenCalled();
 }finally{
  await act(async()=>root.unmount());
  host.remove();vi.unstubAllGlobals();
 }
});
