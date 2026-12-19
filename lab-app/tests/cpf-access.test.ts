import {describe,expect,it,vi} from "vitest";
import {createCpfAccessHandler,type CpfDependencies} from "../supabase/functions/labgame-cpf-access/handler";
import {brazilianContactPhone,formatCpf,validCpf} from "../src/domain/brazilian-access";

const cpf="52998224725";
const challenge="e1a05a64-3e11-419f-b8cf-d7a5b10462c8";
const origin="https://labgame-biblia.vercel.app";
function mockDependencies(){
 return {
  consume:vi.fn(async(..._args:Parameters<CpfDependencies["consume"]>)=>true),
  consumeLogin:vi.fn(async(..._args:Parameters<CpfDependencies["consumeLogin"]>)=>true),
  consumeIp:vi.fn<CpfDependencies["consumeIp"]>().mockResolvedValue(true),
  cpfExists:vi.fn<CpfDependencies["cpfExists"]>().mockResolvedValue(false),
  startContact:vi.fn<CpfDependencies["startContact"]>().mockResolvedValue({outcome:"started",challenge}),
  startRecovery:vi.fn<CpfDependencies["startRecovery"]>().mockResolvedValue({outcome:"missing"}),
  sendContactCode:vi.fn(async(_email:string,_code:string,_purpose:string)=>{}),
  checkCode:vi.fn<CpfDependencies["checkCode"]>().mockResolvedValue({outcome:"invalid"}),
  emailHint:vi.fn<CpfDependencies["emailHint"]>().mockResolvedValue(null),
  recoverSession:vi.fn<CpfDependencies["recoverSession"]>().mockResolvedValue(null),
  prepareVerified:vi.fn(async(..._args:Parameters<CpfDependencies["prepareVerified"]>):Promise<string|null>=>"opaque-claim"),
  createAccount:vi.fn(async(..._args:Parameters<CpfDependencies["createAccount"]>)=>true),
  lookupCpfEmail:vi.fn<CpfDependencies["lookupCpfEmail"]>().mockResolvedValue("known@example.com"),
  authenticate:vi.fn(async(..._args:Parameters<CpfDependencies["authenticate"]>):Promise<Awaited<ReturnType<CpfDependencies["authenticate"]>>>=>null),
  getUser:vi.fn(async(..._args:Parameters<CpfDependencies["getUser"]>):Promise<Awaited<ReturnType<CpfDependencies["getUser"]>>>=>null),
  link:vi.fn(async(..._args:Parameters<CpfDependencies["link"]>)=>true),
 };
}
function request(body:object,headers:Record<string,string>={}){
 return new Request(origin,{method:"POST",body:JSON.stringify(body),headers:{origin,...headers}});
}
describe("CPF e telefone brasileiros",()=>{
 it("confere os dígitos do CPF e aceita telefone fixo ou celular com DDD",()=>{
  expect(validCpf(formatCpf(cpf))).toBe(true);
  expect(validCpf("000.000.000-00")).toBe(false);
  expect(validCpf("529.982.247-24")).toBe(false);
  expect(brazilianContactPhone("(44) 3333-9999")).toBe("+554433339999");
  expect(brazilianContactPhone("+55 (44) 99999-0000")).toBe("+5544999990000");
  expect(brazilianContactPhone("+1 44 99999-0000")).toBeNull();
 });
});
describe("Edge de acesso por CPF",()=>{
 it("iguala as respostas para senha errada e CPF desconhecido",async()=>{
  const deps=mockDependencies(),handle=createCpfAccessHandler(deps);
  const body={action:"login",cpf,password:"senha incorreta"};
  const wrongPassword=await handle(request(body));
  deps.lookupCpfEmail.mockResolvedValueOnce(null);
  const unknownCpf=await handle(request(body));
  expect(wrongPassword.status).toBe(401);
  expect(unknownCpf.status).toBe(401);
  expect(await wrongPassword.text()).toEqual(await unknownCpf.text());
  expect(deps.authenticate).toHaveBeenNthCalledWith(2,expect.stringMatching(/@invalid\.example$/),body.password);
 });
 it("retorna apenas os tokens da sessão autenticada",async()=>{
  const deps=mockDependencies();
  deps.authenticate.mockResolvedValue({accessToken:"access",refreshToken:"refresh"});
  const res=await createCpfAccessHandler(deps)(request({action:"login",cpf,password:"senha correta"}));
  expect(await res.json()).toEqual({accessToken:"access",refreshToken:"refresh"});
  expect(res.headers.get("cache-control")).toBe("no-store");
 });
 it("usa o e-mail normalizado no mesmo fluxo protegido de login",async()=>{
  const deps=mockDependencies();
  deps.authenticate.mockResolvedValue({accessToken:"access",refreshToken:"refresh"});
  const res=await createCpfAccessHandler(deps)(request({action:"login",identifier:" Known@Example.com ",password:"senha correta"}));
  expect(res.status).toBe(200);
  expect(deps.consumeIp).toHaveBeenCalledWith("login",null);
  expect(deps.lookupCpfEmail).not.toHaveBeenCalled();
  expect(deps.authenticate).toHaveBeenCalledWith("known@example.com","senha correta");
 });
 it("nega RPC de autenticação quando a janela de tentativas se esgota",async()=>{
  const deps=mockDependencies();deps.consumeIp.mockResolvedValue(false);
  const res=await createCpfAccessHandler(deps)(request({action:"login",cpf,password:"senha"},
   {"x-forwarded-for":"198.51.100.1,203.0.113.2"}));
  expect(res.status).toBe(429);
  expect(deps.consumeIp).toHaveBeenCalledWith("login",null);
  expect(deps.consumeLogin).not.toHaveBeenCalled();
  expect(deps.lookupCpfEmail).not.toHaveBeenCalled();
 });
 it("envia código de cadastro quando o banco aceita o CPF e o e-mail",async()=>{
  const deps=mockDependencies();
  const res=await createCpfAccessHandler(deps)(request({action:"start_contact",cpf,email:" A@Example.com "},
   {"cf-connecting-ip":"198.51.100.2","x-forwarded-for":"203.0.113.1"}));
  expect(await res.json()).toEqual({challenge});
  expect(deps.startContact).toHaveBeenCalledWith(cpf,"a@example.com",expect.stringMatching(/^\d{8}$/),"198.51.100.2");
  expect(deps.sendContactCode).toHaveBeenCalledWith("a@example.com",deps.startContact.mock.calls[0][2],"signup");
  expect(deps.consumeIp).toHaveBeenCalledWith("send_code","198.51.100.2");
  expect(deps.lookupCpfEmail).not.toHaveBeenCalled();
 });
 it.each(["existing_cpf","existing_email"] as const)("bloqueia %s sem disparar o Resend",async(outcome)=>{
  const deps=mockDependencies(),handle=createCpfAccessHandler(deps);
  deps.startContact.mockResolvedValue({outcome});
  const res=await handle(request({action:"start_contact",cpf,email:"a@example.com"}));
  expect(res.status).toBe(409);
  expect(await res.json()).toMatchObject({reason:outcome});
  expect(deps.sendContactCode).not.toHaveBeenCalled();
 });
 it("informa CPF ocupado sem retornar e-mail ou autenticar",async()=>{
  const deps=mockDependencies(),handle=createCpfAccessHandler(deps);
  deps.cpfExists.mockResolvedValue(true);
  expect(await (await handle(request({action:"check_cpf",cpf}))).json()).toEqual({exists:true});
  expect(deps.consumeIp).toHaveBeenCalledWith("cpf_lookup",null);
  expect(deps.authenticate).not.toHaveBeenCalled();
 });
 it("encaminha a invalidação do terceiro erro de código",async()=>{
  const deps=mockDependencies();
  const handle=createCpfAccessHandler(deps);
  const body={action:"verify_contact",challenge,code:"12345678"};
  expect((await handle(request(body))).status).toBe(400);
  deps.checkCode.mockResolvedValueOnce({outcome:"exhausted"});
  expect(await (await handle(request(body))).json()).toMatchObject({reason:"exhausted"});
 });
 it("recupera pelo e-mail do banco e só retorna a dica mascarada antes do código",async()=>{
  const deps=mockDependencies(),handle=createCpfAccessHandler(deps);
  deps.startRecovery.mockResolvedValue({outcome:"started",challenge,email:"known@example.com"});
  const res=await handle(request({action:"start_recovery",cpf,email:"outro@example.com"}));
  expect(await res.json()).toEqual({challenge,maskedEmail:"k***@example.com"});
  expect(deps.sendContactCode).toHaveBeenCalledWith("known@example.com",expect.stringMatching(/^\d{8}$/),"recovery");
  expect(deps.recoverSession).not.toHaveBeenCalled();
  deps.checkCode.mockResolvedValueOnce({outcome:"recovery",email:"known@example.com",userId:"owner"});
  deps.recoverSession.mockResolvedValueOnce({accessToken:"access",refreshToken:"refresh"});
  const verified=await handle(request({action:"verify_recovery",challenge,code:"12345678"}));
  expect(deps.recoverSession).toHaveBeenCalledWith("known@example.com","owner");
  expect(await verified.json()).toEqual({accessToken:"access",refreshToken:"refresh"});
 });
 it("só revela a dica mascarada com o CPF e o celular vinculados",async()=>{
  const deps=mockDependencies(),handle=createCpfAccessHandler(deps);
  const body={action:"email_hint",cpf,phone:"(44) 99999-9999"};
  expect((await handle(request(body))).status).toBe(404);
  deps.emailHint.mockResolvedValueOnce("ant@example.test");
  expect(await (await handle(request(body))).json()).toEqual({maskedEmail:"a***@example.test"});
  expect(deps.emailHint).toHaveBeenCalledWith(cpf,"+5544999999999");
 });
 it("só vincula CPF para a identidade confirmada na sessão",async()=>{
  const deps=mockDependencies(),handle=createCpfAccessHandler(deps);
  const body={action:"link",cpf,phone:"(44) 99999-9999",userId:"ignored"};
  expect((await handle(request(body))).status).toBe(401);
  expect(deps.link).not.toHaveBeenCalled();
  deps.getUser.mockResolvedValueOnce({id:"verified-owner",email_confirmed_at:"2026-01-01"});
  expect((await handle(request(body,{authorization:"Bearer verified-token"}))).status).toBe(200);
  expect(deps.link).toHaveBeenCalledWith("verified-owner",cpf,"+5544999999999");
 });
 it("recusa as ações antigas de acesso",async()=>{
  const deps=mockDependencies(),handle=createCpfAccessHandler(deps);
  for(const action of ["prepare_registration","status"]){
   expect((await handle(request({action,cpf}))).status).toBe(400);
  }
  expect(deps.getUser).not.toHaveBeenCalled();
  expect(deps.prepareVerified).not.toHaveBeenCalled();
 });
 it("só cria conta com comprovante válido",async()=>{
  const deps=mockDependencies(),handle=createCpfAccessHandler(deps);
  const body={
   action:"finish_registration",cpf,email:"a@example.com",phone:"(44) 99999-9999",
   registrationToken:challenge,name:"Pessoa Leitora",password:"Senha123",mode:"individual",
  };
  deps.prepareVerified.mockResolvedValueOnce(null);
  expect((await handle(request(body))).status).toBe(409);
  expect(deps.createAccount).not.toHaveBeenCalled();
  expect(await (await handle(request(body))).json()).toEqual({created:true});
  expect(deps.createAccount).toHaveBeenCalledWith({
   email:"a@example.com",password:"Senha123",name:"Pessoa Leitora",mode:"individual",claim:"opaque-claim",
  });
 });
});
