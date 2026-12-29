// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {ChurchJourney} from "../src/components/ChurchJourney";

const {cup,invoke}=vi.hoisted(()=>({cup:vi.fn(),invoke:vi.fn()}));
vi.mock("../src/features/cup",()=>({cup}));
vi.mock("../src/lib/supabase",()=>({supabase:{functions:{invoke}}}));

const iglesia={id:"12345678-0000-4000-8000-000000000001",name:"Igreja Modelo",city:"Maringá",state:"PR",neighborhood:"Centro"};
const novaMaringa={...iglesia,id:"outra-igreja",city:"Nova Maringá",state:"MT"};
const options=()=>({onClose:vi.fn(),onChanged:vi.fn(),onSkip:vi.fn(),onSupport:vi.fn()});
let host:HTMLDivElement,root:ReturnType<typeof createRoot>;
beforeEach(()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 cup.mockReset();
 invoke.mockReset();
 host=document.createElement("div");document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(()=>root.unmount());host.remove();vi.unstubAllGlobals()});
const button=(title:string)=>[...host.querySelectorAll("button")].find(b=>b.textContent?.trim()===title)!;
const input=(title:string)=>[...host.querySelectorAll("label")].find(l=>l.textContent===title)!.querySelector("input")!;
async function change(title:string,value:string){
 const field=input(title);
 await act(()=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(field,value);
  field.dispatchEvent(new Event("input",{bubbles:true}));
 });
}
async function open(){const props=options();await act(()=>root.render(createElement(ChurchJourney,props)));return props}
const click=async(title:string)=>act(async()=>{button(title).click()});
async function find(name="Igreja Modelo",city="Maringá"){
 await change("Nome da igreja",name);
 await change("Cidade",city);
 await click("Buscar igreja");
}
describe("entrada voluntária na igreja pela tela real do LABGAME",()=>{
 it("busca como leitor normal por nome e cidade sem pedir CNPJ ou CEP; exige aceite explícito, não vínculo automático",async()=>{
  cup.mockResolvedValueOnce([novaMaringa,iglesia,{...iglesia,id:"longe",city:"Curitiba"}]).mockResolvedValueOnce({});
  const props=await open();
  expect(host.querySelector<HTMLElement>("#church-alternate-lookups")?.hidden).toBe(true);
  expect(button("Buscar igreja").disabled).toBe(true);
  await find("  Igreja Modelo  ","Maringa");
  expect(cup.mock.calls).toEqual([["church_find",{name:"Igreja Modelo Maringa"}]]);
  expect(host.textContent).not.toContain("Curitiba");
  expect(host.textContent).not.toContain("Nova Maringá");
  expect(host.textContent).toContain("Centro · Maringá · PR");
  const result=host.querySelector<HTMLButtonElement>('article button')!;
  await act(()=>result.click());
  expect(cup).toHaveBeenCalledTimes(1);
  expect(button("Solicitar vínculo").disabled).toBe(true);
  await change("Nome de apresentação","Leitor de teste");
  await click("Solicitar vínculo");
  expect(cup.mock.calls).toEqual([["church_find",{name:"Igreja Modelo Maringa"}],["church_request",{target:iglesia.id,label:"Leitor de teste"}]]);
  expect(host.textContent).toContain("aguardando aprovação");
  expect(props.onChanged).toHaveBeenCalledTimes(1);
  await click("Continuar lendo");
  expect(props.onSkip).toHaveBeenCalledTimes(1);
  expect(invoke).not.toHaveBeenCalled();
 });
 it("sem resultado ou sem serviço permite seguir lendo e não cria igreja, vínculo ou pedido",async()=>{
  cup.mockResolvedValueOnce([]).mockRejectedValueOnce(Error("Diretório temporariamente indisponível."));
  const props=await open();
  await find("Outra Igreja","Cidade de teste");
  expect(host.textContent).toContain("Não foi criado nenhum cadastro");
  await click("Falar com o suporte");
  expect(props.onSupport).toHaveBeenCalledTimes(1);
  await find("Igreja Modelo","Maringá");
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("temporariamente indisponível");
  await click("Continuar sem vincular igreja");
  expect(props.onSkip).toHaveBeenCalledTimes(1);
  expect(cup.mock.calls.map(([action])=>action)).toEqual(["church_find","church_find"]);
 });
 it("CEP preenche apenas a cidade, e CNPJ busca no diretório sem chamar criação",async()=>{
  invoke.mockResolvedValueOnce({data:{city:"Maringá",state:"PR"}})
   .mockResolvedValueOnce({data:{trade:"Igreja Modelo",legal:"Associação Modelo",city:"Maringá",state:"PR"}});
  cup.mockResolvedValueOnce([novaMaringa,iglesia]).mockResolvedValueOnce([novaMaringa,iglesia]);
  await open();
  await click("Tenho o CNPJ ou CEP (opcional)");
  await change("CEP","00000-001");
  await click("Preencher cidade pelo CEP");
  expect(input("Cidade").value).toBe("Maringá");
  expect(cup).not.toHaveBeenCalled();
  await change("CNPJ","00.000.000/0000-01");
  await click("Buscar igreja pelo CNPJ");
  expect(invoke.mock.calls.map(([func,args])=>[func,args.body])).toEqual([
   ["church-registry",{kind:"cep",key:"00000001"}],["church-registry",{kind:"cnpj",key:"00000000000001"}],
  ]);
  expect(cup.mock.calls.map(([action])=>action)).toEqual(["church_find","church_find"]);
  expect(host.textContent).toContain("Associação Modelo");
  expect(host.querySelectorAll("article")).toHaveLength(1);
  expect(host.textContent).not.toContain("Nova Maringá");
 });
 it("não troca Nova Maringá por Maringá e não cria vínculo ao mostrar o resultado",async()=>{
  cup.mockResolvedValueOnce([iglesia,novaMaringa]);
  await open();
  await find("Igreja Modelo","  Nova  Maringa ");
  expect(host.querySelectorAll("article")).toHaveLength(1);
  expect(host.querySelector("article")?.textContent).toContain("Nova Maringá · MT");
  expect(cup.mock.calls).toEqual([["church_find",{name:"Igreja Modelo Nova Maringa"}]]);
  expect(button("Continuar sem vincular igreja")).toBeDefined();
 });
});
