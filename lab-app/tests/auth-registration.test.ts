import {beforeEach,describe,expect,it,vi} from "vitest";
const {resend,invoke}=vi.hoisted(()=>({resend:vi.fn(),invoke:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{auth:{resend},functions:{invoke}}}));
import {authErrorMessage,resendSignUpConfirmation,sendFirstAccessCode} from "../src/features/auth";
import {confirmationRedirectUrl} from "../src/lib/auth-urls";
describe("Confirmação de cadastro Supabase",()=>{
 beforeEach(()=>{resend.mockReset();invoke.mockReset()});
 it("normaliza o endereço antes de solicitar o código de primeiro acesso",async()=>{
  invoke.mockResolvedValue({data:{challenge:"opaque-challenge"},error:null});
  await expect(sendFirstAccessCode("529.982.247-25"," Leitor@Example.Com "))
   .resolves.toBe("opaque-challenge");
  expect(invoke).toHaveBeenCalledWith("labgame-cpf-access",{body:{
   action:"start_contact",cpf:"52998224725",email:"leitor@example.com",
  }});
 });
 it("permite reenviar confirmação pela API Auth existente",async()=>{
  resend.mockResolvedValue({error:null});
  await expect(resendSignUpConfirmation(" LEITOR@example.com ")).resolves.toBeUndefined();
  expect(resend).toHaveBeenCalledWith({type:"signup",email:"leitor@example.com",options:{emailRedirectTo:confirmationRedirectUrl()}});
 });
 it("trata colisão de cadastro sem afirmar se o endereço tem conta",()=>{
  expect(authErrorMessage(new Error("User already registered"))).toBe(
   "Não foi possível concluir a solicitação. Se este e-mail já estiver cadastrado, entre ou recupere a senha."
  );
 });
});
