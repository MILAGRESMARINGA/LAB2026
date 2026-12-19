import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
const {signInMock,resendMock,invokeMock,sessionMock}=vi.hoisted(()=>({
 signInMock:vi.fn(),resendMock:vi.fn(),invokeMock:vi.fn(),sessionMock:vi.fn()
}));
vi.mock("../src/lib/supabase",()=>({
 supabase:{auth:{signInWithPassword:signInMock,resend:resendMock,setSession:sessionMock},functions:{invoke:invokeMock}}
}));
import {
 authErrorMessage,signIn,signUp,resendSignUpConfirmation,validateRegistration
} from "../src/features/auth";
import {AccountAccess} from "../src/components/AccountAccess";
import {PUBLIC_APP_ORIGIN} from "../src/lib/auth-urls";

describe("Cadastro e login reais do LABGAME",()=>{
 beforeEach(()=>{
  signInMock.mockReset();resendMock.mockReset();invokeMock.mockReset();sessionMock.mockReset();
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
 it("cria a conta com o contato confirmado e entra por e-mail",async()=>{
  invokeMock.mockResolvedValueOnce({data:{created:true},error:null})
   .mockResolvedValueOnce({data:{accessToken:"access",refreshToken:"refresh"},error:null});
  sessionMock.mockResolvedValue({data:{session:{}},error:null});
  await signUp("  Pessoa@Example.com ","MinhaSenha123","  Leitor de Teste  ","grupo",{
   cpf:"529.982.247-25",phone:"(44) 99999-9999",registrationToken:"proof",
  });
  expect(invokeMock).toHaveBeenCalledWith("labgame-cpf-access",{body:{
   action:"finish_registration",cpf:"52998224725",phone:"+5544999999999",email:"pessoa@example.com",
   name:"Leitor de Teste",password:"MinhaSenha123",mode:"grupo",registrationToken:"proof",
  }});
  expect(invokeMock).toHaveBeenLastCalledWith("labgame-cpf-access",{body:{
   action:"login",identifier:"pessoa@example.com",password:"MinhaSenha123",
  }});
  expect(sessionMock).toHaveBeenCalledWith({access_token:"access",refresh_token:"refresh"});
 });
 it("bloqueia a criação se o servidor rejeitar a confirmação do contato",async()=>{
  invokeMock.mockResolvedValue({data:null,error:{context:{status:409}}});
  await expect(signUp("pessoa@example.test","MinhaSenha123","Leitor de Teste","individual",{
   cpf:"52998224725",phone:"(44) 99999-9999",registrationToken:"invalid-proof",
  })).rejects.toThrow(/Não foi possível concluir/);
  expect(signInMock).not.toHaveBeenCalled();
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
  expect(signup).toContain("Etapa 1 de 4");
  expect(signup).not.toContain('name="password"');
  expect(signup).not.toContain('name="email"');
  const login=renderToStaticMarkup(createElement(AccountAccess,{initialMode:"login",destination:"seus grupos"}));
  expect(login).toContain('class="access-wordmark">LAB<span>GAME</span>');
  expect(login).not.toContain("access-progress");
  expect(login).toContain("Entrar no LABGAME");
  expect(login).toContain("Esqueci minha senha");
  expect(login).toContain("Primeiro acesso");
  expect(login).toContain("CPF ou e-mail");
  expect(login).toContain("Esqueci meu e-mail");
  expect(login).not.toContain("Entrar com e-mail");
  expect(login).not.toContain("Experimentar a primeira conquista");
  expect(login).toContain("seus grupos");
 });
});
