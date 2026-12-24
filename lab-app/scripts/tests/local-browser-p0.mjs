import {createLocalAccount} from "./local-auth-fixture.mjs";
import {checkTheme} from "./check-theme.mjs";
/**
 * Browser P0 regression: free ephemeral Chrome + local Supabase.
 * No production data, no external authentication, no destructive action.
 */
import assert from "node:assert/strict";
import {readFileSync,mkdirSync} from "node:fs";
import {chromium,expect} from "playwright/test";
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
const accountTab=page=>page.getByRole("tab",{name:"Conta",exact:true}).click();
const noticeSection=page=>page.locator("details.ps-section").filter({
 has:page.locator("summary",{hasText:/^Notificações$/}),
});
const localCpfAccess=new URL("/functions/v1/labgame-cpf-access",env.API_URL).href;

async function newPage(viewport){
 const page=await browser.newPage({viewport});
 page.setDefaultTimeout(20000);
 // Kong runs without edge-runtime in CI. Forward only this local endpoint to the real function.
 await page.route(localCpfAccess,async route=>{
  const request=route.request();
  const headers={...request.headers(),"cf-connecting-ip":"192.0.2.10"};
  const response=await route.fetch({url:"http://127.0.0.1:8000/",headers});
  await route.fulfill({response});
 });
 return page;
}
const selectTab=(page,name)=>page.getByRole("navigation",{name:"Menu LABGAME"}).getByRole("button",{name,exact:true}).click();
async function checkMobileDock(page,selected){
 const dock=page.getByRole("navigation",{name:"Menu LABGAME"});
 const states=await dock.getByRole("button").evaluateAll(buttons=>buttons.map(button=>{
  const box=button.getBoundingClientRect();
  const icon=button.querySelector("svg").getBoundingClientRect();
  return {
   label:button.textContent.trim(),active:button.getAttribute("aria-current")==="page",
   background:getComputedStyle(button).backgroundColor, width:box.width,height:box.height,
   centerOffset:Math.abs(box.left+box.width/2-icon.left-icon.width/2)
  };
 }));
 assert.equal(states.length,6,"All six mobile destinations are visible");
 assert.deepEqual(states.filter(item=>item.active).map(item=>item.label),[selected]);
 assert.ok(states.every(item=>Math.abs(item.width-states[0].width)<=1&&item.height>=48&&item.centerOffset<=1),
  "Mobile dock should distribute centered icons evenly, with independent tap targets");
 const bounds=await dock.boundingBox();
 const last=await dock.getByRole("button",{name:"Perfil",exact:true}).boundingBox();
 assert.ok(bounds&&last&&bounds.x+bounds.width-last.x-last.width<=8,"Mobile dock has no empty seventh column");
 const current=states.find(item=>item.active);
 assert.ok(current&&states.every(item=>item.active||item.background!==current.background),
  "Touch or hover on a neighbor should never show a second active tab");
}
const seenChurchIntro=new Set();
async function enter(page,address){
 await page.goto("http://127.0.0.1:5173/?tab=profile",{waitUntil:"domcontentloaded"});
 await page.getByLabel("CPF ou e-mail",{exact:true}).fill(address);
 await page.getByLabel("Senha",{exact:true}).fill(password);
 await page.getByRole("button",{name:"Entrar no LABGAME"}).click();
 if(!seenChurchIntro.has(address)){await page.getByRole("heading",{name:"Você frequenta ou é membro de uma igreja?"}).waitFor();await page.getByRole("button",{name:"Continuar sem vincular",exact:true}).click();seenChurchIntro.add(address)}
 await page.getByText(address,{exact:true}).waitFor();
}
async function checkPublicRanking(page){
 const demo=page.getByRole("region",{name:"Demonstração do ranking",exact:true});
 await demo.getByText("Dados simulados",{exact:true}).waitFor();
 await demo.getByText("1 de 10",{exact:true}).waitFor();
 assert.equal(await page.getByRole("navigation",{name:"Menu LABGAME"}).count(),0);
 assert.deepEqual(await demo.getByLabel("Onde disputar").locator("option").allTextContents(),
  ["Individual","Copa das igrejas","Liga dos GCs","Leitores da igreja","Leitores do grupo"]);
 await demo.getByRole("list",{name:"Resultados simulados"}).getByRole("button").first().click();
 await demo.getByRole("dialog").getByText("Perfil fictício",{exact:true}).waitFor();
 await demo.getByRole("dialog").getByRole("button",{name:"Fechar",exact:true}).click();
 await demo.getByLabel("Onde disputar").selectOption("churches");
 await demo.getByText("90 equipes",{exact:true}).waitFor();
 await demo.getByLabel("Onde disputar").selectOption("groups");
 await demo.getByText("100 equipes",{exact:true}).waitFor();
 await demo.getByRole("checkbox",{name:"Só grupos independentes"}).check();
 await demo.getByText("10 equipes",{exact:true}).waitFor();
 await demo.getByRole("list",{name:"Resultados simulados"}).getByRole("button").first().click();
 await demo.getByText("15 leitores",{exact:true}).waitFor();
 await page.getByRole("link",{name:"Voltar ao ranking oficial"}).click();
 await page.getByText("Entre para abrir o ranking oficial.",{exact:true}).waitFor();
 await page.getByRole("heading",{name:"Entre na sua conta"}).waitFor();
}

