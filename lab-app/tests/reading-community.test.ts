// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {captureCupInvite,currentCupInvite} from "../src/features/cup";
import {readingCommunity} from "../src/features/reading-community";
import {ChurchRanking,ReadingGroups,ReadingInvite,ReadingRankings} from "../src/components/ReadingGroups";

vi.mock("../src/features/reading-community",()=>({readingCommunity:vi.fn()}));
const rpc=vi.mocked(readingCommunity);
const token="1678b876-4b08-49d0-9490-48a125bcf472";
let root:ReturnType<typeof createRoot>;
let element:HTMLDivElement;

const click=async(label:string)=>{
 const button=[...element.querySelectorAll("button")].find(item=>item.textContent?.trim()===label);
 expect(button,label).toBeDefined();
 await act(async()=>button?.click());
};

beforeEach(()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 rpc.mockReset();
 history.replaceState(null,"","/");
 sessionStorage.clear();
 localStorage.clear();
 element=document.body.appendChild(document.createElement("div"));
 root=createRoot(element);
});
afterEach(async()=>{
 await act(async()=>root.unmount());
 element.remove();
});

it("mantém o convite depois do cadastro ou de adiar e só entra após aceitar",async()=>{
 history.replaceState(null,"","/?tab=ranking#convite="+token);
 captureCupInvite();
 expect(location.search).toBe("?tab=groups");
 expect(location.hash).toBe("");
 sessionStorage.clear();
 expect(currentCupInvite()).toBe(token);
 rpc.mockResolvedValueOnce({name:"GC Esperança",church:"Minha Igreja"})
  .mockResolvedValueOnce({name:"GC Esperança",joined:true});
 const joined=vi.fn();
 await act(async()=>root.render(createElement(ReadingInvite,{onJoin:joined})));
 await click("Agora não");
 expect(currentCupInvite()).toBe(token);
 expect(rpc).toHaveBeenCalledTimes(1);
 await click("Responder ao convite");
 await click("Aceitar convite");
 expect(rpc).toHaveBeenCalledWith("accept",{token});
 expect(joined).toHaveBeenCalledOnce();
 expect(currentCupInvite()).toBeNull();
});

it("encerra convite recusado e mantém o próximo disponível",async()=>{
 const older="a678b876-4b08-49d0-9490-48a125bcf472";
 history.replaceState(null,"","/#convite="+older);
 captureCupInvite();
 history.replaceState(null,"","/#convite="+token);
 captureCupInvite();
 rpc.mockResolvedValueOnce({name:"Grupo novo"}).mockResolvedValueOnce({dismissed:true}).mockResolvedValueOnce({name:"Outro grupo"});
 const joined=vi.fn();
 await act(async()=>root.render(createElement(ReadingInvite,{onJoin:joined})));
 await click("Recusar convite");
 expect(joined).not.toHaveBeenCalled();
 expect(currentCupInvite()).toBe(older);
 expect(element.textContent).toContain("Outro grupo");
});

it("mostra apenas o placar dos grupos da igreja",async()=>{
 rpc.mockResolvedValue({church:"Minha Igreja",total:2,entries:[
  {name:"GC Caminho",place:1,points:120,days:1,mine:true},
  {name:"PG Local",place:2,points:100,days:1,mine:false},
 ]});
 await act(async()=>root.render(createElement(ChurchRanking,{onGroups:vi.fn()})));
 expect(element.textContent).toContain("Ranking da igreja");
 expect(element.textContent).toContain("GC Caminho");
 expect(element.textContent).toContain("PG Local");
 expect(element.textContent).not.toContain("Copa das igrejas");
 await click("Esta semana");
 expect(rpc).toHaveBeenCalledWith("board",{period:"week",page:0});
});

it("oferece convites e pedidos ao colíder e mantém o leitor sem esse comando",async()=>{
 rpc.mockResolvedValue([
  {id:"lead",name:"GC um",church:"Minha Igreja",role:"Colíder",can_invite:true,can_manage:true,is_member:true},
  {id:"member",name:"Família",church:null,role:"Participante",can_invite:false,can_manage:false,is_member:true},
 ]);
 const onManage=vi.fn();
 await act(async()=>root.render(createElement(ReadingGroups,{revision:0,joined:false,onCreate:vi.fn(),
  onChurch:vi.fn(),onLeave:async()=>{},onManage})));
 expect(element.querySelector('[data-leader="true"]')?.textContent).toContain("Colíder");
 expect(element.querySelector('[data-leader="false"]')?.textContent).not.toContain("Convidar");
 await click("Convidar e ver pedidos");
 expect(onManage).toHaveBeenCalledWith("lead");
});

