import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
const {signUpMock,signInMock,resendMock,invokeMock}=vi.hoisted(()=>({
 signUpMock:vi.fn(),signInMock:vi.fn(),resendMock:vi.fn(),invokeMock:vi.fn()
}));
vi.mock("../src/lib/supabase",()=>({
 supabase:{auth:{signUp:signUpMock,signInWithPassword:signInMock,resend:resendMock},functions:{invoke:invokeMock}}
}));
import {
 authErrorMessage,signIn,signUp,resendSignUpConfirmation,validateRegistration
} from "../src/features/auth";
import {AccountAccess} from "../src/components/AccountAccess";
import {PUBLIC_APP_ORIGIN} from "../src/lib/auth-urls";

describe("Cadastro e login reais do LABGAME",()=>{
 beforeEach(()=>{
  signUpMock.mockReset();signInMock.mockReset();resendMock.mockReset();invokeMock.mockReset();
  vi.stubGlobal("window",{location:{origin:"https://labgame-biblia.vercel.app"}});
 });
 afterEach(()=>vi.unstubAllGlobals());
 it("obriga nome, e-mail válido e senhas iguais",()=>{
  expect(validateRegistration("A","leitor@example.com","Senha12345","Senha12345")).toContain("2 a 60");
  expect(validateRegistration("Leitor","invalido","Senha12345","Senha12345")).toContain("e-mail");
  expect(validateRegistration("Leitor","leitor@example.com","curta","curta")).toContain("8 caracteres");
  expect(validateRegistration("Leitor","leitor@example.com","abcdefgh","abcdefgh")).toContain("letra e um número");
  expect(validateRegistration("Leitor","leitor@example.com","Senha12345","OutraSenha123")).toContain("não corresponde");
  expect(validateRegistration("Leitor","leitor@example.com","Senha12345","Senha12345")).toBeNull();
 });
 it("cadastra com perfil e informa quando a confirmação por e-mail é obrigatória",async()=>{
  invokeMock.mockResolvedValue({data:{signupToken:"opaque-claim"},error:null});
  signUpMock.mockResolvedValue({data:{user:{id:"test-user"},session:null},error:null});
  const result=await signUp("  Pessoa@Example.com ","MinhaSenha123","  Leitor de Teste  ","grupo",{cpf:"529.982.247-25",phone:"(44) 99999-9999"});
  expect(result.emailConfirmationRequired).toBe(true);
  expect(signUpMock).toHaveBeenCalledWith({
   email:"pessoa@example.com",password:"MinhaSenha123",
   options:{
    emailRedirectTo:PUBLIC_APP_ORIGIN+"/auth/callback",
    data:{display_name:"Leitor de Teste",preferred_mode:"grupo",lab_cpf_signup_token:"opaque-claim"}
   }
  });
 });
 it("bloqueia a criação do usuário quando não pode reservar o CPF",async()=>{
  invokeMock.mockResolvedValue({data:null,error:{context:{status:409}}});
  await expect(signUp("pessoa@example.test","MinhaSenha123","Leitor de Teste","individual",{cpf:"529.982.247-25",phone:"(44) 99999-9999"})).rejects.toThrow(/Se você já tem conta/);
  expect(signUpMock).not.toHaveBeenCalled();
 });
 it("permite login somente quando existe sessão válida",async()=>{
  signInMock.mockResolvedValue({data:{session:null},error:null});
  await expect(signIn("x@example.com","Senha123")).rejects.toThrow("sessão");
  signInMock.mockResolvedValue({data:{session:{access_token:"test"}},error:null});
  await expect(signIn(" x@example.com ","Senha123")).resolves.toBeUndefined();
  expect(signInMock).toHaveBeenLastCalledWith({email:"x@example.com",password:"Senha123"});
 });
 it("permite reenviar ativação e traduz erros de autenticação",async()=>{
  resendMock.mockResolvedValue({error:null});
  await resendSignUpConfirmation("Leitor@EXAMPLE.com");
  expect(resendMock).toHaveBeenCalledWith({
   type:"signup",email:"leitor@example.com",
   options:{emailRedirectTo:PUBLIC_APP_ORIGIN+"/auth/callback"}
  });
  expect(authErrorMessage(new Error("Invalid login credentials"))).toContain("incorretos");
  expect(authErrorMessage(new Error("Email not confirmed"))).toContain("Confirme");
  expect(authErrorMessage(new Error("rate limit exceeded"))).toContain("Aguarde");
 });
 it("começa pelo CPF e conserva o destino do login",()=>{
  const signup=renderToStaticMarkup(createElement(AccountAccess,{initialMode:"signup",destination:"seu perfil"}));
  expect(signup).toContain("Informe seu CPF");
  expect(signup).toContain("Etapa 1 de 3");
  expect(signup).not.toContain('name="password"');
  expect(signup).not.toContain('name="email"');
  const login=renderToStaticMarkup(createElement(AccountAccess,{initialMode:"login",destination:"seus grupos"}));
  expect(login).toContain('class="access-wordmark">LAB<span>GAME</span>');
  expect(login).not.toContain("access-progress");
  expect(login).toContain("Entrar no LABGAME");
  expect(login).toContain("Esqueci minha senha");
  expect(login).toContain("Primeiro acesso");
  expect(login).toContain("CPF, celular ou e-mail");
  expect(login).not.toContain("Entrar com e-mail");
  expect(login).not.toContain("Experimentar a primeira conquista");
  expect(login).toContain("seus grupos");
 });
});
