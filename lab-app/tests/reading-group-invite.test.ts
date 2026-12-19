// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {CupChurch} from "../src/components/CupChurch";
import {cup} from "../src/features/cup";
import {readingGroupInviteLinks} from "../src/features/reading-group-invite";

vi.mock("../src/features/cup",()=>({cup:vi.fn()}));
vi.mock("../src/components/ReadingGroups",()=>({GroupRequests:()=>null}));

const token="1678b876-4b08-49d0-9490-48a125bcf472";
const group="Fé, Oração & Ação + Família #1";

describe("convites para grupos de leitura",()=>{
 it("compartilha o mesmo link no WhatsApp e no Telegram e preserva caracteres especiais",()=>{
  const links=readingGroupInviteLinks("https://labgame.example",token,group);
  const invite=new URL(links.url);
  expect(invite.searchParams.get("tab")).toBe("groups");
  expect(new URLSearchParams(invite.hash.slice(1)).get("convite")).toBe(token);
  const message=`Olá! Você foi convidado(a) para participar do grupo *${group}* no LABGAME (Leitura Anual da Bíblia). Entre pelo link: ${links.url}`;
  const whatsapp=new URL(links.whatsapp);
  expect(links.whatsapp).toBe("https://wa.me/?text="+encodeURIComponent(message));
  expect([...whatsapp.searchParams]).toEqual([["text",message]]);
  const telegram=new URL(links.telegram);
  expect(telegram.origin+telegram.pathname).toBe("https://t.me/share/url");
  expect(telegram.searchParams.get("url")).toBe(links.url);
  expect(telegram.searchParams.get("text")).toBe(`Vamos ler a Bíblia juntos? Participe do grupo ${group} no LABGAME!`);
 });
});

describe("ações de convite na gestão do grupo",()=>{
 const rpc=vi.mocked(cup);
 const groupId="gc-um";
 const link=()=>new URL("/?tab=groups#convite="+token,window.location.origin).href;
 const clipboard=vi.fn<(value:string)=>Promise<void>>();
 const mount=async()=>{
  const element=document.body.appendChild(document.createElement("div"));
  root=createRoot(element);
  await act(async()=>root?.render(createElement(CupChurch,{onChange:vi.fn(),initialTab:"groups",initialGroup:groupId})));
  return element;
 };
 let root:ReturnType<typeof createRoot>|undefined;
 const originalClipboard=Object.getOwnPropertyDescriptor(navigator,"clipboard");
 const click=async(element:HTMLElement,label:string)=>{
  const button=[...element.querySelectorAll("button")].find(node=>node.textContent?.trim()===label);
  expect(button,label).toBeDefined();
  await act(async()=>button?.click());
 };

 beforeEach(()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  clipboard.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:clipboard}});
  rpc.mockReset().mockImplementation(async action=>{
   if(action==="church_home")return {role:"leader",groups:[{id:groupId,name:group,mine:true,count:2,owner_approved:true}]};
   if(action==="church_invite")return {token,expires:new Date(Date.now()+7*86400000).toISOString()};
   throw new Error("Ação inesperada: "+action);
  });
 });
 afterEach(async()=>{
  await act(async()=>root?.unmount());
  root=undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  if(originalClipboard)Object.defineProperty(navigator,"clipboard",originalClipboard);
  else Reflect.deleteProperty(navigator,"clipboard");
 });

 it("gera o convite pelo RPC do grupo e abre o WhatsApp, reutilizando o link na mesma tela",async()=>{
  const whatsapp=vi.spyOn(window,"open").mockReturnValue(null);
  const element=await mount();
  await click(element,"Convidar pelo WhatsApp");
  await click(element,"Convidar pelo WhatsApp");
  expect(rpc.mock.calls).toEqual([["church_home"],["church_invite",{group:groupId}]]);
  expect(whatsapp).toHaveBeenCalledTimes(2);
  const [url,target]=whatsapp.mock.calls[0];
  expect(target).toBe("_self");
  expect(new URL(String(url)).searchParams.get("text")).toBe(
   `Olá! Você foi convidado(a) para participar do grupo *${group}* no LABGAME (Leitura Anual da Bíblia). Entre pelo link: ${link()}`,
  );
  expect(whatsapp.mock.calls[1]).toEqual(whatsapp.mock.calls[0]);
 });

 it("copia o endereço do convite e confirma a cópia no próprio grupo",async()=>{
  const whatsapp=vi.spyOn(window,"open").mockReturnValue(null);
  const element=await mount();
  await click(element,"Gerar novo link de convite");
  await click(element,"Copiar link do convite");
  expect(clipboard).toHaveBeenCalledWith(link());
  expect(element.querySelector('[role="status"]')?.textContent).toBe("Link copiado!");
  expect(whatsapp).not.toHaveBeenCalled();
 });

 it("mantém o endereço disponível para copiar manualmente quando a permissão é negada",async()=>{
  clipboard.mockRejectedValueOnce(new Error("NotAllowedError"));
  const element=await mount();
  await click(element,"Gerar novo link de convite");
  await click(element,"Copiar link do convite");
  expect(element.querySelector('[role="alert"]')?.textContent).toBe("Selecione o link abaixo para copiar manualmente.");
  expect(element.querySelector<HTMLInputElement>('input[aria-label="Link de convite"]')?.value).toBe(link());
 });
});
