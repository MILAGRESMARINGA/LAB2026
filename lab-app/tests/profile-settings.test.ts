import {beforeEach,describe,expect,it,vi} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
const {getUser,upsert,from,rpc}=vi.hoisted(()=>({
 getUser:vi.fn(),upsert:vi.fn(),from:vi.fn(),rpc:vi.fn()
}));
vi.mock("../src/lib/supabase",()=>({supabase:{auth:{getUser},from,rpc}}));
vi.mock("../src/features/auth",()=>({reauthenticateWithPassword:vi.fn(),signOut:vi.fn()}));
import {
 saveNoticePreferences,saveMemberProfile,resetAllJourneyData,
 EMPTY_MEMBER_PROFILE,DEFAULT_NOTICES,clearReligiousDetails
} from "../src/features/profile-settings";
import {ProfileSettings} from "../src/components/ProfileSettings";

describe("Configurações privadas LABGAME",()=>{
 beforeEach(()=>{
  vi.clearAllMocks();
  getUser.mockResolvedValue({data:{user:{id:"member-one",email:"a@example.org"}},error:null});
  upsert.mockResolvedValue({error:null});
  from.mockImplementation(()=>({upsert}));
  rpc.mockResolvedValue({data:{day:1,total_xp:0},error:null});
 });
 it("inicia notificações desligadas e não promete envios de e-mail ativos",()=>{
  expect(DEFAULT_NOTICES.enabled).toBe(false);
  expect(DEFAULT_NOTICES.email).toBe(false);
  expect(DEFAULT_NOTICES.in_app_popup).toBe(false);
  const html=renderToStaticMarkup(createElement(ProfileSettings,{
   accountEmail:"a@example.org",identity:undefined,signOutPending:false,onSignOut:()=>{},onEmailChanged:()=>{},
   onHelp:()=>{},onSupport:()=>{},onReset:async()=>{},onDeleted:()=>{}
  }));
  expect(html).toContain("Notificações");
  expect(html).toContain("Ritmo e prazo da jornada");
  expect(html).toContain("Pop-up");
  expect(html).toContain("E-mail");
  expect(html).toContain("E-mails automáticos ainda não estão disponíveis");
  expect(html).toContain("Zerar toda a minha jornada");
  expect(html).toContain("Excluir minha conta definitivamente");
  expect(html).toContain("CPF de acesso");
  expect(html).toContain("Dados civis e contatos");
  expect(html).toContain("Escolaridade e qualificações");
  expect(html).toContain("Grupos independentes");
  expect(html).toMatch(/<input[^>]+readonly[^>]+value="a@example.org"/);
  expect(html).not.toMatch(/<details[^>]+\bopen(?=[\s=>])/);
 });
 it("notificações desligadas anulam todos os canais e categorias no banco",async()=>{
  await saveNoticePreferences({
   ...DEFAULT_NOTICES,enabled:false,in_app_popup:true,email:true,
   reading_reminders:true,gc_activity:true,milestones:true
  });
  expect(upsert).toHaveBeenCalledWith({
   user_id:"member-one",enabled:false,in_app_popup:false,email:false,
   reading_reminders:false,gc_activity:false,milestones:false,
   reading_popup:false,reading_email:false,stage_popup:false,stage_email:false,
   gc_popup:false,gc_email:false,achievement_popup:false,achievement_email:false,
   study_popup:false,study_email:false
  },{onConflict:"user_id"});
 });
 it("mantém opções de canal independentes sem habilitar outras categorias",async()=>{
  await saveNoticePreferences({...DEFAULT_NOTICES,enabled:true,
   reading_popup:true,gc_email:true,study_email:true});
  const saved=upsert.mock.calls[0][0];
  expect(saved.reading_popup).toBe(true);
  expect(saved.reading_email).toBe(false);
  expect(saved.gc_email).toBe(true);
  expect(saved.gc_popup).toBe(false);
  expect(saved.study_email).toBe(true);
  expect(saved.achievement_email).toBe(false);
  expect(saved.enabled).toBe(true);
  expect(saved.in_app_popup).toBe(true);
  expect(saved.email).toBe(true);
 });
 it("grava dados ministeriais apenas com consentimento explícito",async()=>{
  await saveMemberProfile("community",{...EMPTY_MEMBER_PROFILE,church_name:"Igreja Exemplo",independent_groups:"Grupo Exemplo"},true);
  expect(upsert.mock.calls[0][0].church_name).toBe("Igreja Exemplo");
  expect(upsert.mock.calls[0][0].religious_data_consent_at).toBeTruthy();
  expect(upsert.mock.calls[0][0].independent_groups).toBe("Grupo Exemplo");
 });
 it("não envia dados religiosos quando o consentimento for retirado",async()=>{
  await saveMemberProfile("community",{
   ...EMPTY_MEMBER_PROFILE,full_name:"Ana da Silva",
   church_name:"Igreja Exemplo",pastor_name:"Pastor",
   ministry_role:"Membro / ovelha",gc_name:"GC Esperança",independent_groups:"Grupo Exemplo"
  },false);
  expect(upsert.mock.calls[0][0].religious_data_consent_at).toBeNull();
  expect(upsert.mock.calls[0][0].church_name).toBeNull();
  expect(upsert.mock.calls[0][0].pastor_name).toBeNull();
  expect(upsert.mock.calls[0][0].ministry_role).toBeNull();
  expect(upsert.mock.calls[0][0].independent_groups).toBeNull();
 });
 it("retirar consentimento também apaga dados sensíveis da interface sem afetar nome e endereço",()=>{
  const cleared=clearReligiousDetails({
   ...EMPTY_MEMBER_PROFILE,full_name:"Pessoa Teste",city:"Maringá",
   church_name:"Igreja Teste",pastor_name:"Nome do pastor",
   ministry_role:"Líder de GC",gc_name:"GC Teste",independent_groups:"Grupo Teste",
   religious_data_consent_at:"2026-10-16T12:00:00.000Z"
  });
  expect(cleared.full_name).toBe("Pessoa Teste");
  expect(cleared.city).toBe("Maringá");
  expect(cleared.church_name).toBe("");
  expect(cleared.pastor_name).toBe("");
  expect(cleared.ministry_role).toBe("");
  expect(cleared.gc_name).toBe("");
  expect(cleared.independent_groups).toBe("");
  expect(cleared.religious_data_consent_at).toBeNull();
 });
 it("recusa apagar jornada se a frase for incorreta, sem acessar o banco",async()=>{
  await expect(resetAllJourneyData("senha-ficticia","ZERAR"))
   .rejects.toThrow("ZERAR JORNADA");
  expect(rpc).not.toHaveBeenCalled();
 });
 it("salva cada seção separadamente e preserva dados preenchidos nas outras",async()=>{
  const profile={...EMPTY_MEMBER_PROFILE,education_level:"superior_completo",qualifications:"Gestão de projetos",
   profession:"Administração",church_name:"Igreja Exemplo",state_code:"pr",postal_code:"87000-000"};
  await saveMemberProfile("education",profile);
  expect(upsert).toHaveBeenLastCalledWith({
   user_id:"member-one",education_level:"superior_completo",profession:"Administração",qualifications:"Gestão de projetos"
  },{onConflict:"user_id"});
  await saveMemberProfile("address",profile);
  expect(upsert.mock.lastCall?.[0]).toMatchObject({postal_code:"87000-000",state_code:"PR"});
  expect(upsert.mock.lastCall?.[0]).not.toHaveProperty("church_name");
  expect(upsert.mock.lastCall?.[0]).not.toHaveProperty("education_level");
 });
});