it("abre apenas a própria equipe e mantém o período ao voltar",async()=>{
 rpc.mockImplementation(async action=>{
  if(action==="performance_group_board")return {name:"GC O Caminho",total:2,entries:[
   {name:"Leitor líder",place:1,points:120,days:1,mine:false},
   {name:"Leitora do grupo",place:2,points:100,days:1,mine:true},
  ]};
  return {church:"Minha Igreja",total:2,my_group_id:"caminho",mine:{name:"GC O Caminho",place:1,points:220,days:2,mine:true},
   entries:[{name:"GC O Caminho",place:1,points:220,days:2,mine:true},{name:"Outro grupo",place:2,points:120,days:1,mine:false}]};
 });
 await act(async()=>root.render(createElement(ChurchRanking,{onGroups:vi.fn()})));
 expect([...element.querySelectorAll("button")].some(button=>button.textContent?.includes("Outro grupo"))).toBe(false);
 expect(element.textContent).not.toContain("Leitor líder");
 await click("Esta semana");
 await click("GC O CaminhoVer classificação do grupo");
 expect(rpc).toHaveBeenCalledWith("performance_group_board",{group:"caminho",period:"week",page:0});
 expect(element.textContent).toContain("Leitor líder");
 expect(element.textContent).toContain("120 pontos");
 await click("Voltar");
 expect(element.querySelector('button[aria-pressed="true"]')?.textContent).toBe("Esta semana");
 expect(element.textContent).not.toContain("Leitor líder");
});

it("lista grupos da igreja e independentes no ranking e abre o independente",async()=>{
 rpc.mockImplementation(async(action,data)=>{
  if(action==="my_groups")return [
   {id:"gc",name:"GC O Caminho",church:"Igreja local",is_member:true},
   {id:"familia",name:"Família",church:null,is_member:true},
   {id:"managed",name:"GC sob gestão",church:"Igreja local",is_member:false,can_manage:true},
  ];
  expect(action).toBe("performance_group_board");
  expect(data?.group).toBe("familia");
  return {name:"Família",total:1,entries:[{name:"Leitora",place:1,points:120,days:1,mine:false}]};
 });
 await act(async()=>root.render(createElement(ReadingRankings,{onGroups:vi.fn()})));
 expect(element.textContent).toContain("GC O Caminho");
 expect(element.textContent).not.toContain("GC sob gestão");
 await click("FamíliaGrupo independente");
 expect(element.textContent).toContain("Leitora");
 await click("Voltar");
 expect(element.textContent).toContain("GC O Caminho");
});

it("oculta o painel para leitor comum e separa gestão de acesso ao placar",async()=>{
 const props={revision:0,joined:false,onCreate:vi.fn(),onChurch:vi.fn(),onLeave:async()=>{},onManage:vi.fn()};
 const reader={id:"member",name:"Família",church:null,role:"Participante",can_invite:false,can_manage:false,is_member:true};
 rpc.mockResolvedValueOnce([reader]);
 await act(async()=>root.render(createElement(ReadingGroups,props)));
 expect(element.textContent).not.toContain("Painel de liderança");
 rpc.mockResolvedValueOnce([reader,{id:"manager",name:"GC sob gestão",church:"Igreja local",role:"Gestão",can_invite:false,can_manage:true,is_member:false}]);
 await act(async()=>root.render(createElement(ReadingGroups,{...props,revision:1})));
 const panel=element.querySelector('[aria-label="Painel de liderança"]');
 expect(panel).toBeNull();
 const managed=[...element.querySelectorAll("article")].find(row=>row.textContent?.includes("GC sob gestão"));
 expect(managed?.textContent).not.toContain("Ver classificação do grupo");
 expect(managed?.textContent).not.toContain("Abrir Painel do Líder");
 await click("Gerenciar grupo");
 expect(props.onManage).toHaveBeenCalledWith("manager");
});

it("abre o desempenho de um leitor e mantém o período ao voltar ao grupo",async()=>{
 const preview={
  name:"Família",group:"Família",mine:false,score:120,days:1,xp:2500,studies:2,videos:3,
  duels:3,wins:2,losses:1,best:12,lives:2,bibles:1,galardoes:1,achievements:1,awards:["Coroa da Jornada"],
 };
 rpc.mockImplementation(async action=>{
  if(action==="my_groups")return [{id:"family",name:"Família",church:null,is_member:true}];
  if(action==="reader_performance")return {...preview,name:"Leitora do grupo"};
  return {name:"Família",total:2,can_hide:false,hidden:false,entries:[
   {reader:"r1",name:"Leitora do grupo",mine:false,leader:false,points:120,days:1,place:1,can_view:true},
   {reader:"r2",name:"Leitora reservada",mine:false,leader:false,points:null,days:null,place:null,can_view:false},
  ]};
 });
 await act(async()=>root.render(createElement(ReadingRankings,{onGroups:vi.fn()})));
 await click("FamíliaGrupo independente");
 await click("Esta semana");
 expect(element.textContent).toContain("Leitora reservada");
 expect(element.querySelector('button[aria-label="Ver desempenho de Leitora reservada"]')).toBeNull();
 const opener=element.querySelector<HTMLButtonElement>('button[aria-label="Ver desempenho de Leitora do grupo"]');
 await act(async()=>opener?.click());
 expect(rpc).toHaveBeenCalledWith("reader_performance",{reader:"r1",group:"family",period:"week"});
 expect(element.textContent).toContain("Prata");
 expect(element.textContent).toContain("Coroa da Jornada");
 expect(element.textContent).toContain("Duelos concluídos");
 await click("Voltar");
 expect(element.querySelector('button[aria-pressed="true"]')?.textContent).toBe("Esta semana");
});
