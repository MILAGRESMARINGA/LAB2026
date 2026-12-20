import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {describe,expect,it} from "vitest";
const read=(relative:string)=>readFileSync(fileURLToPath(new URL(relative,import.meta.url)),"utf8");
describe("LABGAME instalado como app",()=>{
 const manifest=JSON.parse(read("../public/manifest.webmanifest"));
 const serviceWorker=read("../public/sw.js");
 const html=read("../index.html");
 it("configura PWA em português e modo aplicativo",()=>{
  expect(manifest.lang).toBe("pt-BR");
  expect(manifest.name).toContain("LABGAME");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.length).toBeGreaterThan(0);
  expect(html).toContain('rel="manifest"');
 });
 it("mantém o escopo da aplicação na própria origem",()=>{
  expect(manifest.start_url).toBe("/");
  expect(manifest.scope).toBe("/");
  expect(serviceWorker).toContain("url.origin!==self.location.origin");
 });
 it("não guarda APIs, XP ou tokens no armazenamento de páginas offline",()=>{
  expect(serviceWorker).toContain('request.method!=="GET"');
  expect(serviceWorker).toContain('url.pathname.startsWith("/assets/")');
  expect(serviceWorker).not.toContain("supabase.co");
  expect(serviceWorker).not.toContain("localStorage");
 });
 it("disponibiliza ícone vetorial com identidade LABGAME",()=>{
  const icon=read("../public/icons/labgame.svg");
  expect(icon).toContain("<svg");
  expect(icon).toContain("Bíblia e chama");
 });
});

it("exibe o push do grupo e abre a Jornada na mesma origem",async()=>{
 const {runInNewContext}=await import("node:vm");
 const handlers:Record<string,(event:Record<string,unknown>)=>void>={};
 const {vi}=await import("vitest");
 const notify=vi.fn(async()=>undefined);
 const openWindow=vi.fn(async()=>undefined);
 const close=vi.fn();
 const host="https://labgame-biblia.vercel.app";
 runInNewContext(read("../public/sw.js"),{URL,self:{
  location:{origin:host},
  registration:{showNotification:notify},
  clients:{matchAll:async()=>[],openWindow},
  addEventListener:(name:string,handler:(event:Record<string,unknown>)=>void)=>{handlers[name]=handler},
 }});
 const pending:Promise<unknown>[]=[];
 const waitUntil=(promise:Promise<unknown>)=>pending.push(promise);
 handlers.push({data:{json:()=>({kind:"group-reading"})},waitUntil});
 handlers.notificationclick({notification:{data:{kind:"group-reading"},close},waitUntil});
 await Promise.all(pending);
 expect(notify).toHaveBeenCalledWith("Hora da leitura · LABGAME",expect.objectContaining({silent:false}));
 expect(close).toHaveBeenCalledOnce();
 expect(openWindow).toHaveBeenCalledWith(host+"/?tab=journey");
});
