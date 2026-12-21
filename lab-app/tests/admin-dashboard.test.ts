// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {decodeAdminDashboard} from "../src/features/admin-dashboard";
import {AdminDashboard,AdminDashboardLink} from "../src/components/AdminDashboard";
import {AccountAccess} from "../src/components/AccountAccess";
import {rememberAccessDestination,accessAfterVerification} from "../src/lib/auth-urls";
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{rpc}}));
it("falha de forma segura e só exibe contadores conhecidos",()=>{
 expect(decodeAdminDashboard({allowed:"true"})).toEqual({status:"unavailable"});
 expect(decodeAdminDashboard({allowed:false,counts:{auth_total:100}})).toEqual({status:"denied"});
 expect(decodeAdminDashboard({allowed:true,counts:{auth_total:3,emails:["privado@example.com"],reading_runs_v1:-1,active_gcs:0}})).toEqual({status:"allowed",counts:{auth_total:3,active_gcs:0}});
});
it("mantém o destino administrativo na verificação sem abrir cadastro administrativo",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const host=document.createElement("div");const root=createRoot(host);
 try{
  rememberAccessDestination("admin");
  expect(accessAfterVerification()).toContain("tab=admin");
  await act(async()=>root.render(createElement(AccountAccess,{adminLogin:true,initialMode:"signup"})));
  expect(host.querySelector("h1")?.textContent).toBe("Acesso administrativo");
  expect(host.textContent?.includes("Primeiro acesso")).toBe(false);
 }finally{await act(()=>root.unmount());sessionStorage.clear();vi.unstubAllGlobals()}
});
it.each([true,false])("respeita a permissão do servidor %j no Perfil e na rota direta",async allowed=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 rpc.mockResolvedValue({data:{allowed,counts:{auth_total:12,non_admin_users:11,email:"privado@example.com"}},error:null});
 const host=document.createElement("div");document.body.append(host);
 const root=createRoot(host);
 try{
  await act(async()=>root.render(createElement("div",null,createElement(AdminDashboardLink),createElement(AdminDashboard,{theme:"night",themeControl:null}))));
  expect(Boolean(host.querySelector('a[href="/admin"]'))).toBe(allowed);
  expect(host.textContent?.includes("Contas cadastradas")).toBe(allowed);
  expect(host.textContent?.includes("Sua conta não tem acesso administrativo.")).toBe(!allowed);
  expect(host.textContent).not.toContain("privado@example.com");
  expect(host.querySelector('button[type="submit"]')).toBeNull();
  expect(rpc).toHaveBeenCalledWith("lab_admin_dashboard",{p_action:"access"});
  expect(rpc).toHaveBeenCalledWith("lab_admin_dashboard",{p_action:"overview"});
 }finally{await act(()=>root.unmount());host.remove();vi.unstubAllGlobals();rpc.mockReset()}
});
