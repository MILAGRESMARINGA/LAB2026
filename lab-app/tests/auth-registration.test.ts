import {beforeEach,describe,expect,it,vi} from "vitest";
const {invoke}=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{functions:{invoke}}}));
import {authErrorMessage,sendFirstAccessCode} from "../src/features/auth";
describe("Primeiro acesso LABGAME",()=>{
 beforeEach(()=>invoke.mockReset());
 it("normaliza o endereço antes de solicitar o código de primeiro acesso",async()=>{
  invoke.mockResolvedValue({data:{challenge:"opaque-challenge"},error:null});
  await expect(sendFirstAccessCode("529.982.247-25"," Leitor@Example.Com "))
   .resolves.toBe("opaque-challenge");
  expect(invoke).toHaveBeenCalledWith("labgame-cpf-access",{body:{
   action:"start_contact",cpf:"52998224725",email:"leitor@example.com",
  }});
 });
 it("trata colisão de cadastro sem afirmar se o endereço tem conta",()=>{
  expect(authErrorMessage(new Error("User already registered"))).toBe(
   "Não foi possível concluir a solicitação. Se este e-mail já estiver cadastrado, entre ou recupere a senha."
  );
 });
});
