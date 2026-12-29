// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {captureCupInvite,currentCupInvite} from "../src/features/cup";
import {readingCommunity} from "../src/features/reading-community";
import {ChurchRanking,ReadingGroups,ReadingInvite,ReadingRankings} from "../src/components/ReadingGroups";

vi.mock("../src/features/reading-community",()=>({readingCommunity:vi.fn()}));
vi.mock("../src/features/cohort-management",async(importOriginal)=>({...await importOriginal<typeof import("../src/features/cohort-management")>(),listManagedCohorts:vi.fn(async()=>({kind:"available",cohorts:[]}))}));
const rpc=vi.mocked(readingCommunity);
const workspaceProps={revision:0,joined:false,onChanged:vi.fn(),onRead:vi.fn(),onLeave:async()=>{}};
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
 vi.spyOn(window,"scrollTo").mockImplementation(()=>{});
 rpc.mockReset();
 history.replaceState(null,"","/");
 sessionStorage.clear();
 localStorage.clear();
 element=document.body.appendChild(document.createElement("div"));
 root=createRoot(element);
});
afterEach(async()=>{
 await act(async()=>root.unmount());
 vi.restoreAllMocks();
 element.remove();
});

it("mantém o convite depois do cadastro ou de adiar e só pede entrada após confirmação",async()=>{
 history.replaceState(null,"","/?tab=ranking#convite="+token);
 captureCupInvite();
 expect(location.search).toBe("?tab=groups");
 expect(location.hash).toBe("");
 sessionStorage.clear();
 expect(currentCupInvite()).toBe(token);
 rpc.mockResolvedValueOnce({name:"GC Esperança",church:"Minha Igreja"})
  .mockResolvedValueOnce({name:"GC Esperança",joined:false,request_state:"pending"});
 const joined=vi.fn();
 await act(async()=>root.render(createElement(ReadingInvite,{onJoin:joined})));
 await click("Agora não");
 expect(currentCupInvite()).toBe(token);
 expect(rpc).toHaveBeenCalledTimes(1);
 await click("Responder ao convite");
 await click("Solicitar entrada");
 expect(rpc).toHaveBeenCalledWith("request_shared_invite",{token});
 expect(joined).not.toHaveBeenCalled();
 expect(element.textContent).toContain("Aguarde a aprovação da liderança.");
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

it("mostra cada grupo uma vez e libera convites, pedidos e configurações só dentro do grupo liderado",async()=>{
 rpc.mockImplementation(async action=>{
  if(action==="group_report")return {
   name:"GC um",official:false,member_count:3,hierarchy:{},participants:[],members:[],
   trend:[],day:0,week:0,month:0,previous_week:0,previous_month:0,active:0,inactive:3,consistency:0,
  };
  if(["group_roster","discover_inbox","requests"].includes(action))return [];
  return {church:"Minha Igreja",groups:[
   {id:"lead",name:"GC um",kind:"church",role:"Colíder",can_invite:true,is_member:true,member_count:3,formed:true,week:49},
   {id:"member",name:"Família",kind:"family",role:"Participante",can_invite:false,is_member:true,member_count:3,formed:true,week:null},
  ]};
 });
 await act(async()=>root.render(createElement(ReadingGroups,workspaceProps)));
 expect(element.querySelectorAll('ul[aria-label="Meus grupos"]>li')).toHaveLength(2);
 expect(element.querySelectorAll(".group-cohort-shortcut")).toHaveLength(0);
 await act(async()=>element.querySelector<HTMLButtonElement>('button[aria-label="GC um"]')?.click());
 expect(rpc).toHaveBeenCalledWith("group_report",{group:"lead"});
 await click("Participantes");
 expect(element.textContent).toContain("Convidar pelo WhatsApp");
 expect(element.textContent).toContain("Pedidos pendentes");
 await click("Turmas");
 expect(element.querySelector('button[aria-pressed="true"]')?.textContent).toBe("Turmas");
 expect(element.textContent).toContain("Criar turma de leitura");
 expect(element.textContent).not.toContain("Criar turma (rascunho)");
 expect(element.textContent).not.toContain("Acompanhamento do grupo");
 expect(element.textContent).toContain("Guia da liderança e regras das turmas");
 expect(element.textContent).not.toContain("Convidar pelo WhatsApp");
 await click("Participantes");
 expect(element.textContent).toContain("Convidar pelo WhatsApp");
 await act(async()=>element.querySelector<HTMLButtonElement>('button[aria-label="Configurações"]')?.click());
 expect(element.textContent).toContain("Hierarquia opcional");
 expect(element.textContent).not.toContain("Excluir grupo");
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
 expect(element.textContent).not.toContain("120 XP");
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

it("mostra leitura, pontuação e saída discreta para participante, sem gestão",async()=>{
 const reader={id:"member",name:"Família",kind:"family",role:"Participante",can_invite:false,
  is_member:true,member_count:3,formed:true,week:null};
 rpc.mockImplementation(async action=>action==="discover_inbox"?[]:action==="group_roster"?
  [{id:"reader",name:"Lia Costa",role:"Participante",read_today:true,days:3,mine:true,lives:2,xp:120}]:action==="performance_group_board"?
  {name:"Família",total:0,entries:[]}:
  {church:null,groups:[reader]});
 await act(async()=>root.render(createElement(ReadingGroups,workspaceProps)));
 expect(element.textContent).not.toContain("120 XP");
 await act(async()=>element.querySelector<HTMLButtonElement>('button[aria-label="Família"]')?.click());
 expect(element.textContent).toContain("Nenhum integrante neste grupo.");
 await act(async()=>element.querySelector<HTMLDetailsElement>(".group-reader-detail")!.open=true);
 expect(element.textContent).toContain("Lia Costa");
 expect(element.textContent).toContain("120 XP");
 expect(element.textContent).toContain("Vidas do mês2 / 3");
 expect(element.textContent).toContain("Leu hoje");
 expect(element.textContent).toContain("Sair do grupo");
 expect(element.textContent).not.toContain("Configurações");
 expect(element.textContent).not.toContain("Convidar");
 const cohorts=element.querySelector<HTMLDetailsElement>(".group-cohort-participant");
 expect(cohorts?.open).toBe(false);
 expect(cohorts?.querySelector("summary")?.textContent).toBe("Turmas e acompanhamento do grupo");
 await act(()=>{cohorts!.open=true});
 expect(cohorts?.textContent).toContain("Consultar turmas registradas");
 expect(cohorts?.textContent).not.toContain("Criar turma (rascunho)");
 expect(cohorts?.textContent).not.toContain("Criar turma de leitura");
 await click("Ir para a leitura");
 expect(workspaceProps.onRead).toHaveBeenCalledOnce();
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
