// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";

const {invoke,rpc,signInWithPassword,resetPasswordForEmail,setSession,verifyOtp}=vi.hoisted(()=>({
 invoke:vi.fn(),rpc:vi.fn(),signInWithPassword:vi.fn(),resetPasswordForEmail:vi.fn(),setSession:vi.fn(),verifyOtp:vi.fn(),
}));
vi.mock("../src/lib/supabase",()=>({
 supabase:{rpc,auth:{signInWithPassword,resetPasswordForEmail,setSession,verifyOtp},functions:{invoke}},
}));
import {AccountAccess} from "../src/components/AccountAccess";
import {RequiredCpf} from "../src/components/RequiredCpf";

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
  vi.useRealTimers();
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
 it("pede CPF e e-mail antes de permitir o formulário de cadastro",async()=>{
  invoke.mockResolvedValueOnce({data:{challenge:"contact"}})
   .mockResolvedValueOnce({data:{outcome:"registration",registrationToken:"verified"}})
   .mockResolvedValueOnce({data:{created:true}});
  signInWithPassword.mockResolvedValue({data:{session:{}}});
  act(()=>root.render(createElement(AccountAccess,{initialMode:"signup"})));
  expect([...host.querySelectorAll("input")].map(input=>input.name)).toEqual(["cpf"]);
  fill("cpf","11111111111");await submit();
  expect(host.querySelector("[role=alert]")?.textContent).toMatch(/CPF válido/);
  fill("cpf","52998224725");await submit();
  expect([...host.querySelectorAll("input")].map(input=>input.name)).toEqual(["email"]);
  expect(invoke).not.toHaveBeenCalled();
  fill("email","leitor@example.com");await submit();
  expect(invoke).toHaveBeenLastCalledWith("labgame-cpf-access",{body:{
   action:"start_contact",cpf:"52998224725",email:"leitor@example.com",
  }});
  expect(host.querySelector("input")?.name).toBe("otp");
  expect(host.textContent).toContain("Etapa 3 de 4");
  expect(host.textContent).toContain("l•••@example.com");
  fill("otp","12345678");await submit();
  expect(invoke).toHaveBeenLastCalledWith("labgame-cpf-access",{body:{action:"verify_contact",challenge:"contact",code:"12345678"}});
  expect([...host.querySelectorAll("input")].map(input=>input.name)).toEqual(["name","tel","password"]);
  fill("name","Pessoa Leitora");fill("tel","(44) 99999-9999");fill("password","Leitura123");
  await submit();
  expect(invoke).toHaveBeenLastCalledWith("labgame-cpf-access",{body:{
   action:"finish_registration",cpf:"52998224725",phone:"+5544999999999",email:"leitor@example.com",
   name:"Pessoa Leitora",password:"Leitura123",mode:"individual",registrationToken:"verified",
  }});
 });
 it.each(["Entrar","Recuperar senha"])("identifica a conta existente após confirmar o e-mail e permite %s",async(action)=>{
  vi.useFakeTimers();
  invoke.mockResolvedValueOnce({data:{challenge:"old"}})
   .mockResolvedValueOnce({data:{challenge:"fresh"}})
   .mockResolvedValueOnce({data:{outcome:"existing"}});
  act(()=>root.render(createElement(AccountAccess,{initialMode:"signup"})));
  fill("cpf","52998224725");await submit();
  fill("email","leitor@example.com");await submit();
  expect(host.textContent).not.toContain("Sua conta está pronta para entrar");
  await act(async()=>{vi.advanceTimersByTime(60_000)});
  expect(host.querySelector<HTMLInputElement>('[name="otp"]')?.disabled).toBe(true);
  await act(async()=>{click("Solicitar novo código")});
  fill("otp","12345678");await submit();
  expect(invoke).toHaveBeenLastCalledWith("labgame-cpf-access",{body:{action:"verify_contact",challenge:"fresh",code:"12345678"}});
  expect(host.textContent).toContain("Sua conta está pronta para entrar");
  expect(host.querySelector("input")).toBeNull();
  click(action);
  const identifier=host.querySelector<HTMLInputElement>(action==="Entrar"?'[name="username"]':'[name="email"]');
  expect(identifier?.value).toBe(action==="Entrar"?"529.982.247-25":"leitor@example.com");
 });
 it("leva o CPF entre primeiro acesso e login sem consultar o cadastro",()=>{
  act(()=>root.render(createElement(AccountAccess)));
  fill("username","52998224725");
  click("Primeiro acesso");
  expect(host.querySelector<HTMLInputElement>('[name="cpf"]')?.value).toBe("529.982.247-25");
  fill("cpf","11144477735");
  click("Entrar com meu CPF");
  expect(host.querySelector<HTMLInputElement>('[name="username"]')?.value).toBe("111.444.777-35");
  expect(invoke).not.toHaveBeenCalled();
 });
 it("abre a recuperação no primeiro passo sem iniciar o cadastro ou enviar código",()=>{
  act(()=>root.render(createElement(AccountAccess,{initialMode:"signup"})));
  fill("cpf","52998224725");
  click("Recuperar senha");
  expect(host.querySelector("h1")?.textContent).toBe("Recuperar senha");
  expect([...host.querySelectorAll("input")].map(input=>input.name)).toEqual(["email"]);
  expect(invoke).not.toHaveBeenCalled();
  expect(resetPasswordForEmail).not.toHaveBeenCalled();
 });
 it("entra com CPF, celular e e-mail no mesmo campo",async()=>{
  invoke.mockResolvedValue({data:{accessToken:"access",refreshToken:"refresh"}});
  setSession.mockResolvedValue({data:{session:{}}});
  signInWithPassword.mockResolvedValue({data:{session:{}}});
  act(()=>root.render(createElement(AccountAccess)));
  fill("username","52998224725");fill("password","Leitura123");await submit();
  expect(invoke).toHaveBeenCalledWith("labgame-cpf-access",{body:{action:"login",identifier:"52998224725",password:"Leitura123"}});
  expect(setSession).toHaveBeenCalledWith({access_token:"access",refresh_token:"refresh"});
  fill("username","(44) 99999-9999");await submit();
  expect(invoke).toHaveBeenLastCalledWith("labgame-cpf-access",{body:{action:"login",identifier:"+5544999999999",password:"Leitura123"}});
  fill("username","legado@example.com");fill("password","Leitura123");await submit();
  expect(signInWithPassword).toHaveBeenCalledWith({email:"legado@example.com",password:"Leitura123"});
 });
 it("exige o CPF na primeira entrada da conta antiga e mantém a sessão existente",async()=>{
  rpc.mockResolvedValue({data:false});
  invoke.mockResolvedValue({data:{linked:true}});
  await act(async()=>root.render(createElement(
   RequiredCpf,{themeControl:null,children:createElement("div",null,"Jornada da mesma conta")}
  )));
  expect(host.textContent).toContain("Complete seu acesso");
  expect(host.textContent).not.toContain("Jornada da mesma conta");
  fill("cpf","52998224725");fill("tel","(44) 99999-9999");await submit();
  expect(invoke).toHaveBeenCalledWith("labgame-cpf-access",{body:{
   action:"link",cpf:"52998224725",phone:"+5544999999999",
  }});
  expect(setSession).not.toHaveBeenCalled();
  expect(host.textContent).toContain("Jornada da mesma conta");
 });
 it("expira o código de recuperação após 60 segundos e exige uma nova solicitação",async()=>{
  vi.useFakeTimers();
  resetPasswordForEmail.mockResolvedValue({error:null});
  verifyOtp.mockResolvedValue({error:new Error("Código inválido")});
  act(()=>root.render(createElement(AccountAccess)));
  fill("username","leitor@example.com");
  click("Esqueci minha senha");
  await submit();
  expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);
  expect(resetPasswordForEmail).toHaveBeenCalledWith("leitor@example.com",expect.anything());
  fill("otp","123456");
  await act(async()=>{vi.advanceTimersByTime(59_000)});
  await submit();
  expect(verifyOtp).toHaveBeenCalledOnce();
  expect(verifyOtp).toHaveBeenCalledWith({email:"leitor@example.com",token:"123456",type:"recovery"});
  await act(async()=>{vi.advanceTimersByTime(1_000)});
  expect(host.textContent).toContain("Código expirado");
  expect(host.querySelector<HTMLInputElement>('[name="otp"]')?.disabled).toBe(true);
  await submit();
  expect(verifyOtp).toHaveBeenCalledOnce();
  await act(async()=>{click("Solicitar novo código")});
  expect(resetPasswordForEmail).toHaveBeenCalledTimes(2);
  expect(host.querySelector<HTMLInputElement>('[name="otp"]')?.value).toBe("");
  expect(host.querySelector<HTMLInputElement>('[name="otp"]')?.disabled).toBe(false);
 });
});
