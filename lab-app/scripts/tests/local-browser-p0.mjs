import {checkTheme} from "./check-theme.mjs";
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
async function enter(page,address){
 await page.goto("http://127.0.0.1:5173/?tab=profile",{waitUntil:"domcontentloaded"});
 await page.getByRole("button",{name:"Entrar com e-mail",exact:true}).click();
 await page.getByLabel("E-mail",{exact:true}).fill(address);
 await page.getByLabel("Senha",{exact:true}).fill(password);
 await page.getByRole("button",{name:"Entrar no LABGAME"}).click();
 await page.getByText(address,{exact:true}).waitFor();
}
// Exercise the private lists with synthetic rows only, after the real auth checks.
async function cupSmoke(page){
 await selectTab(page,"Ranking");
 const rank=page.getByRole("region",{name:"Ranking",exact:true});
 const click=name=>rank.getByRole("button",{name,exact:true}).click();
 const photo=async name=>{
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Cup fits phone");
  await page.screenshot({path:"/tmp/labgame-ux/cup-"+name+".png"});
 };
 await click("Participar do ranking");
 await rank.getByLabel("Apelido público").fill("Semeador");
 await rank.getByLabel("Estado (opcional)").waitFor({state:"detached"});
 await rank.getByRole("checkbox").check();
 await click("Confirmar inscrição");
 await rank.getByRole("list",{name:"Resultados"}).getByText("Semeador").waitFor();
 await photo("world");
 await click("Mais opções");
 await click("Ver ranking de exemplo");
 const demo=rank.getByRole("region",{name:"Demonstração do ranking",exact:true});
 await demo.getByText("Dados simulados",{exact:true}).waitFor();
 await demo.getByText("1 de 10",{exact:true}).waitFor();
 assert.deepEqual(await demo.getByLabel("Onde disputar").locator("option").allTextContents(),
  ["Individual","Copa das igrejas","Liga dos GCs","Leitores da igreja","Leitores do grupo"]);
 await rank.getByRole("list",{name:"Resultados simulados"}).getByRole("button").first().click();
 await rank.getByRole("dialog").getByText("Perfil fictício",{exact:true}).waitFor();
 await rank.getByRole("dialog").getByRole("button",{name:"Fechar",exact:true}).click();
 await demo.getByLabel("Onde disputar").selectOption("churches");
 await demo.getByText("90 equipes",{exact:true}).waitFor();
 await demo.getByLabel("Onde disputar").selectOption("groups");
 await demo.getByText("100 equipes",{exact:true}).waitFor();
 await demo.getByRole("checkbox",{name:"Só grupos independentes"}).check();
 await demo.getByText("10 equipes",{exact:true}).waitFor();
 await demo.getByRole("list",{name:"Resultados simulados"}).getByRole("button").first().click();
 await demo.getByText("15 leitores",{exact:true}).waitFor();
 await click("Voltar ao placar oficial");
 await rank.getByRole("list",{name:"Resultados"}).getByText("Semeador").waitFor();
 const rankingTabs=rank.getByRole("group",{name:"Modalidade"});
 assert.deepEqual(await rankingTabs.getByRole("button").allTextContents(),["Individual","Liga dos GCs","Copa das igrejas","Minha jornada"]);
 await rank.getByRole("complementary",{name:"Sua colocação",exact:true}).getByText("1º lugar",{exact:true}).waitFor();
 const boardUrl=/\/rest\/v1\/rpc\/lab_cup(?:\?.*)?$/;
 await page.route(boardUrl,route=>{
  const request=route.request().postDataJSON();
  if(request?.p_action!=="board"||request.p_data.scope!=="world")return route.fallback();
  const {page:pageNumber,size}=request.p_data;
  assert.equal(size,10);
  const entries=Array.from({length:size},(_,i)=>{
   const place=pageNumber*size+i+1;
   return {name:"Leitor de teste "+place,place,score:10000-place,days:10,members:0,rate:null,mine:false};
  });
  return route.fulfill({json:{entries,total:150,start:"2026-12-01",page:pageNumber,mine:{name:"Semeador",place:127,page:12,score:123}}});
 });
 await click("Atualizar classificação");
 await rank.getByRole("complementary",{name:"Sua colocação",exact:true}).getByText("127º lugar",{exact:true}).waitFor();
 const officialPages=rank.getByRole("navigation",{name:"Páginas de resultados",exact:true});
 for(let i=0;i<9;i++){
  await officialPages.getByRole("button",{name:"Próxima"}).click();
  await officialPages.getByText(`${i+2} de 10`,{exact:true}).waitFor();
 }
 await rank.getByRole("list",{name:"Resultados",exact:true}).getByText("Leitor de teste 100",{exact:true}).waitFor();
 assert.ok(await officialPages.getByRole("button",{name:"Próxima"}).isDisabled());
 assert.ok(await rank.getByRole("complementary",{name:"Sua colocação",exact:true}).getByText("127º lugar",{exact:true}).isVisible());
 await page.unroute(boardUrl);
 await click("Minha jornada");
 await click("Minha igreja");
 await rank.getByRole("button",{name:"Encontrar minha igreja",exact:true}).waitFor();
 if(await rank.getByLabel("Classificação",{exact:true}).count())throw Error("O ranking inicial exibiu filtros geográficos");
 await click("Mais opções");
 await click("Igrejas, grupos e convites");
 await rank.getByText("Localizar igreja").waitFor();
 await photo("church");
 await click("Voltar");
 await click("Perguntas e duelos");
 await rank.getByText("Responder às 5 perguntas do dia").waitFor();
 await photo("duels");
 await click("Voltar");
 await click("Ranking");
 await click("Minha jornada");
 await rank.getByRole("region",{name:"Meus grupos"}).waitFor();
 await rank.getByText("Minha leitura e conquistas",{exact:true}).click();
 await rank.getByText("Sequência atual").waitFor();
 await photo("personal");
 await click("Minhas conquistas");
 await rank.locator(".prize-select").waitFor();
 await photo("prizes");
 await selectTab(page,"Grupos");
 await page.getByRole("button",{name:"Criar grupo",exact:true}).first().click();
 await page.getByRole("radio",{name:"Grupo independente",exact:true}).waitFor();
 await page.getByRole("radio",{name:"Grupo da igreja",exact:true}).check();
 await page.getByRole("button",{name:"Abrir Minha igreja",exact:true}).click();
 await page.getByText("Cadastrar uma igreja",{exact:true}).click();
 await page.getByLabel("Seu nome de apresentação",{exact:true}).fill("Semeador");
 await page.getByLabel("Nome oficial da igreja",{exact:true}).fill("Igreja do Teste Mobile");
 await page.getByLabel("Cidade",{exact:true}).fill("Maringá");
 await page.getByLabel("Bairro",{exact:true}).fill("Centro");
 await page.getByLabel("Pastor responsável",{exact:true}).fill("Pastor Teste");
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"Cadastrar igreja",exact:true}).click();
 await page.getByText(/Administrador da igreja/).first().waitFor();
 await selectTab(page,"Perfil");
 console.log("PASS: signed-in monthly board, registration, church, duels, progress, awards");
}
async function checkRanking(page){
 const data=json=>({status:200,json});
 const group={id:"abaf8c9d-40b0-4728-a400-df4a75b2960c",name:"Grupo Exemplo",competition_opt_in:true};
 const readers=Array.from({length:11},(_,i)=>({
  participant:["Luísa Alves","Daniel Lima","Maria Santos","Pedro Dias"][i]||"Leitor "+(i+1),
  best_days:7,completed_days:18-i,total_xp:320-i*10
 }));
 const groups="**/rest/v1/reading_groups?*";
 const scores=/\/rest\/v1\/rpc\/lab_(?:game_group|v2_group)_ranking(?:\?.*)?$/;
 const cupHome=/\/rest\/v1\/rpc\/lab_cup(?:\?.*)?$/;
 await page.route(cupHome,async route=>{
  if(route.request().postDataJSON()?.p_action!=="home")return route.fallback();
  const response=await route.fetch();
  if(!response.ok())return route.fulfill({response});
  const home=await response.json();
  await route.fulfill({response,json:{...home,groups:[{id:group.id,name:group.name}]}});
 });
 await page.route(groups,r=>r.fulfill(data([group])));
 await page.route(scores,r=>r.fulfill(data(readers)));
 await selectTab(page,"Ranking");
 const rank=page.getByRole("region",{name:"Ranking",exact:true});
 const classic=async()=>{
  await rank.getByRole("button",{name:"Mais opções"}).click();
  await rank.getByRole("button",{name:/Ranking de leitura do grupo/}).click();
 };
 await classic();
 const next=rank.getByRole("button",{name:"Próxima"});
 await next.waitFor();
 const width=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Ranking fits screen width");
 const visible=async()=>{
  const box=await next.boundingBox();
  const dock=await page.getByRole("navigation",{name:"Menu LABGAME"}).boundingBox();
  assert.ok(box&&dock&&box.y+box.height<=dock.y,"Ranking controls above mobile dock");
  await width();
 };
 const shot=async name=>page.screenshot({path:"/tmp/labgame-ux/ranking-"+name+".png"});
 await visible();
 await shot("night");
 const size=await rank.getByRole("listitem").count();
 assert.ok(size>1&&size<readers.length);
 await next.click();
 await rank.getByText("#"+(size+1),{exact:true}).waitFor();
 await page.getByRole("button",{name:"Ativar modo Dia"}).click();
 await page.getByRole("button",{name:"Ativar modo Noite"}).waitFor();
 await rank.getByText("#"+(size+1),{exact:true}).waitFor();
 await rank.getByRole("button",{name:"Anterior"}).click();
 await shot("day");
 const bible=page.getByRole("navigation",{name:"Menu LABGAME"}).getByRole("button",{name:"Bíblia",exact:true});
 await bible.hover();
 await checkMobileDock(page,"Ranking");
 // Wait for React to apply the new page size before measuring the pager.
 await page.setViewportSize({width:360,height:740});
 await rank.getByText("Mostrando 1 a 3").waitFor();
 await shot("compact");
 await visible();
 await page.setViewportSize({width:320,height:640});
 await rank.getByText("Mostrando 1 a 2").waitFor();
 await shot("small");
 await visible();
 await checkMobileDock(page,"Ranking");
 await page.setViewportSize({width:1380,height:900});
 await rank.getByText("Mostrando 1 a 5").waitFor();
 await width();
 await shot("desktop");
 await page.setViewportSize({width:390,height:844});
 await page.unroute(scores);
 await page.route(scores,r=>r.fulfill(data(readers.slice(0,1))));
 await page.reload({waitUntil:"domcontentloaded"});
 await page.getByRole("button",{name:"Ativar modo Noite"}).waitFor();
 await selectTab(page,"Ranking");
 await classic();
 await rank.getByText("Luísa Alves").waitFor();
 assert.equal(await next.count(),0);
 await shot("one");
 await page.getByRole("button",{name:"Ativar modo Noite"}).click();
 await page.unroute(scores);
 await page.unroute(groups);
 await page.unroute(cupHome);
 console.log("PASS: Ranking pagination, day and night, 320px layout and saved preference");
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
 const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});
 assert.ifError(error);userId=data.user?.id;assert.ok(userId);
 browser=await chromium.launch({headless:true,executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});
 const page=await browser.newPage({viewport:{width:1380,height:900}});
 page.setDefaultTimeout(20000);
 await page.setViewportSize({width:320,height:640});
 for(const tab of ["journey","ranking","studies","bible","groups","profile","help","support"]){
  await page.goto("http://127.0.0.1:5173/?tab="+tab,{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Entre na sua conta"}).waitFor();
  assert.equal(await page.getByRole("navigation",{name:"Menu LABGAME"}).count(),0);
 }
 await page.goto("http://127.0.0.1:5173/?tab=ranking&simulacao=1",{waitUntil:"domcontentloaded"});
 await page.getByText("Dados simulados",{exact:true}).waitFor();
 assert.equal(await page.getByRole("navigation",{name:"Menu LABGAME"}).count(),0);
 await page.getByRole("link",{name:"Voltar ao ranking oficial"}).click();
 await page.getByText("Entre para abrir o ranking oficial.",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Voltar ao acesso"}).click();
 await checkTheme(page,"acesso",false,[".access-page",".access-field input"]);
 const day=page.getByRole("button",{name:/Ativar modo Dia$/});
 assert.equal((await day.innerText()).trim(),"Noite");
 await day.click();
 const night=page.getByRole("button",{name:/Ativar modo Noite$/});
 assert.equal((await night.innerText()).trim(),"Dia");
 await checkTheme(page,"acesso",true,[".access-page",".access-field input"]);
 await night.click();
 await page.getByRole("button",{name:"Experimentar a primeira conquista"}).click();
 const trial=page.getByRole("region",{name:"Primeira conquista simulada"});
 for(let chapter=0;chapter<3;chapter++)await trial.getByRole("button",{name:"Simular confirmação"}).click();
 await trial.getByRole("heading",{name:"Primeira conquista!"}).waitFor();
 await trial.getByRole("button",{name:"Começar minha leitura"}).click();
 await page.getByRole("heading",{name:"Qual é seu nome?"}).waitFor();
 await page.getByRole("button",{name:"Já tenho conta. Entrar"}).click();
 await page.getByRole("button",{name:"Esqueci minha senha"}).click();
 await page.getByRole("heading",{name:"Recuperar senha"}).waitFor();
 await page.getByRole("button",{name:"Voltar ao acesso"}).click();
 await page.setViewportSize({width:1380,height:900});
 await enter(page,email);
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
 await page.getByRole("button",{name:"Entrar no LABGAME"}).waitFor();
 await second.reload({waitUntil:"domcontentloaded"});
 await selectTab(second,"Perfil");
 await second.getByText(secondEmail,{exact:true}).waitFor();
 await enter(page,secondEmail);
 assert.equal(await page.getByText(email,{exact:true}).count(),0);
 await second.getByRole("button",{name:"Ativar modo Dia"}).click();
 for(const [tab,selector] of [["Estudos",".study-library-guide"],["Bíblia",".bible-library"],["Grupos",".group-forms, .gc-league, .game-panel"],["Perfil",".ps-section"],["Jornada",".vt-week"]]){
  await selectTab(second,tab);
  await second.locator(selector).first().waitFor({timeout:5500});
  await checkTheme(second,tab,true,[selector]);
  if(tab==="Estudos"){
   const nav=second.getByRole("navigation",{name:"Menu LABGAME"});
   assert.equal(await nav.locator(".lab-icon-face").count(),6);
   assert.equal(await nav.getByRole("button",{name:"Estudos",exact:true}).getAttribute("aria-current"),"page");
   const guide=second.getByRole("button",{name:/Como ler a Bíblia/});
   assert.notEqual(await guide.evaluate(el=>getComputedStyle(el).boxShadow),"none");
   await guide.click();
   await second.getByRole("dialog",{name:"Como ler a Bíblia"}).waitFor();
   await second.getByRole("button",{name:"Fechar estudo"}).click();
  }
 }
 await selectTab(second,"Perfil");
 const profileActions=second.getByRole("group",{name:"Ajuda e atendimento"});
 await profileActions.getByRole("button",{name:/^Ajuda/}).click();
 await second.locator(".help-search input").waitFor();
 await checkTheme(second,"Ajuda",true,[".help-search input"]);
 await second.getByRole("button",{name:"Perfil",exact:true}).first().click();
 await profileActions.getByRole("button",{name:/^Suporte/}).click();
 await second.getByRole("heading",{name:"Suporte",exact:true}).first().waitFor();
 await second.getByRole("button",{name:"Ativar modo Noite"}).click();
 await cupSmoke(second);
 await checkRanking(second);
 console.log("PASS: Independent accounts, desktop and mobile atlas, logout isolation and in-place account switch");
 console.log("PASS: Real browser login, visible logout, consent persistence, reset cancellation and mobile layout");
}finally{
 await browser?.close().catch(()=>undefined);
 if(secondId)await admin.auth.admin.deleteUser(secondId).catch(()=>undefined);
 if(userId)await admin.auth.admin.deleteUser(userId).catch(()=>undefined);
}