async function createReadingGroup(page,name){
 await selectTab(page,"Grupos");
 await page.getByRole("button",{name:"Criar grupo",exact:true}).click();
 const wizard=page.locator(".group-create-page");
 await wizard.getByRole("button",{name:/^Independente/}).click();
 await wizard.getByLabel("Nome do grupo",{exact:true}).fill(name);
 await wizard.getByRole("button",{name:"Concluir e criar grupo",exact:true}).click();
 await wizard.getByRole("heading",{name:"Grupo criado!",exact:true}).waitFor();
 await wizard.getByRole("button",{name:"Convidar pelo WhatsApp",exact:true}).waitFor();
 await wizard.getByRole("progressbar").getAttribute("aria-valuenow").then(value=>assert.equal(value,"3"));
 await wizard.getByRole("button",{name:"Ir para o grupo",exact:true}).click();
 const dashboard=page.getByRole("region",{name:"Painel do Líder",exact:true});
 await dashboard.getByText("Em formação",{exact:true}).waitFor();
 await dashboard.getByRole("button",{name:"Dashboard",exact:true}).click();
 await dashboard.getByRole("button",{name:"Gerar imagem para WhatsApp",exact:true}).waitFor();
 await page.screenshot({path:"/tmp/labgame-ux/leader-dashboard.png"});
 console.log("PASS: Three-step group creation and leader dashboard against the disposable Supabase");
}

