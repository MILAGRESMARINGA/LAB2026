// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";

const {invoke,signUp,signInWithPassword,setSession,verifyOtp}=vi.hoisted(()=>({
 invoke:vi.fn(),signUp:vi.fn(),signInWithPassword:vi.fn(),setSession:vi.fn(),verifyOtp:vi.fn(),
}));
vi.mock("../src/lib/supabase",()=>({
 supabase:{auth:{signUp,signInWithPassword,setSession,verifyOtp},functions:{invoke}},
}));
import {AccountAccess} from "../src/components/AccountAccess";

describe("Cadastro em etapas e acesso por CPF",()=>{
 let host:HTMLDivElement;
 let root:ReturnType<typeof createRoot>;
 beforeEach(()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  vi.clearAllMocks();
  host=document.createElement("div");
  document.body.append(host);
  root=createRoot(host);
 });
 afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
 });
 async function submit(){
  await act(async()=>{host.querySelector("form")!.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}))});
 }
 function fill(name:string,value:string){
  const field=host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  act(()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(field,value);
   field.dispatchEvent(new Event("input",{bubbles:true}));
  });
 }
 function click(label:string){
  const button=[...host.querySelectorAll("button")].find(item=>item.textContent===label)!;
  act(()=>button.click());
 }
 it("pede um dado por etapa, preserva ao voltar e mantém a confirmação por código",async()=>{
  invoke.mockResolvedValue({data:{signupToken:"opaque-claim"}});
  signUp.mockResolvedValue({data:{user:{id:"pending"},session:null}});
  verifyOtp.mockResolvedValue({data:{session:{}}});
  act(()=>root.render(createElement(AccountAccess,{initialMode:"signup"})));
  expect([...host.querySelectorAll("input")].map(input=>input.name)).toEqual(["name"]);
  fill("name","Pessoa Leitora");await submit();
  fill("cpf","11111111111");await submit();
  expect(host.querySelector("[role=alert]")?.textContent).toMatch(/CPF válido/);
  fill("cpf","52998224725");await submit();
  fill("tel","(44) 99999-9999");await submit();
  act(()=>host.querySelector<HTMLButtonElement>(".access-back")!.click());
  expect(host.querySelector("input")?.value).toBe("(44) 99999-9999");
  await submit();
  fill("email","leitor@example.com");await submit();
  fill("password","Leitura123");await submit();
  expect(invoke).toHaveBeenCalledWith("labgame-cpf-access",{body:{action:"prepare_registration",cpf:"52998224725",phone:"+5544999999999",email:"leitor@example.com"}});
  expect(signUp).toHaveBeenCalledWith(expect.objectContaining({options:expect.objectContaining({data:{
   display_name:"Pessoa Leitora",preferred_mode:"individual",lab_cpf_signup_token:"opaque-claim",
  }})}));
  expect(host.querySelector("input")?.name).toBe("otp");
  fill("otp","123456");await submit();
  expect(verifyOtp).toHaveBeenCalledWith({email:"leitor@example.com",token:"123456",type:"email"});
 });
 it("entra com CPF ou pelo e-mail das contas anteriores",async()=>{
  invoke.mockResolvedValue({data:{accessToken:"access",refreshToken:"refresh"}});
  setSession.mockResolvedValue({data:{session:{}}});
  signInWithPassword.mockResolvedValue({data:{session:{}}});
  act(()=>root.render(createElement(AccountAccess)));
  fill("username","52998224725");fill("password","Leitura123");await submit();
  expect(invoke).toHaveBeenCalledWith("labgame-cpf-access",{body:{action:"login",cpf:"52998224725",password:"Leitura123"}});
  expect(setSession).toHaveBeenCalledWith({access_token:"access",refresh_token:"refresh"});
  click("Entrar com e-mail");
  fill("email","legado@example.com");fill("password","Leitura123");await submit();
  expect(signInWithPassword).toHaveBeenCalledWith({email:"legado@example.com",password:"Leitura123"});
 });
});
