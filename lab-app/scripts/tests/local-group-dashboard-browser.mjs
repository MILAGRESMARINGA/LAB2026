import assert from "node:assert/strict";
import {mkdir,readFile} from "node:fs/promises";
import {chromium,devices,expect} from "playwright/test";

const browser=await chromium.launch({
 headless:true,
 executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,
 args:["--no-sandbox"],
});
const appUrl=process.env.LAB_BROWSER_BASE_URL||"http://127.0.0.1:5173";
const groupId="10000000-0000-4000-8000-000000000001";
const newGroupId="10000000-0000-4000-8000-000000000002";
const alertId="10000000-0000-4000-8000-000000000004";
const inviteToken="10000000-0000-4000-8000-000000000003";
const names=["Rosa Silva","André Santos","Lia Souza","Mateus Vieira","Helena Martins"];
const report={
 name:"O Caminho de Leitura",official:true,hierarchy:{president:"Gerson Silva",advisor:"Ana Costa"},
 participants:names.slice(2),member_count:5,active:5,inactive:0,consistency:5.4,
 day:80,week:77.1,month:72,previous_week:60,previous_month:65,
 achievements:{medals:2,galardoes:1,talents:28,xp:12500},
 trend:Array.from({length:30},(_,i)=>({date:new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10),percent:i%2===0?60:80})),
 members:names.map((name,i)=>({id:`reader-${i}`,name,role:i===0?"Líder":i===1?"Colíder":"Participante",
  days:4+i%3,last_reading:"2026-10-30",read_today:i!==2,xp:1200+i*50,lives:i===2?2:3})),
};
const screenshots=process.env.LAB_GROUP_SCREENSHOTS_DIR;
if(screenshots)await mkdir(screenshots,{recursive:true});
const checkWidth=async page=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
const shot=async(page,device,scene)=>{
 if(screenshots)await page.screenshot({path:`${screenshots}/${device.replace(/[^A-Za-z0-9]/g,"")}-${scene}.png`,fullPage:true});
};

