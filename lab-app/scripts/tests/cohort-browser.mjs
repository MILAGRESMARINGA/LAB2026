// Runs only against an isolated local Vite endpoint. All RPCs are intercepted;
// any unexpected write or remote request fails this smoke test.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.LAB_PLAYWRIGHT_MODULE||"playwright-core");
const origin="http://127.0.0.1:5176";
const browser=await chromium.launch({executablePath:process.env.LAB_CHROMIUM_PATH||"/tmp/chromium",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
const page=await browser.newPage({viewport:{width:390,height:844}});
page.setDefaultTimeout(7000);
const violations=[],calls=[],pageErrors=[];
const groups=[
 {id:"g1",name:"Grupo de leitura em família",church:null,kind:"family",role:"Líder",is_member:true,can_invite:true,can_manage:true,member_count:22,formed:true,week:37},
 {id:"g2",name:"Grupo de amigos leitores",church:null,kind:"independent",role:"Participante",is_member:true,can_invite:false,can_manage:false,member_count:7,formed:true,week:null},
];
const roster=[{id:"r1",name:"Leitor para teste",role:"Líder",read_today:true,days:6,mine:true,lives:3,xp:273}];
const report={name:groups[0].name,official:false,member_count:22,hierarchy:{},participants:[],members:[],trend:[],day:12,week:38,month:25,previous_week:30,previous_month:27,active:5,inactive:17,consistency:1};
const cohort=group=>({id:"c"+group,gc_id:group,title:"Ciclo histórico de leitura 2027",plan_id:"historica-2027-v1",opened_at:"2026-12-25T12:00:00Z",closed_at:null,outcome:null,totals:{enrolled:3,active:1,completed:1,not_completed:1},
 mine:group==="g1"?{cohort_id:"c"+group,participation:"left_cohort",completed_stages:4,cohort_xp:40}:null,roster:[{reader_id:"id-privado",name:"Nome confidencial"}]});
let available=true;
page.on("pageerror",e=>pageErrors.push(e.message));
await page.route("**/*",async route=>{
 const req=route.request(),url=new URL(req.url());
 if(url.origin!==origin){violations.push("external "+url.origin);return route.abort()}
 if(!url.pathname.startsWith("/rest/v1/rpc/")){
  if(req.method()==="GET"&&!url.pathname.startsWith("/auth/")&&!url.pathname.startsWith("/rest/v1/"))return route.continue();
  violations.push(req.method()+" "+url.pathname);return route.abort();
 }
 const rpc=url.pathname.split("/").at(-1),body=req.postDataJSON();
 calls.push({rpc,body});
 if(rpc==="lab_reading_community"){
  const result={groups_list:{church:null,groups},discover_inbox:[],group_report:report,group_roster:roster,requests:[]}[body.p_action];
  if(result===undefined){violations.push(rpc+":"+body.p_action);return route.abort()}
  return route.fulfill({json:result});
 }
 if(rpc==="lab_reading_cohort_list"){
  assert.ok(["g1","g2"].includes(body.p_gc_id));
  return available?route.fulfill({json:[cohort(body.p_gc_id)]}):route.fulfill({status:404,json:{code:"PGRST202",message:"mock missing RPC"}});
 }
 if(rpc==="lab_reading_cohort_draft_get"&&body.p_group_id==="g1")return route.fulfill({json:{status:"draft",group_id:"g1",title:"Rascunho já registrado",created_at:"2026-12-26"}});
 violations.push(rpc);return route.abort();
});
const exact=(name)=>page.getByRole("button",{name,exact:true});
const cases=[["320",320,640],["360",360,740],["390",390,844],["412",412,915],["desktop",1380,900]];
const shots=process.env.LAB_COHORT_SCREENSHOT_DIR||"/tmp/lab-cohort-ux";
await mkdir(shots,{recursive:true});
async function checkLayouts(role){
 for(const theme of ["night","day"]){
  if(await page.locator("html").getAttribute("data-theme")!==theme)await page.getByRole("button",{name:theme==="day"?/Ativar modo Dia$/:/Ativar modo Noite$/}).click();
  assert.equal(await page.locator("html").getAttribute("data-theme"),theme);
  for(const [label,width,height] of cases){
   await page.setViewportSize({width,height});
   const metrics=await page.locator(".group-cohorts").evaluate(node=>{
    const rect=node.getBoundingClientRect();
    const visible=[...node.querySelectorAll("button,summary,article,dl")].filter(el=>el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
    return {viewport:window.innerWidth,documentWidth:document.documentElement.scrollWidth,cohortLeft:rect.left,cohortRight:rect.right,
     overflow:visible.filter(el=>{const r=el.getBoundingClientRect();return r.left<0||r.right>window.innerWidth+1||el.scrollWidth>el.clientWidth+2}).map(el=>el.tagName+":"+el.textContent.slice(0,45)),
     touch:visible.filter(el=>el.tagName==="BUTTON"||el.tagName==="SUMMARY").every(el=>el.getBoundingClientRect().height>=44)};
   });
   assert.ok(metrics.documentWidth<=width+1,JSON.stringify({role,theme,label,metrics}));
   assert.ok(metrics.cohortLeft>=0&&metrics.cohortRight<=width+1&&metrics.overflow.length===0&&metrics.touch,JSON.stringify({role,theme,label,metrics}));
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
 await page.goto(origin+"/scripts/tests/cohort-browser.html",{waitUntil:"domcontentloaded"});
 await exact(groups[0].name).click();
 await exact("Participantes").waitFor();
 await exact("Turmas").click();
 assert.equal(calls.filter(c=>c.rpc==="lab_reading_cohort_list").length,0,"No read before requested");
 await exact("Consultar turmas registradas").click();
 await page.getByRole("heading",{name:"Ciclo histórico de leitura 2027"}).waitFor();
 assert.ok(!(await page.locator("body").innerText()).includes("Nome confidencial"));
 await exact("Criar turma (rascunho)").click();
 await page.getByText("Rascunho já registrado",{exact:true}).waitFor();
 await page.getByText("Guia da liderança e regras das turmas",{exact:true}).click();
 await checkLayouts("leader");
 await exact("Participantes").click();
 await page.getByText("Convidar pelo WhatsApp",{exact:true}).waitFor();
 await exact("Voltar aos grupos").click();
 await exact(groups[1].name).click();
 await page.getByText("Turmas e acompanhamento do grupo",{exact:true}).click();
 assert.equal(await exact("Criar turma (rascunho)").count(),0);
 available=false;
 await exact("Consultar turmas registradas").click();
 await page.getByText("Consulta de turmas indisponível neste ambiente.",{exact:true}).waitFor();
 available=true;
 await exact("Atualizar registros").click();
 await page.getByRole("heading",{name:"Ciclo histórico de leitura 2027"}).waitFor();
 await page.getByText("Guia da liderança e regras das turmas",{exact:true}).click();
 await checkLayouts("participant");
 assert.deepEqual(violations,[]);
 assert.deepEqual(pageErrors,[]);
 assert.equal(calls.filter(c=>c.rpc==="lab_reading_cohort_list").length,3);
 console.log("PASS 20 layout cases; authentic frontend responses mocked, no remote calls/mutations");
}finally{await browser.close()}