async function checkRanking(page,groupName){
 const rank=page.getByRole("region",{name:"Ranking",exact:true});
 const list=rank.getByRole("list",{name:"Classificação dos integrantes"});
 const group=rank.getByRole("list",{name:"Meus grupos de leitura"}).getByRole("button",{name:new RegExp(groupName)});
 const month=rank.getByRole("button",{name:"Este mês",exact:true});
 const week=rank.getByRole("button",{name:"Esta semana",exact:true});
 const pager=rank.getByRole("navigation",{name:"Páginas da classificação"});
 const next=pager.getByRole("button",{name:"Próxima",exact:true});
 const previous=pager.getByRole("button",{name:"Anterior",exact:true});

 await selectTab(page,"Ranking");
 await rank.getByRole("button",{name:"Global",exact:true}).click();
 const global=rank.getByRole("region",{name:"Classificação global"});
 await global.getByRole("button",{name:"Participar do ranking global"}).click();
 const alias="Leitor "+Date.now().toString(36);
 await rank.getByLabel("Apelido público único").fill(alias);
 await rank.getByRole("checkbox").check();
 await rank.getByRole("button",{name:"Confirmar inscrição"}).click();
 await expect(global.getByLabel("Sua posição global")).toContainText(alias);
 await global.getByLabel("Temporada").selectOption("week");
 await expect(global.getByLabel("Sua posição global")).toContainText(alias);
 for(const [device,width,height] of [["galaxy-s9",360,740],["pixel-7",412,915]]){
  await page.setViewportSize({width,height});
  await expect(global.getByRole("heading",{name:"Top 100"})).toBeVisible();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Global fits "+device);
  await page.screenshot({path:"/tmp/labgame-ux/global-"+device+".png"});
 }
 await page.setViewportSize({width:390,height:844});
 await rank.getByRole("button",{name:"Meus grupos",exact:true}).click();
 await group.click();
 await expect(list.locator("li[data-mine=true]").getByRole("button",{name:/^Ver desempenho de /})).toBeVisible();
 await expect(list.getByRole("listitem")).toHaveCount(1);
 await expect(pager).toHaveCount(0);
 await expect(month).toHaveAttribute("aria-pressed","true");

 // Use synthetic board rows only to exercise pagination and contrast beyond the real fixture.
 const entries=Array.from({length:13},(_,index)=>({
  reader:String(index),name:"Leitor de teste "+(index+1),mine:index===0,leader:index===0,
  points:500-index,days:10,place:index+1,can_view:false,
 }));
 const rpc=new URL("/rest/v1/rpc/lab_reading_community",env.API_URL).href;
 await page.route(rpc,route=>{
  const request=route.request().postDataJSON();
  if(request?.p_action!=="performance_group_board")return route.fallback();
  const {page:pageNumber,period}=request.p_data;
  assert.ok(["week","month"].includes(period));
  return route.fulfill({json:{
   name:groupName,total:entries.length,can_hide:false,hidden:false,
   entries:entries.slice(pageNumber*12,(pageNumber+1)*12),
  }});
 });
 await week.click();
 await expect(week).toHaveAttribute("aria-pressed","true");
 await expect(list.getByRole("listitem")).toHaveCount(12);
 await expect(pager.getByText("1 de 2",{exact:true})).toBeVisible();
 await expect(previous).toBeDisabled();
 await next.click();
 await expect(pager.getByText("2 de 2",{exact:true})).toBeVisible();
 await expect(list.getByText("13º",{exact:true})).toBeVisible();
 await expect(next).toBeDisabled();
 await page.getByRole("button",{name:/Ativar modo Dia$/}).click();
 await page.getByRole("button",{name:/Ativar modo Noite$/}).waitFor();
 await expect(list.getByText("13º",{exact:true})).toBeVisible();
 await previous.click();
 await expect(list.getByRole("listitem")).toHaveCount(12);

 for(const [name,width,height] of [["mobile",390,844],["compact",360,740],["small",320,640],["desktop",1380,900]]){
  await page.setViewportSize({width,height});
  await pager.scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Ranking fits screen width");
  if(name!=="desktop")await checkMobileDock(page,"Ranking");
  await page.screenshot({path:"/tmp/labgame-ux/ranking-"+name+".png"});
 }

 await page.setViewportSize({width:390,height:844});
 await page.unroute(rpc);
 await page.reload({waitUntil:"domcontentloaded"});
 await page.getByRole("button",{name:/Ativar modo Noite$/}).waitFor();
 await selectTab(page,"Ranking");
 await group.click();
 await expect(list.getByRole("listitem")).toHaveCount(1);
 await expect(pager).toHaveCount(0);
 console.log("PASS: Private ranking, pagination, theme persistence and 320px layout");
}
async function checkAtlas(page,screen){
 await page.evaluate(()=>localStorage.setItem("labgame.journey.layout.v1","atlas"));
 await selectTab(page,"Jornada");
 const trail=page.getByRole("region",{name:"Trilha de leitura",exact:true});
 await trail.waitFor();
 const cta=trail.getByTestId("trail-read");
 await cta.waitFor();
 const startBox=await cta.boundingBox();
 assert.ok(startBox&&startBox.height>=55&&startBox.y>=0&&startBox.y+startBox.height<=page.viewportSize().height,"Daily reading must be large and visible");
 assert.equal(await page.locator("[data-trail-day]").count(),7);
 assert.equal(await page.locator(".journey-world").count(),0);
 const current=trail.locator("button.vt-node");
 const face=current.locator(".vt-face");
 const startingTheme=await page.locator("html").getAttribute("data-theme");
 for(const theme of ["day","night"]){
  const toggle=page.getByRole("button",{name:theme==="day"?/Ativar modo Dia$/:/Ativar modo Noite$/});
  if(await toggle.count())await toggle.click();
  const rest=await face.evaluate(el=>getComputedStyle(el).boxShadow);
  assert.match(rest,/9px/,"The available stage must have depth in "+theme+" mode");
  await current.hover();
  await page.mouse.down();
  await face.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)));
  assert.notEqual(await face.evaluate(el=>getComputedStyle(el).boxShadow),rest);
  await page.mouse.move(1,1);
  await page.mouse.up();
 }
 if(startingTheme==="day")await page.getByRole("button",{name:/Ativar modo Dia$/}).click();
 if(screen==="mobile"){
  await current.scrollIntoViewIfNeeded();
  const bounds=await current.boundingBox();
  assert.ok(bounds);
  const touch=await page.context().newCDPSession(page);
  await touch.send("Emulation.setTouchEmulationEnabled",{enabled:true});
  await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2}]});
  await trail.locator("button.vt-node[data-pressed]").waitFor();
  await touch.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
  await trail.locator("button.vt-node[data-pressed]").waitFor({state:"detached"});
  await touch.send("Emulation.setTouchEmulationEnabled",{enabled:false});
  await touch.detach();
 }
 assert.equal(await trail.locator(".vt-locked button.vt-node").count(),0);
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
 await page.reload({waitUntil:"domcontentloaded"});
 await selectTab(page,"Jornada");
 await trail.waitFor();
 assert.equal(await page.locator(".journey-world").count(),0,"Reloading must return to the trail even after exploring the map");
 await page.getByTestId("trail-read").waitFor();
 await selectTab(page,"Perfil");
}
try{
 const {data,error}=await createLocalAccount(admin,{email,password});
 assert.ifError(error);userId=data.user?.id;assert.ok(userId);
 browser=await chromium.launch({headless:true,executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});
 const page=await newPage({width:1380,height:900});
 await page.setViewportSize({width:320,height:640});
 for(const tab of ["journey","ranking","studies","bible","groups","profile","help","support"]){
  await page.goto("http://127.0.0.1:5173/?tab="+tab,{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Entre na sua conta"}).waitFor();
  assert.equal(await page.getByRole("navigation",{name:"Menu LABGAME"}).count(),0);
 }
 await page.goto("http://127.0.0.1:5173/?tab=ranking&simulacao=1",{waitUntil:"domcontentloaded"});
 await checkPublicRanking(page);
 await checkTheme(page,"acesso",false,[".access-page",".access-field input"]);
 const day=page.getByRole("button",{name:/Ativar modo Dia$/});
 assert.equal((await day.innerText()).trim(),"Noite");
 await day.click();
 const night=page.getByRole("button",{name:/Ativar modo Noite$/});
 assert.equal((await night.innerText()).trim(),"Dia");
 await checkTheme(page,"acesso",true,[".access-page",".access-field input"]);
 await night.click();
 assert.equal(await page.getByRole("button",{name:"Experimentar a primeira conquista"}).count(),0);
 assert.equal(await page.getByRole("button",{name:"Entrar com e-mail",exact:true}).count(),0);
 await page.getByRole("button",{name:"Primeiro acesso",exact:true}).click();
 await page.getByRole("heading",{name:"Informe seu CPF",exact:true}).waitFor();
 await page.getByRole("button",{name:"Já tenho conta. Entrar"}).click();
 await page.getByRole("button",{name:"Esqueci minha senha"}).click();
 await page.getByRole("heading",{name:"Recuperar senha"}).waitFor();
 await page.getByRole("button",{name:"Já tenho conta. Entrar"}).click();
 await page.setViewportSize({width:1380,height:900});
 await enter(page,email);
 await accountTab(page);
 const logout=page.getByRole("button",{name:"Sair da conta",exact:true});
 await logout.waitFor({state:"visible"});
 const bounds=await logout.boundingBox();
 assert.ok(bounds&&bounds.width>200&&bounds.height>=40,
  "Logout must be a prominent, touch-friendly button");
 const security=page.locator(".account-security");
 await security.getByRole("heading",{name:"Segurança da conta",exact:true}).waitFor();
 const changeEmail=security.getByRole("button",{name:"Alterar e-mail",exact:true});
 await changeEmail.click();
 await security.getByLabel("Novo e-mail",{exact:true}).waitFor();
 await changeEmail.click();
 const preferences=noticeSection(page);
 await preferences.locator("summary").click();
 const enabled=preferences.getByRole("checkbox",{name:/Quero receber notificações/});
 await enabled.check();
 await preferences.getByRole("checkbox",{name:"Pop-up"}).first().check();
 await preferences.getByRole("button",{name:"Salvar notificações",exact:true}).click();
 await page.getByText("Preferências salvas.",{exact:true}).waitFor();

 // Cancelling an irreversible action must never erase progress.
 await page.locator("summary",{hasText:/^Privacidade e controle de dados$/}).click();
 await page.getByRole("button",{name:"Zerar jornada",exact:true}).click();
 await page.getByRole("alertdialog").waitFor();
 await page.getByRole("alertdialog").getByRole("button",{name:"CANCELAR",exact:true}).click();
 assert.equal(await page.getByRole("alertdialog").count(),0);

 mkdirSync("/tmp/labgame-ux",{recursive:true});
 await page.screenshot({path:"/tmp/labgame-ux/profile-desktop.png",fullPage:true});
 const other=await createLocalAccount(admin,{email:secondEmail,password});
 assert.ifError(other.error);secondId=other.data.user?.id;assert.ok(secondId&&secondId!==userId);
 const second=await newPage({width:390,height:844});
 await enter(second,secondEmail);
 await checkAtlas(page,"desktop");
 await checkAtlas(second,"mobile");
 await second.getByText(secondEmail,{exact:true}).waitFor();
 await page.getByText(email,{exact:true}).waitFor();
 assert.equal(await second.getByText(email,{exact:true}).count(),0);
 await page.setViewportSize({width:390,height:844});
 await accountTab(page);
 const savedPreferences=noticeSection(page);
 if(await savedPreferences.getAttribute("open")===null)await savedPreferences.locator("summary").click();
 await expect(savedPreferences.getByRole("checkbox",{name:/Quero receber notificações/})).toBeChecked();
 await page.screenshot({path:"/tmp/labgame-ux/profile-mobile.png",fullPage:true});
 const mobileBounds=await logout.boundingBox();
 assert.ok(mobileBounds&&mobileBounds.width>=280&&mobileBounds.height>=40,
  "Logout must remain touch-friendly on a narrow mobile screen");
 await logout.click();
 await page.getByRole("button",{name:"Entrar no LABGAME"}).waitFor();
 await second.reload({waitUntil:"domcontentloaded"});
 await selectTab(second,"Perfil");
 await second.getByText(secondEmail,{exact:true}).waitFor();
 await enter(page,secondEmail);
 assert.equal(await page.getByText(email,{exact:true}).count(),0);
 await second.getByRole("button",{name:/Ativar modo Dia$/}).click();
 for(const [tab,selector] of [["Estudos",".daily-studies-panel"],["Bíblia",".bible-library"],["Grupos",".reading-community"],["Perfil",".profile-page"],["Jornada",".vt-week"]]){
  await selectTab(second,tab);
  await second.locator(selector).first().waitFor({timeout:5500});
  await checkTheme(second,tab,true,[selector]);
  if(tab==="Estudos"){
   const nav=second.getByRole("navigation",{name:"Menu LABGAME"});
   assert.equal(await nav.locator(".lab-icon-face").count(),6);
   assert.equal(await nav.getByRole("button",{name:"Estudos",exact:true}).getAttribute("aria-current"),"page");
   await second.getByRole("heading",{name:"Pão Diário",exact:true}).waitFor();
   await second.getByRole("button",{name:"Temas bíblicos",exact:true}).click();
   await second.getByRole("button",{name:/^A criação e a Palavra/}).click();
   await second.getByRole("dialog",{name:"A criação e a Palavra",exact:true}).waitFor();
   await second.getByRole("button",{name:"Fechar estudo"}).click();
  }
 }
 await selectTab(second,"Perfil");
 await accountTab(second);
 const profileActions=second.getByRole("region",{name:"Atendimento",exact:true});
 await profileActions.getByRole("button",{name:/^Ajuda/}).click();
 await second.locator(".help-search input").waitFor();
 await checkTheme(second,"Ajuda",true,[".help-search input"]);
 await selectTab(second,"Perfil");
 await accountTab(second);
 await profileActions.getByRole("button",{name:/^Suporte/}).click();
 await second.getByRole("heading",{name:"Suporte",exact:true}).first().waitFor();
 await second.getByRole("button",{name:/Ativar modo Noite$/}).click();
 const groupName="Grupo do Teste Mobile";
 await createReadingGroup(second,groupName);
 await checkRanking(second,groupName);
 console.log("PASS: Independent accounts, desktop and mobile atlas, logout isolation and in-place account switch");
 console.log("PASS: Real browser login, visible logout, consent persistence, reset cancellation and mobile layout");
}finally{
 await browser?.close().catch(()=>undefined);
 if(secondId)await admin.auth.admin.deleteUser(secondId).catch(()=>undefined);
 if(userId)await admin.auth.admin.deleteUser(userId).catch(()=>undefined);
}
