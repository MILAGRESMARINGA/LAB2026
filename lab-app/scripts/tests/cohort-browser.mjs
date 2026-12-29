// Isolated local Vite only. Every RPC response is simulated in memory; unexpected
// requests (drafts, progression, account mutation, external network) fail the test.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.LAB_PLAYWRIGHT_MODULE||"playwright-core");
const origin="http://127.0.0.1:5176";
const browser=await chromium.launch({executablePath:process.env.LAB_CHROMIUM_PATH||"/tmp/chromium",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
const violations=[],calls=[],pageErrors=[];
const groupId="g1",groupTitle="Grupo de leitura em família";
const title="Ciclo histórico de leitura 2027";
const actors={leader:{id:"leader-1",name:"Liderança simulada"},participant:{id:"reader-1",name:"Leitor A simulado"},declined:{id:"reader-2",name:"Leitora B simulada"}};
const rpcPrefix="lab_reading_cohort_management_";
const createRpc=rpcPrefix+"create",listRpc=rpcPrefix+"list",requestRpc=rpcPrefix+"request",decideRpc=rpcPrefix+"decide",closeRpc=rpcPrefix+"close";
const now="2026-12-26T12:00:00Z",later="2026-12-26T15:00:00Z";
const listFault=new Map();let createFault=true,requestFault=true;
const records=new Map(),createTokens=new Map();
const history={id:"archived-1",gc_id:groupId,title:"Turma anterior registrada",plan_id:"historica-2027-v1",opened_at:"2026-12-20T12:00:00Z",closed_at:"2026-12-25T12:00:00Z",outcome:"ended_early",totals:{enrolled:3,active:0,completed:1,not_completed:2},mine:null,roster:[{reader_id:"private-id",name:"Nome confidencial histórico"}]};
const group=role=>({id:groupId,name:groupTitle,church:null,kind:"family",role:role==="leader"?"Líder":"Participante",is_member:true,can_invite:role==="leader",can_manage:role==="leader",member_count:3,formed:true,week:37});
const roster=role=>Object.entries(actors).map(([actor,reader])=>({id:reader.id,name:reader.name,role:actor==="leader"?"Líder":"Participante",read_today:true,days:6,mine:actor===role,lives:3,xp:273}));
const report={name:groupTitle,official:false,member_count:3,hierarchy:{},participants:[],members:roster("leader"),trend:[],day:12,week:38,month:25,previous_week:30,previous_month:27,active:2,inactive:1,consistency:1};
const totals=c=>Object.fromEntries(["pending","approved","declined","left_gc","cancelled"].map(status=>[status,[...c.requests.values()].filter(r=>r.status===status).length]));
function response(c,actor){
 const request=c.requests.get(actors[actor].id);
 const mine=request?{status:request.status,requested_at:request.requested_at,decided_at:request.decided_at}:null;
 return {id:c.id,gc_id:c.gc_id,title:c.title,starts_on:c.starts_on,created_at:c.created_at,closed_at:c.closed_at,status:c.status,close_reason:c.status==="closed"?"leader":null,mine,totals:totals(c),
  // Deliberately over-return a synthetic confidential roster to a participant.
  // The frontend must discard it, while the leader receives the legitimate requests.
  requests:actor==="leader"?[...c.requests.values()]:[{reader_id:"private-id",name:"Nome confidencial administrativo",status:"pending",requested_at:now,decided_at:null}]};
}
const err=(route,status,code,message="fixture error")=>route.fulfill({status,json:{code,message,details:null,hint:null}});
const groupData=body=>{assert.deepEqual(body,{p_gc_id:groupId});};
const onlyCohort=body=>{assert.deepEqual(Object.keys(body),["p_cohort_id"]);assert.ok(records.has(body.p_cohort_id));return records.get(body.p_cohort_id)};
async function newActor(actor){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(8000);
 page.on("pageerror",error=>pageErrors.push(`${actor}: ${error.message}`));
 await page.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin){violations.push(`${actor}: external ${url.origin}`);return route.abort()}
  if(!url.pathname.startsWith("/rest/v1/rpc/")){
   if(req.method()==="GET"&&!url.pathname.startsWith("/auth/")&&!url.pathname.startsWith("/rest/v1/"))return route.continue();
   violations.push(`${actor}: ${req.method()} ${url.pathname}`);return route.abort();
  }
  const rpc=url.pathname.split("/").at(-1),body=req.postDataJSON();
  calls.push({actor,rpc,body});
  try{
   if(rpc==="lab_reading_community"){
    const result={groups_list:{church:null,groups:[group(actor)]},discover_inbox:[],group_report:report,group_roster:roster(actor),requests:[]}[body.p_action];
    assert.notEqual(result,undefined,`Unexpected community action ${body.p_action}`);
    assert.ok(["groups_list","discover_inbox","group_report","group_roster","requests"].includes(body.p_action));
    return route.fulfill({json:result});
   }
   if(rpc===listRpc){
    groupData(body);
    switch(listFault.get(actor)){
     case "missing":return err(route,404,"PGRST202");
     case "forbidden":return err(route,403,"42501");
     case "error":return err(route,500,"XX000");
     case "malformed":return route.fulfill({json:[{id:"invalid"}]});
     default:return route.fulfill({json:[...records.values()].map(c=>response(c,actor))});
    }
   }
   if(rpc===createRpc){
    assert.equal(actor,"leader");assert.deepEqual(Object.keys(body).sort(),["p_gc_id","p_request_id","p_starts_on","p_title"]);
    assert.equal(body.p_gc_id,groupId);assert.equal(body.p_title,title);assert.match(body.p_starts_on,/^\d{4}-\d{2}-\d{2}$/);
    assert.match(body.p_request_id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    const existing=createTokens.get(body.p_request_id);
    if(existing){assert.equal(existing.starts_on,body.p_starts_on);return route.fulfill({json:response(existing,actor)})}
    if(createFault){createFault=false;return err(route,500,"XX000")}
    const c={id:"managed-cycle-1",gc_id:groupId,title:body.p_title,starts_on:body.p_starts_on,created_at:now,closed_at:null,status:"scheduled",requests:new Map([[actors.leader.id,{reader_id:actors.leader.id,name:actors.leader.name,status:"approved",requested_at:now,decided_at:now}]])};
    assert.equal(records.size,0,"Retry must never register a duplicate cohort");records.set(c.id,c);createTokens.set(body.p_request_id,c);
    return route.fulfill({json:response(c,actor)});
   }
   if(rpc===requestRpc){
    assert.notEqual(actor,"leader");const c=onlyCohort(body);assert.notEqual(c.status,"closed");
    if(actor==="participant"&&requestFault){requestFault=false;return err(route,403,"42501")}
    const r={reader_id:actors[actor].id,name:actors[actor].name,status:"pending",requested_at:now,decided_at:null};
    assert.equal(c.requests.has(r.reader_id),false,"No repeated request accepted by fixture");c.requests.set(r.reader_id,r);
    return route.fulfill({json:r});
   }
   if(rpc===decideRpc){
    assert.equal(actor,"leader");assert.deepEqual(Object.keys(body).sort(),["p_approve","p_cohort_id","p_reader_id"]);
    const c=records.get(body.p_cohort_id);assert.ok(c&&c.status!=="closed");const r=c.requests.get(body.p_reader_id);assert.equal(r?.status,"pending");assert.equal(typeof body.p_approve,"boolean");
    r.status=body.p_approve?"approved":"declined";r.decided_at=later;
    return route.fulfill({json:r});
   }
   if(rpc===closeRpc){
    assert.equal(actor,"leader");const c=onlyCohort(body);assert.notEqual(c.status,"closed");c.status="closed";c.closed_at=later;
    return route.fulfill({json:response(c,actor)});
   }
   if(rpc==="lab_reading_cohort_reader_state"){
    const c=onlyCohort(body);assert.equal(c.requests.get(actors[actor].id)?.status,"approved");return route.fulfill({json:{code:"reader_disabled"}});
   }
   if(rpc==="lab_reading_cohort_list"){
    groupData(body);return route.fulfill({json:[history]});
   }
   throw Error(`Unexpected RPC ${rpc}`);
  }catch(error){violations.push(`${actor}: ${error.message}`);return route.abort()}
 });
 return page;
}
const exact=(page,name)=>page.getByRole("button",{name,exact:true});
const managed=page=>page.locator(".managed-cohorts");
const card=page=>managed(page).locator(".managed-cohort-card").filter({hasText:title});
const cardButton=page=>card(page).locator(".managed-cohort-open");
const waitText=(page,value)=>page.getByText(value,{exact:true}).waitFor();
const countRpc=rpc=>calls.filter(c=>c.rpc===rpc).length;
const refresh=async page=>{await exact(page,"Atualizar turmas").click();await page.waitForFunction(()=>!document.querySelector(".managed-cohort-refresh")?.disabled)};
const cases=[["320",320,640],["360",360,740],["390",390,844],["412",412,915],["desktop",1380,900]];
const shots=process.env.LAB_COHORT_SCREENSHOT_DIR||"/tmp/lab-cohort-management-ux";
await mkdir(shots,{recursive:true});
async function openShortcut(page,actor){
 await page.goto(origin+"/scripts/tests/cohort-browser.html",{waitUntil:"domcontentloaded"});
 const shortcut=page.getByRole("button",{name:`Turmas de leitura · ${groupTitle}`});
 await shortcut.waitFor();
 assert.equal(calls.filter(c=>c.actor===actor&&c.rpc===listRpc).length,0,"No cohort query in group list");
 await shortcut.click();
 await page.getByRole("heading",{name:"Turmas de leitura",exact:true}).waitFor();
 await page.waitForFunction(()=>!document.querySelector(".managed-cohort-refresh")?.disabled);
 if(actor==="leader")assert.equal(await exact(page,"Turmas").getAttribute("aria-pressed"),"true");
 else assert.equal(await page.locator(".group-cohort-participant").getAttribute("open"),"");
 assert.equal(calls.filter(c=>c.actor===actor&&c.rpc===listRpc).length,1,"Shortcut directly loads management");
 assert.equal(await page.getByText(/Criar turma \(rascunho\)/).count(),0);
}
async function checkLayouts(page,role){
 for(const theme of ["night","day"]){
  if(await page.locator("html").getAttribute("data-theme")!==theme)await page.getByRole("button",{name:theme==="day"?/Ativar modo Dia$/:/Ativar modo Noite$/}).click();
  assert.equal(await page.locator("html").getAttribute("data-theme"),theme);
  for(const [label,width,height] of cases){
   await page.setViewportSize({width,height});
   const metrics=await page.locator(".group-cohorts").evaluate(node=>{
    const rect=node.getBoundingClientRect();
    const visible=[...node.querySelectorAll("button,summary,article,dl,input,form,li")].filter(el=>el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
    return {viewport:window.innerWidth,documentWidth:document.documentElement.scrollWidth,cohortLeft:rect.left,cohortRight:rect.right,
     overflow:visible.filter(el=>{const r=el.getBoundingClientRect();return r.left<0||r.right>window.innerWidth+1||el.scrollWidth>el.clientWidth+2}).map(el=>el.tagName+":"+el.textContent.slice(0,45)),
     short:visible.filter(el=>["BUTTON","SUMMARY","INPUT"].includes(el.tagName)&&el.getBoundingClientRect().height<43.5).map(el=>el.tagName+":"+el.textContent.slice(0,45))};
   });
   assert.ok(metrics.documentWidth<=width+1,JSON.stringify({role,theme,label,metrics}));
   assert.ok(metrics.cohortLeft>=0&&metrics.cohortRight<=width+1&&metrics.overflow.length===0&&metrics.short.length===0,JSON.stringify({role,theme,label,metrics}));
   if(role==="leader"){
    const tabs=await page.locator(".group-area-nav button").evaluateAll(nodes=>nodes.map(n=>({x:n.getBoundingClientRect().x,right:n.getBoundingClientRect().right,height:n.getBoundingClientRect().height,width:n.clientWidth,scroll:n.scrollWidth,text:n.textContent.trim(),selected:n.getAttribute("aria-pressed")==="true",contrast:(()=>{
     const css=getComputedStyle(n);
     const luminance=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
     const a=luminance(css.color),b=luminance(css.backgroundColor);
     return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    })()})));
    assert.deepEqual(tabs.map(t=>t.text),["Participantes","Dashboard","Turmas"]);
    assert.ok(tabs.every(t=>t.x>=0&&t.right<=width+1&&t.height>=44&&t.scroll<=t.width+2&&(!t.selected||t.contrast>=4.5)),JSON.stringify({role,theme,label,tabs}));
   }
   if(label==="320"||label==="desktop")await page.screenshot({path:`${shots}/${role}-${theme}-${label}.png`,fullPage:true});
   console.log("PASS",role,theme,label);
  }
 }
}
try{
 const leader=await newActor("leader"),participant=await newActor("participant"),declined=await newActor("declined");
 listFault.set("leader","missing");await openShortcut(leader,"leader");
 await waitText(leader,"A gestão efetiva de turmas ainda não está instalada neste ambiente. Nenhuma turma foi criada.");
 assert.equal(await exact(leader,"Criar turma de leitura").count(),0);assert.equal(countRpc(createRpc),0);
 listFault.set("leader","forbidden");await refresh(leader);await waitText(leader,"Você não tem acesso às turmas deste grupo.");
 listFault.set("leader","error");await refresh(leader);await waitText(leader,"Não foi possível consultar as turmas.");
 listFault.set("leader","malformed");await refresh(leader);await waitText(leader,"Não foi possível consultar as turmas.");
 listFault.delete("leader");await refresh(leader);await waitText(leader,"Nenhuma turma registrada neste grupo.");
 await exact(leader,"Criar turma de leitura").click();
 const form=leader.locator(".managed-cohort-form");await form.waitFor();
 assert.equal(await exact(leader,"Criar turma").isEnabled(),false);
 await leader.getByLabel("Nome da turma").fill(title);
 const starts=leader.getByLabel("Data de início");assert.equal(await exact(leader,"Criar turma").isEnabled(),false);
 await starts.fill("2000-01-01");await exact(leader,"Criar turma").click();assert.equal(countRpc(createRpc),0,"Past date cannot be submitted");
 const min=await starts.getAttribute("min");assert.match(min,/^\d{4}-\d{2}-\d{2}$/);
 const future=new Date(min+"T00:00:00Z");future.setUTCDate(future.getUTCDate()+7);const startsOn=future.toISOString().slice(0,10);
 await starts.fill(startsOn);
 await exact(leader,"Criar turma").click();await waitText(leader,"Não foi possível confirmar a ação no servidor. Atualize a lista antes de tentar novamente.");
 await leader.waitForFunction(()=>!document.querySelector(".managed-cohort-refresh")?.disabled);
 assert.equal(records.size,0);assert.equal(await leader.getByLabel("Nome da turma").inputValue(),title);assert.equal(await starts.inputValue(),startsOn);
 await exact(leader,"Criar turma").click();await waitText(leader,"Turma criada e registrada.");await card(leader).waitFor();
 assert.equal(countRpc(createRpc),2);const creates=calls.filter(c=>c.rpc===createRpc);assert.equal(creates[0].body.p_request_id,creates[1].body.p_request_id);
 assert.equal(creates[1].body.p_starts_on,startsOn);assert.equal(records.size,1);assert.equal([...records.values()][0].requests.size,1,"Creator is enrolled automatically");
 assert.match(await card(leader).innerText(),new RegExp(startsOn.split("-").reverse().join("/")));assert.equal(await cardButton(leader).getAttribute("aria-expanded"),"true");
 await openShortcut(participant,"participant");await openShortcut(declined,"declined");
 for(const page of [participant,declined]){
  await cardButton(page).click();assert.equal(await exact(page,"Criar turma de leitura").count(),0);assert.equal(await exact(page,"Encerrar turma").count(),0);
  assert.equal(await managed(page).getByText("Nome confidencial administrativo",{exact:true}).count(),0);
 }
 await exact(participant,"Solicitar inscrição na turma").click();await waitText(participant,"Você não tem autorização para esta ação.");
 await participant.waitForFunction(()=>!document.querySelector(".managed-cohort-refresh")?.disabled);
 assert.equal([...records.values()][0].requests.size,1);
 await exact(participant,"Solicitar inscrição na turma").click();await waitText(participant,"Aguardando aprovação.");
 await exact(declined,"Solicitar inscrição na turma").click();await waitText(declined,"Aguardando aprovação.");
 for(const page of [participant,declined]){assert.equal(await exact(page,"Solicitar inscrição na turma").count(),0);assert.equal(await exact(page,"Aprovar").count(),0);assert.equal(await exact(page,"Recusar").count(),0)}
 assert.equal([...records.values()][0].requests.size,3);await refresh(leader);
 const items=leader.locator(".managed-cohort-roster li");await items.filter({hasText:actors.participant.name}).waitFor();await items.filter({hasText:actors.declined.name}).waitFor();
 assert.equal(await exact(leader,"Aprovar").count(),2);assert.equal(await exact(leader,"Recusar").count(),2);
 // Exercise old records only on explicit request; no competitor engine APIs.
 assert.equal(countRpc("lab_reading_cohort_list"),0);await leader.getByText("Registros de turmas anteriores",{exact:true}).click();await exact(leader,"Consultar turmas registradas").click();await leader.getByRole("heading",{name:history.title}).waitFor();
 assert.equal(await leader.getByText("Nome confidencial histórico",{exact:true}).count(),0);
 await leader.getByText("Guia da liderança e regras das turmas",{exact:true}).click();
 await exact(leader,"Criar turma de leitura").click();await form.waitFor();
 await checkLayouts(leader,"leader");await form.getByRole("button",{name:"Cancelar",exact:true}).click();
 await participant.getByText("Guia da liderança e regras das turmas",{exact:true}).click();await checkLayouts(participant,"participant");
 await items.filter({hasText:actors.participant.name}).getByRole("button",{name:"Aprovar",exact:true}).click();await waitText(leader,"Inscrição aprovada.");
 await items.filter({hasText:actors.declined.name}).getByRole("button",{name:"Recusar",exact:true}).click();await waitText(leader,"Pedido recusado.");
 await refresh(participant);await refresh(declined);
 assert.match(await card(participant).innerText(),/Você: Inscrição aprovada/);assert.match(await card(declined).innerText(),/Você: Pedido recusado/);
 assert.deepEqual(totals([...records.values()][0]),{pending:0,approved:2,declined:1,left_gc:0,cancelled:0});
 assert.equal(countRpc("lab_reading_cohort_reader_state"),0);
 await exact(participant,"Acessar leitura da turma").click();
 await waitText(participant,"A leitura competitiva ainda não foi liberada neste ambiente.");
 assert.equal(await exact(participant,"Começar no Dia 1").count(),0);
 await checkLayouts(participant,"reader");
 await exact(leader,"Encerrar turma").click();await exact(leader,"Confirmar encerramento").waitFor();
 await leader.locator(".managed-cohort-confirm").getByRole("button",{name:"Cancelar",exact:true}).click();assert.equal(countRpc(closeRpc),0);
 await exact(leader,"Encerrar turma").click();await exact(leader,"Confirmar encerramento").click();await waitText(leader,"Turma encerrada.");
 await leader.waitForFunction(()=>!document.querySelector(".managed-cohort-refresh")?.disabled);assert.match(await card(leader).innerText(),/Encerrada/);
 for(const page of [participant,declined]){await refresh(page);assert.match(await card(page).innerText(),/Encerrada/);assert.equal(await exact(page,"Solicitar inscrição na turma").count(),0)}
 assert.equal(await exact(leader,"Encerrar turma").count(),0);assert.equal(await exact(leader,"Aprovar").count(),0);assert.equal(await exact(leader,"Recusar").count(),0);
 assert.deepEqual(totals([...records.values()][0]),{pending:0,approved:2,declined:1,left_gc:0,cancelled:0},"Closing preserves decisions");
 await exact(leader,"Participantes").click();await waitText(leader,"Convidar pelo WhatsApp");
 await exact(leader,"Voltar aos grupos").click();await exact(leader,groupTitle).waitFor();
 for(const page of [leader,participant,declined])assert.match(await page.locator(".xp-counter").innerText(),/273 XP/);
 assert.deepEqual(violations,[]);assert.deepEqual(pageErrors,[]);
 assert.equal(countRpc(createRpc),2);assert.equal(countRpc(requestRpc),3);assert.equal(countRpc(decideRpc),2);assert.equal(countRpc(closeRpc),1);assert.equal(countRpc("lab_reading_cohort_list"),1);
 assert.ok(calls.every(c=>["lab_reading_community","lab_reading_cohort_list","lab_reading_cohort_reader_state",listRpc,createRpc,requestRpc,decideRpc,closeRpc].includes(c.rpc)));
 console.log("PASS management: shortcut, unavailable/forbidden/error/malformed, create retry, two participant requests, approve/decline, close confirmation, historical read and 30 layout cases. In-memory RPC fixture only; no draft, unauthorized progression or external request.");
}catch(error){
 console.error("Fixture failures",JSON.stringify({violations,pageErrors,calls:calls.slice(-12),records:[...records.values()].map(c=>({id:c.id,status:c.status,totals:totals(c)}))}));
 for(const [i,page] of browser.contexts().flatMap(context=>context.pages()).entries()){
  console.error("Page",i,(await page.locator("body").innerText()).slice(0,2000));
  await page.screenshot({path:`${shots}/failure-${i}.png`,fullPage:true}).catch(()=>{});
 }
 throw error;
}finally{await browser.close()}
