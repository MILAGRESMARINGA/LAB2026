// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {captureCupInvite,currentCupInvite} from "../src/features/cup";
import {readingCommunity} from "../src/features/reading-community";
import {ChurchRanking,ReadingGroups,ReadingInvite} from "../src/components/ReadingGroups";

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
  {id:"lead",name:"GC um",church:"Minha Igreja",role:"Colíder",can_invite:true},
  {id:"member",name:"Família",church:null,role:"Participante",can_invite:false},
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
  if(action==="group_board")return {name:"GC O Caminho",total:2,entries:[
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
 expect(rpc).toHaveBeenCalledWith("group_board",{group:"caminho",period:"week",page:0});
 expect(element.textContent).toContain("Leitor líder");
 expect(element.textContent).toContain("120 pontos");
 await click("Voltar");
 expect(element.querySelector('button[aria-pressed="true"]')?.textContent).toBe("Esta semana");
 expect(element.textContent).not.toContain("Leitor líder");
});
