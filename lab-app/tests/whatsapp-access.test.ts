import {beforeEach,describe,expect,it,vi} from "vitest";
import {brazilianMobile,formatBrazilianMobile,formatCpf,validCpf} from "../src/domain/brazilian-access";

const {main,temporary}=vi.hoisted(()=>({
 main:{auth:{setSession:vi.fn(),signInWithPassword:vi.fn()}},
 temporary:{auth:{signUp:vi.fn(),signInWithOtp:vi.fn(),verifyOtp:vi.fn(),updateUser:vi.fn(),signOut:vi.fn()}}
}));
vi.mock("../src/lib/supabase",()=>({createIsolatedAuthClient:()=>temporary,supabase:main}));
import {createWhatsAppAccess} from "../src/features/whatsapp-access";

const phone="+5544990000000";
const user={id:"test-user",phone_confirmed_at:"2026-12-15T12:00:00Z"};
const session={access_token:"temporary-access",refresh_token:"temporary-refresh"};

beforeEach(()=>{
 vi.resetAllMocks();
 temporary.auth.signUp.mockResolvedValue({data:{user},error:null});
 temporary.auth.signInWithOtp.mockResolvedValue({error:null});
 temporary.auth.verifyOtp.mockResolvedValue({data:{user,session},error:null});
 temporary.auth.updateUser.mockResolvedValue({data:{user},error:null});
 temporary.auth.signOut.mockResolvedValue({error:null});
 main.auth.setSession.mockResolvedValue({error:null});
});

describe("CPF and Brazilian mobile",()=>{
 it("formats CPF and checks both verification digits",()=>{
  const example="12345678909";
  expect(formatCpf(example)).toBe("123.456.789-09");
  expect(validCpf(example)).toBe(true);
  expect(validCpf("123.456.789-00")).toBe(false);
  expect(validCpf("111.111.111-11")).toBe(false);
  expect(validCpf("123.456.789")).toBe(false);
 });
 it("normalizes Brazilian mobile numbers without accepting fake DDDs or landlines",()=>{
  expect(formatBrazilianMobile(phone)).toBe("(44) 99000-0000");
  expect(brazilianMobile("(44) 99000-0000")).toBe(phone);
  expect(brazilianMobile("(55) 99000-0000")).toBe("+5555990000000");
  expect(brazilianMobile("(00) 99000-0000")).toBeNull();
  expect(brazilianMobile("(44) 3000-0000")).toBeNull();
  expect(brazilianMobile("+1 4499000000")).toBeNull();
 });
});

describe("WhatsApp signup and password recovery",()=>{
 it("requests WhatsApp and only adopts a session after phone confirmation",async()=>{
  const access=createWhatsAppAccess();
  await access.register(phone,"Leitor", "Senha123");
  expect(temporary.auth.signUp).toHaveBeenCalledWith({phone,password:"Senha123",options:{
   channel:"whatsapp",data:{display_name:"Leitor",preferred_mode:"individual"}
  }});
  expect(main.auth.setSession).not.toHaveBeenCalled();
  await access.confirmCode(phone,"927184",true);
  expect(temporary.auth.verifyOtp).toHaveBeenCalledWith({phone,token:"927184",type:"sms"});
  expect(main.auth.setSession).toHaveBeenCalledWith(session);
 });
 it("rejects signup misconfigured to skip phone verification",async()=>{
  temporary.auth.signUp.mockResolvedValue({data:{user,session},error:null});
  await expect(createWhatsAppAccess().register(phone,"Leitor","Senha123")).rejects.toThrow("indisponível");
  expect(temporary.auth.signOut).toHaveBeenCalledWith({scope:"local"});
  expect(main.auth.setSession).not.toHaveBeenCalled();
 });
 it("recovers the existing account in isolation and never creates a new one",async()=>{
  const access=createWhatsAppAccess();
  await access.requestCode(phone);
  expect(temporary.auth.signInWithOtp).toHaveBeenCalledWith({phone,options:{channel:"whatsapp",shouldCreateUser:false}});
  await access.confirmCode(phone,"927184",false);
  await access.resetPassword("Nova4321");
  expect(temporary.auth.updateUser).toHaveBeenCalledWith({password:"Nova4321"});
  expect(temporary.auth.signOut).toHaveBeenCalledWith({scope:"local"});
  expect(main.auth.setSession).not.toHaveBeenCalled();
  expect(temporary.auth.signUp).not.toHaveBeenCalled();
 });
 it("does not carry over an unverified phone session",async()=>{
  temporary.auth.verifyOtp.mockResolvedValue({data:{user:{id:user.id},session},error:null});
  await expect(createWhatsAppAccess().confirmCode(phone,"927184",true)).rejects.toThrow("confirmar o celular");
  expect(main.auth.setSession).not.toHaveBeenCalled();
 });
});