try{
 for(const device of ["Galaxy S9+","Pixel 7"]){
  for(const role of ["Participante","Líder","Colíder"]){
   const context=await browser.newContext({...devices[device],acceptDownloads:true});
   try{
    await context.addInitScript(()=>{
     Object.defineProperty(Navigator.prototype,"clipboard",{configurable:true,get:()=>({writeText:async url=>{
      document.documentElement.dataset.copiedInvite=url;
     }})});
     Object.defineProperty(navigator,"canShare",{configurable:true,value:({files})=>files?.[0]?.type==="image/png"});
     Object.defineProperty(navigator,"share",{configurable:true,value:async({files})=>{
      document.documentElement.dataset.sharedImage=files[0].type;
     }});
    });
    const page=await context.newPage();
    const runtimeErrors=[];
    const calls=[];
    const manages=role!=="Participante";
    const group={id:groupId,name:report.name,church:null,role,can_invite:manages,can_manage:manages,
     is_member:true,kind:"independent",formed:true,member_count:5,week:77.1,
     official:report.official,hierarchy:report.hierarchy,participants:report.participants};
    let freshGroup;
    let whatsappUrl;
    let dismissed=false;
    let answered=false;
    let locationData;
    let edgeCalled=false;
    await page.route("https://wa.me/**",route=>{whatsappUrl=route.request().url();return route.abort()});
    await page.route("**/functions/v1/group-reading-push",route=>{
     edgeCalled=true;
     assert.equal(route.request().postDataJSON()?.alert,alertId);
     return route.fulfill({json:{sent:0},headers:{"access-control-allow-origin":"*"}});
    });
    await page.route("**/functions/v1/church-registry",route=>{
     const {kind}=route.request().postDataJSON();
     const address={cep:"87010000",street:"Rua das Flores",district:"Centro",number:"12",city:"Maringá",state:"PR"};
     return route.fulfill({json:kind==="cnpj"?{...address,trade:"Igreja Esperança",legal:"Associação Esperança",branches:[]}:address});
    });
    page.on("pageerror",error=>runtimeErrors.push(error.message));
    await page.route("**/rest/v1/rpc/lab_reading_community",async route=>{
     if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{
      "access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST, OPTIONS",
     }});
     const {p_action:action,p_data:params}=route.request().postDataJSON();
     calls.push([action,params]);
     let data;
     if(action==="groups_list")data={church:"Igreja da Teste",groups:freshGroup?[group,freshGroup]:[group]};
     if(action==="discover_inbox")data=manages||answered?[]:[{id:"inbox-ticket",group:"Grupo de Rosa",sender:"Rosa Silva"}];
     if(action==="discover_respond"){assert.equal(params.invite,"inbox-ticket");answered=true;data=true}
     if(action==="registry_link"){locationData=params;data={church:"Igreja Esperança"}}
     if(action==="discover_local_groups"||action==="search")data=[{id:"public-group",name:"GC Esperança",kind:"church",church:"Igreja Esperança",leader:"Rosa Silva",status:null}];
     if(action==="request")data={state:"pending"};
     if(action==="discover_people")data=[{id:"new-reader",name:"Ana Lima",alias:"Aninha"}];
     if(action==="discover_invite_person"){assert.equal(params.reader,"new-reader");data={id:alertId}}

     if(action==="discover_settings")data={code:"ABCDEF",visible:false};
     if(action==="registry_create_church_group"){
      freshGroup={...group,id:newGroupId,name:params.name,kind:params.kind,member_count:1,formed:false,official:false,role:"Líder",can_invite:true,week:0};
      data={id:newGroupId};
     }
     if(action==="group_report"&&params.group===groupId)data=report;
     if(action==="group_report"&&params.group===newGroupId)data={...report,name:freshGroup.name,official:false,member_count:1};
     if(action==="group_roster")data=report.members.map((item,index)=>({...item,mine:index===(manages?0:4)}));
     if(action==="group_push_status")data={enabled:false};
     if(action==="group_alert_inbox")data=dismissed||manages?[]:[{id:alertId,group:report.name}];
     if(action==="group_alert_dismiss"){dismissed=true;data={ok:true}}
     if(action==="group_alert_send"&&params.reader==="reader-2")data={id:alertId,sent:true};
     if(action==="group_whatsapp"&&params.reader==="reader-2")data={phone:"5544999999999"};
     if(action==="requests"&&params.group===groupId)data=[{reader:"pending-reader",name:"Davi Costa"}];
     if(action==="review"&&params.group===groupId)data={ok:true};
     if(action==="group_share_link")data={token:inviteToken,expires:"2099-12-31T22:00:00Z"};
     assert.ok(data,`RPC inesperada: ${action}`);
     await route.fulfill({json:data,headers:{"access-control-allow-origin":"*"}});
    });
    await page.goto(`${appUrl}/scripts/tests/group-dashboard-browser.html`);
    assert.ok(await page.evaluate(()=>/Android/.test(navigator.userAgent)&&navigator.maxTouchPoints>0));
    const list=page.getByRole("list",{name:"Meus grupos",exact:true});
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(page.getByText("Fechar gerenciamento")).toHaveCount(0);
    await expect(page.getByText("Minha igreja",{exact:true})).toHaveCount(0);
    await checkWidth(page);
    await shot(page,device,`lista-${role}`);
    if(manages)await expect(list.getByText("77,1% de leitura na semana")).toBeVisible();
    if(!manages){
     await expect(page.getByRole("heading",{name:"Convites recebidos"})).toBeVisible();
     await page.getByRole("button",{name:device==="Pixel 7"?"Aceitar":"Recusar",exact:true}).tap();
     await expect(page.getByRole("heading",{name:"Convites recebidos"})).toHaveCount(0);
     await page.getByRole("button",{name:"Encontrar grupo"}).tap();
     for(const term of ["A3B2C1","Esperança"]){
      await page.getByLabel("Nome do grupo, igreja, congregação ou código").fill(term);
      await page.getByRole("button",{name:"Buscar",exact:true}).tap();
      await page.getByRole("button",{name:"Solicitar entrada"}).tap();
      await expect(page.getByText("Aguardando aprovação")).toBeVisible();
     }
     for(const branch of [false,true]){
      await page.getByRole("button",{name:"Igreja ou congregação"}).tap();
      await page.getByLabel("CNPJ").fill("17136313000174");
      await page.getByRole("button",{name:"Consultar CNPJ"}).tap();
      await expect(page.getByText("Associação Esperança")).toBeVisible();
      await page.getByRole("button",{name:"Sim",exact:true}).tap();
      if(branch){
       await page.getByRole("button",{name:"Não, frequento outro local"}).tap();
       await page.getByLabel("CEP").fill("87010000");
       await expect(page.getByText(/Rua das Flores/)).toBeVisible();
       await page.getByLabel("Número").fill("42");
       await page.getByLabel("Apelido da congregação").fill("Zona Oito");
       await page.getByRole("button",{name:"Vincular congregação"}).tap();
      }else await page.getByRole("button",{name:"Sim, frequento aqui"}).tap();
      await expect(page.getByText("Etapa 3 de 3")).toBeVisible();
      assert.equal(locationData.key,"17136313000174");
      assert.equal(branch?locationData.nickname:locationData.branch,branch?"Zona Oito":null);
      await page.getByRole("button",{name:"Entrar em um grupo existente"}).tap();
      await expect(page.getByText("GC Esperança",{exact:true})).toBeVisible();
      await checkWidth(page);
      await shot(page,device,branch?"congregacao":"sede");
      await page.getByRole("button",{name:"Concluir",exact:true}).tap();
     }
    }
    await list.getByRole("button",{name:report.name,exact:true}).tap();

    if(!manages){
     await expect(page.getByRole("region",{name:"Lista de participantes"}).getByText("Lia Souza",{exact:true})).toBeVisible();
     await expect(page.getByText("1.300 XP · 2 vidas",{exact:true})).toBeVisible();
     await expect(page.getByText("Ainda não leu",{exact:true})).toBeVisible();
     await expect(page.getByText("Lembrete de O Caminho de Leitura")).toBeVisible();
     await page.getByRole("button",{name:"Dispensar lembrete do grupo"}).tap();
     await expect(page.getByText("Lembrete de O Caminho de Leitura")).toHaveCount(0);
     await expect(page.getByRole("button",{name:"Ir para a leitura"})).toBeVisible();
     await expect(page.getByRole("button",{name:"Sair do grupo"})).toBeVisible();
     await expect(page.getByRole("button",{name:/Configurações|WhatsApp|Excluir grupo|Ações de/})).toHaveCount(0);
     assert.ok(!calls.some(([action])=>action==="group_report"));
     await checkWidth(page);
     await shot(page,device,"detalhe-participante");
     await page.getByRole("button",{name:"Voltar aos grupos"}).tap();
     await page.getByRole("button",{name:"Criar grupo",exact:true}).tap();
     const wizard=page.locator(".group-create-page");
     await expect(page.getByRole("dialog")).toHaveCount(0);
     await expect(wizard.getByText("Etapa 1 de 3")).toBeVisible();
     await expect(wizard.getByRole("button",{name:/^Família/})).toBeVisible();
     await expect(wizard.getByRole("button",{name:/^Independente/})).toBeVisible();
     await shot(page,device,"criar-tipos");
     await wizard.getByRole("button",{name:/^Igreja/}).tap();
     await expect(wizard.getByText("Etapa 2 de 3")).toBeVisible();
     await expect(wizard.getByLabel("Igreja",{exact:true})).toHaveValue("Igreja da Teste");
     await expect(wizard.getByText("Hierarquia",{exact:false})).toHaveCount(0);
     await wizard.getByLabel("Líder",{exact:true}).fill("Rosa Silva");
     await wizard.getByLabel("Pastor",{exact:true}).fill("Pastor Costa");
     await wizard.getByLabel("Nome do grupo").fill("GC da Esperança");
     await wizard.getByRole("button",{name:"Concluir e criar grupo"}).tap();
     await expect(wizard.getByText("Etapa 3 de 3")).toBeVisible();
     await expect(wizard.getByRole("progressbar")).toHaveAttribute("aria-valuenow","3");
     await expect(wizard.getByRole("heading",{name:"Grupo criado!"})).toBeVisible();
     const creation=calls.find(([action])=>action==="registry_create_church_group")?.[1];
     assert.ok(creation?.request);
     assert.deepEqual(creation,{kind:"church",name:"GC da Esperança",linked:true,leader:"Rosa Silva",pastor:"Pastor Costa",request:creation.request});
     await expect(wizard.getByRole("button",{name:"Ir para o grupo"})).toBeVisible();
     await shot(page,device,"criar-concluido");
     await wizard.getByRole("button",{name:"Convidar pelo WhatsApp"}).tap();
     await expect.poll(()=>whatsappUrl).toContain("https://wa.me/?text=");
     const message=new URL(whatsappUrl).searchParams.get("text");
     assert.match(message,/GC da Esperança/);
     assert.ok(message.includes(inviteToken));
    }else{
     const panel=page.getByRole("region",{name:"Painel do Líder",exact:true});
     await panel.locator("summary",{hasText:"Buscar e convidar pessoa"}).tap();
     await panel.getByLabel("Nome, apelido ou celular").fill("Aninha");
     await panel.getByRole("button",{name:"Buscar pessoa"}).tap();
     await expect(panel.getByText("Ana Lima",{exact:true})).toBeVisible();
     await panel.getByRole("button",{name:"Convidar",exact:true}).tap();
     await expect(panel.getByText("Convite enviado.")).toBeVisible();
     const nav=panel.getByRole("group",{name:"Áreas do grupo"});
     await expect(nav.getByRole("button")).toHaveCount(2);
     await expect(panel.getByRole("button",{name:"Configurações"})).toBeVisible();
     await nav.getByRole("button",{name:"Dashboard",exact:true}).tap();
     await expect(panel.getByText("Grupo de Leitura Oficial")).toBeVisible();
     await expect(panel.getByText("Medalhas",{exact:true})).toBeVisible();
     await expect(panel.getByText("Galardão",{exact:true})).toBeVisible();
     await expect(panel.getByText("Talentos",{exact:true})).toBeVisible();
     await expect(panel.getByText("XP",{exact:true})).toBeVisible();
     await panel.getByText("Hierarquia do grupo",{exact:true}).tap();
     await expect(panel.getByText("Gerson Silva")).toBeVisible();
     await expect(panel.getByText("Coordenador de Grupos")).toHaveCount(0);
     await nav.getByRole("button",{name:"Participantes",exact:true}).tap();
     await expect(panel.getByRole("button",{name:"Convidar pelo WhatsApp"})).toBeVisible();
     await expect(panel.getByRole("button",{name:"Gerar imagem para WhatsApp"})).toHaveCount(0);
     await panel.getByRole("button",{name:/Pedidos pendentes/}).tap();
     await expect(panel.getByText("Davi Costa",{exact:true})).toBeVisible();
     await expect(panel.getByRole("button",{name:"Aprovar pedido"})).toBeVisible();
     await expect(panel.getByRole("button",{name:"Recusar pedido"})).toBeVisible();
     await panel.locator('summary[aria-label="Ações de Lia Souza"]').tap();
     await expect(panel.getByRole("button",{name:"Remover do grupo"})).toBeVisible();
     await expect(panel.getByText("1.300 XP · 2 vidas",{exact:true})).toBeVisible();
     await expect(panel.getByRole("button",{name:"Alerta pelo WhatsApp"})).toBeVisible();
     await panel.getByRole("button",{name:"Alerta pelo App"}).tap();
     await expect(panel.getByText("Alerta enviado pelo app.",{exact:true})).toBeVisible();
     await expect(panel.getByRole("button",{name:"Alerta pelo App"})).toBeDisabled();
     assert.ok(edgeCalled);
     await expect(panel.getByText("Co-liderança",{exact:true})).toHaveCount(0);
     await expect(panel.getByRole("button",{name:"Excluir grupo"})).toHaveCount(0);
     await checkWidth(page);
     await shot(page,device,`participantes-${role}`);
     await panel.getByRole("button",{name:"Configurações"}).tap();
     await expect(panel.getByLabel("Nome do grupo")).toBeVisible();
     await expect(panel.getByText("Links de convite",{exact:true})).toBeVisible();
     await expect(panel.getByText("Transferir liderança",{exact:true})).toHaveCount(role==="Líder"?1:0);
     await expect(panel.getByText("Co-liderança",{exact:true})).toHaveCount(role==="Líder"?1:0);
     await expect(panel.getByRole("button",{name:"Excluir grupo"})).toHaveCount(role==="Líder"?1:0);
     await checkWidth(page);
     await shot(page,device,`configuracoes-${role}`);
     await nav.getByRole("button",{name:"Dashboard",exact:true}).tap();
     await panel.getByRole("button",{name:"30 dias",exact:true}).tap();
     await expect(panel.getByRole("list",{name:"Percentual de leitura por dia nos últimos 30 dias"}).getByRole("listitem")).toHaveCount(30);
     await panel.getByRole("button",{name:"Gerar imagem para WhatsApp"}).tap();
     const image=panel.getByRole("img",{name:/Card de O Caminho/});
     await expect(image).toBeVisible();
     await expect.poll(()=>image.evaluate(el=>el.naturalWidth)).toBe(1080);
     await panel.getByRole("button",{name:"Compartilhar imagem"}).tap();
     await expect(page.locator("html")).toHaveAttribute("data-shared-image","image/png");
     const downloadPromise=page.waitForEvent("download");
     await panel.getByRole("link",{name:"Baixar imagem"}).tap();
     const download=await downloadPromise;
     assert.equal(download.suggestedFilename(),"labgame-grupo-de-leitura.png");
     const png=await readFile(await download.path());
     assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
     assert.equal(png.readUInt32BE(16),1080);
     assert.ok(png.readUInt32BE(20)>1080);
     await checkWidth(page);
     await shot(page,device,`dashboard-${role}`);
     await nav.getByRole("button",{name:"Participantes",exact:true}).tap();
     await panel.locator('summary[aria-label="Ações de Lia Souza"]').tap();
     await panel.getByRole("button",{name:"Alerta pelo WhatsApp"}).tap();
     await expect.poll(()=>whatsappUrl).toContain("https://wa.me/5544999999999?text=");
     assert.match(new URL(whatsappUrl).searchParams.get("text"),/Olá, Lia!.*leitura de hoje/);
    }
    assert.deepEqual(runtimeErrors,[]);
    console.log(`PASS ${device}: ${role}, layout, navegação e comandos do papel`);
   }finally{await context.close()}
  }
 }
}finally{await browser.close()}
