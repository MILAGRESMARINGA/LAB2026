import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {afterEach,expect,it,vi} from "vitest";
afterEach(()=>{vi.unstubAllEnvs();vi.resetModules()});
it("exibe somente a caixa configurada, sem telefone ou WhatsApp de suporte",async()=>{
 vi.stubEnv("VITE_LABGAME_SUPPORT_EMAIL"," suporte+qa@labgame.example ");
 const {SupportEmail}=await import("../src/components/SupportEmail");
 const html=renderToStaticMarkup(createElement(SupportEmail));
 expect(html).toContain('href="mailto:suporte+qa@labgame.example?subject=Suporte%20LABGAME"');
 expect(html).not.toMatch(/wa\.me|tel:|99818/);
 expect(html).toContain("Não envie sua senha");
});
it.each(["","pessoa@example.com?bcc=outro@example.com","a@b","a..b@example.com"])("não inventa contato com configuração inválida %j",async email=>{
 vi.stubEnv("VITE_LABGAME_SUPPORT_EMAIL",email);
 const {SupportEmail}=await import("../src/components/SupportEmail");
 const html=renderToStaticMarkup(createElement(SupportEmail));
 expect(html).toContain("indisponível");
 expect(html).not.toMatch(/href=|mailto:|wa\.me|tel:/);
});
