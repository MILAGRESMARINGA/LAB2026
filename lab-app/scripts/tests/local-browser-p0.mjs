/**
 * Browser P0 regression: free ephemeral Chrome + local Supabase.
 * No production data, no external authentication, no destructive action.
 */
import assert from "node:assert/strict";
import {readFileSync,mkdirSync} from "node:fs";
import {chromium} from "playwright";
import {createClient} from "@supabase/supabase-js";
const env=Object.fromEntries(readFileSync("/tmp/labgame-supabase-ci.env","utf8")
 .split(/\r?\n/).filter(x=>/^[A-Z_]+=/.test(x.trim())).map(s=>{
  const i=s.indexOf("=");return [s.slice(0,i),s.slice(i+1).replace(/^["']|["']$/g,"")];
 }));
assert.match(env.API_URL,/^http:\/\/(?:127\.0\.0\.1|localhost):54321$/);
const admin=createClient(env.API_URL,env.SERVICE_ROLE_KEY||env.SECRET_KEY,
 {auth:{autoRefreshToken:false,persistSession:false}});
const email=`lab-browser-${Date.now()}-${process.pid}@example.test`;
const password="Browser-P0-LABGAME-strong-2026!";
let userId,secondId,browser;
const secondEmail=email.replace("browser-","browser-b-");
const selectTab=(page,name)=>page.getByRole("navigation",{name:"Menu LABGAME"}).getByRole("button",{name,exact:true}).click();
async function enter(page,address){
 await selectTab(page,"Perfil");
 await page.getByLabel("E-mail",{exact:true}).fill(address);
 await page.getByLabel("Senha",{exact:true}).fill(password);
 await page.getByRole("button",{name:"ENTRAR NO LABGAME"}).click();
 await page.getByText(address,{exact:true}).waitFor();
}
async function checkAtlas(page,screen){
 await selectTab(page,"Jornada");
 const trail=page.getByRole("region",{name:"Trilha de leitura",exact:true});
 await trail.waitFor();
 const cta=trail.getByTestId("trail-read");
 await cta.waitFor();
 const startBox=await cta.boundingBox();
 assert.ok(startBox&&startBox.height>=55&&startBox.y>=0&&startBox.y+startBox.height<=page.viewportSize().height,"Daily reading must be large and visible");
 assert.equal(await page.locator("[data-trail-day]").count(),7);
 assert.equal(await page.locator(".journey-world").count(),0);
 await page.screenshot({path:"/tmp/labgame-ux/trail-"+screen+".png"});
 await page.getByRole("button",{name:"Opções",exact:true}).click();
 await page.getByRole("button",{name:/Simplificado/}).click();
 await page.locator('[data-layout="simple"]').waitFor();
 await page.getByTestId("trail-read").waitFor();
 await page.getByRole("button",{name:"Opções",exact:true}).click();
 await page.getByRole("button",{name:/^Trilha/}).click();
 await page.getByTestId("switch-atlas").click();
 const atlas=page.getByRole("region",{name:"Mapa das etapas da Jornada"});
 await atlas.waitFor();
 assert.equal(await atlas.locator("button[data-week-day]").count(),7);
 const read=atlas.getByRole("button",{name:"Ler agora",exact:true});
 await read.waitFor();
 const bounds=await read.boundingBox();
 const viewport=page.viewportSize();
 assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=viewport.width+1&&bounds.y+bounds.height<=viewport.height+1,"Reading button must be in the viewport");
 await atlas.getByRole("button",{name:"Baús"}).click();
 await page.getByRole("dialog",{name:"Meus baús"}).getByText("0 de 66 livros completos").waitFor();
 await page.getByRole("button",{name:"Fechar",exact:true}).click();
 await page.screenshot({path:"/tmp/labgame-ux/atlas-"+screen+".png"});
 await page.getByRole("button",{name:"Ver trilha",exact:true}).click();
 await trail.waitFor();
 await page.getByTestId("trail-read").waitFor();
 await selectTab(page,"Perfil");
}
try{
 const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});
 assert.ifError(error);userId=data.user?.id;assert.ok(userId);
 browser=await chromium.launch({headless:true,executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});
 const page=await browser.newPage({viewport:{width:1380,height:900}});
 page.setDefaultTimeout(20000);
 await page.goto("http://127.0.0.1:5173/",{waitUntil:"domcontentloaded"});
 await page.getByRole("navigation",{name:"Menu LABGAME"})
  .getByRole("button",{name:"Perfil"}).click();
 await page.getByLabel("E-mail",{exact:true}).fill(email);
 await page.getByLabel("Senha",{exact:true}).fill(password);
 await page.getByRole("button",{name:"ENTRAR NO LABGAME"}).click();
 await page.getByText(email,{exact:true}).waitFor();
 const logout=page.getByRole("button",{name:/SAIR DA CONTA/});
 await logout.waitFor({state:"visible"});
 const bounds=await logout.boundingBox();
 assert.ok(bounds&&bounds.width>200&&bounds.height>=40,
  "Logout must be a prominent, touch-friendly button");
 await page.getByText("Seu perfil, suas escolhas").waitFor();
 const preferences=page.locator("details.ps-section").filter({
  has:page.locator("summary", {hasText:"Notificações"})
 });
 await preferences.locator("summary").click();
 const enabled=preferences.getByRole("checkbox",{name:/Quero receber notificações/});
 await enabled.check();
 await preferences.getByRole("checkbox",{name:"Pop-up"}).first().check();
 await preferences.getByRole("button",{name:"SALVAR NOTIFICAÇÕES"}).click();
 await page.getByText(/Preferências de notificações salvas/).waitFor();

 // Cancelling an irreversible action must never erase progress.
 await page.getByRole("button",{name:"ZERAR JORNADA",exact:true}).click();
 await page.getByRole("alertdialog").waitFor();
 await page.getByRole("alertdialog").getByRole("button",{name:"CANCELAR",exact:true}).click();
 assert.equal(await page.getByRole("alertdialog").count(),0);

 mkdirSync("/tmp/labgame-ux",{recursive:true});
 await page.screenshot({path:"/tmp/labgame-ux/profile-desktop.png",fullPage:true});
 const other=await admin.auth.admin.createUser({email:secondEmail,password,email_confirm:true});
 assert.ifError(other.error);secondId=other.data.user?.id;assert.ok(secondId&&secondId!==userId);
 const second=await browser.newPage({viewport:{width:390,height:844}});
 second.setDefaultTimeout(20000);
 await second.goto("http://127.0.0.1:5173/",{waitUntil:"domcontentloaded"});
 await enter(second,secondEmail);
 await checkAtlas(page,"desktop");
 await checkAtlas(second,"mobile");
 await second.getByText(secondEmail,{exact:true}).waitFor();
 await page.getByText(email,{exact:true}).waitFor();
 assert.equal(await second.getByText(email,{exact:true}).count(),0);
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:"/tmp/labgame-ux/profile-mobile.png",fullPage:true});
 const mobileBounds=await logout.boundingBox();
 assert.ok(mobileBounds&&mobileBounds.width>=280&&mobileBounds.height>=40,
  "Logout must remain touch-friendly on a narrow mobile screen");
 await logout.click();
 await page.getByRole("button",{name:"ENTRAR NO LABGAME"}).waitFor();
 await second.reload({waitUntil:"domcontentloaded"});
 await selectTab(second,"Perfil");
 await second.getByText(secondEmail,{exact:true}).waitFor();
 await enter(page,secondEmail);
 assert.equal(await page.getByText(email,{exact:true}).count(),0);
 console.log("PASS: Independent accounts, desktop and mobile atlas, logout isolation and in-place account switch");
 console.log("PASS: Real browser login, visible logout, consent persistence, reset cancellation and mobile layout");
}finally{
 await browser?.close().catch(()=>undefined);
 if(secondId)await admin.auth.admin.deleteUser(secondId).catch(()=>undefined);
 if(userId)await admin.auth.admin.deleteUser(userId).catch(()=>undefined);
}
