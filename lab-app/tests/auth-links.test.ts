import {describe,expect,it} from "vitest";
import {
 recoveryAfterOtpPath,authRouteFromPath,authRedirectError
} from "../src/lib/auth-urls";
describe("P0: links de confirmação e recuperação",()=>{
 it("preserva a mesma origem após código OTP, inclusive em preview/PWA",()=>{
  const path=recoveryAfterOtpPath();
  expect(path).toBe("/auth/reset-password");
  expect(new URL(path,"https://preview.example").origin).toBe("https://preview.example");
  expect(new URL(path,"https://labgame-biblia.vercel.app").pathname).toBe("/auth/reset-password");
  expect(path).not.toContain("https://");
 });
 it("reconhece as páginas de autenticação, inclusive com barra final",()=>{
  expect(authRouteFromPath("/auth/callback")).toBe("callback");
  expect(authRouteFromPath("/auth/callback/")).toBe("callback");
  expect(authRouteFromPath("/auth/reset-password")).toBe("reset");
  expect(authRouteFromPath("/auth/reset-password/")).toBe("reset");
  expect(authRouteFromPath("/")).toBe("none");
  expect(authRouteFromPath("/bible")).toBe("none");
 });
 it("informa que o link expirou usando erros vindos do Supabase",()=>{
  const text=authRedirectError("?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid",""); 
  expect(text).toMatch(/expirou/);
 });
 it("reconhece erros enviados no fragmento de URL",()=>{
  expect(authRedirectError("","#error=access_denied&error_description=Email+link+is+invalid")).toMatch(/inválido/);
 });
 it("não interpreta token de sessão como falha",()=>{
  expect(authRedirectError("","#access_token=abc.def&refresh_token=secret&type=recovery")).toBeNull();
  expect(authRedirectError("?token_hash=somehash&type=email","")).toBeNull();
  expect(authRedirectError("?code=example","")).toBeNull();
 });
 it("não devolve strings arbitrárias ou detalhes de token ao usuário",()=>{
  const msg=authRedirectError("?error_description=secret12345%3A%20something%20wrong","");
  expect(msg).not.toContain("secret12345");
  expect(msg).toContain("link");
 });
});
