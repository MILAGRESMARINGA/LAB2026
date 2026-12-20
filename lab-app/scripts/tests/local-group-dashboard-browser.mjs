import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium,devices,expect} from "playwright/test";

const browser=await chromium.launch({
 headless:true,
 executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,
 args:["--no-sandbox"],
});
const appUrl=process.env.LAB_BROWSER_BASE_URL||"http://127.0.0.1:5173";
const groupId="10000000-0000-4000-8000-000000000001";
const names=["Rosa Silva","André Santos","Lia Souza","Mateus Vieira","Helena Martins"];
const report={
 name:"O Caminho de Leitura",official:true,hierarchy:{president:"Gerson Silva",advisor:"Ana Costa"},
 participants:names.slice(2),member_count:5,active:5,inactive:0,consistency:5.4,
 day:80,week:77.1,month:72,previous_week:60,previous_month:65,
 trend:Array.from({length:30},(_,i)=>({date:new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10),percent:i%2===0?60:80})),
 members:names.map((name,i)=>({id:`reader-${i}`,name,role:i===0?"Líder":i===1?"Colíder":"Participante",
  days:4+i%3,last_reading:"2026-10-30",read_today:i!==4})),
};

try{
 for(const [device,role] of [["Galaxy S9+","Líder"],["Pixel 7","Colíder"]]){
  const context=await browser.newContext({...devices[device],acceptDownloads:true});
  try{
   await context.addInitScript(()=>{
    Object.defineProperty(navigator,"canShare",{configurable:true,value:({files})=>files?.[0]?.type==="image/png"});
    Object.defineProperty(navigator,"share",{configurable:true,value:async({files})=>{
     document.documentElement.dataset.sharedImage=files[0].type;
    }});
   });
   const page=await context.newPage();
   const runtimeErrors=[];
   page.on("pageerror",error=>runtimeErrors.push(error.message));
   await page.route("**/rest/v1/rpc/lab_reading_community",async route=>{
    if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{
     "access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST, OPTIONS",
    }});
    const body=route.request().postDataJSON();
    const data=body.p_action==="my_groups"?[
     {id:groupId,name:report.name,church:null,role,can_invite:true,can_manage:true,is_member:true,
      official:report.official,hierarchy:report.hierarchy,participants:report.participants},
    ]:body.p_action==="dashboard"&&body.p_data.group===groupId?report:null;
    assert.ok(data,`RPC inesperada: ${body.p_action}`);
    await route.fulfill({json:data,headers:{"access-control-allow-origin":"*"}});
   });
   await page.goto(`${appUrl}/scripts/tests/group-dashboard-browser.html`);
   assert.ok(await page.evaluate(()=>/Android/.test(navigator.userAgent)&&navigator.maxTouchPoints>0));
   await page.getByRole("button",{name:"Abrir Painel do Líder"}).tap();
   const panel=page.getByRole("region",{name:"Painel do Líder",exact:true});
   await expect(panel.getByText("Grupo de Leitura Oficial")).toBeVisible();
   await expect(panel.getByText("Gerson Silva")).toBeVisible();
   await expect(panel.locator("header").getByText("Coordenador de Grupos")).toHaveCount(0);
   await expect(panel.getByRole("button",{name:"Definir como colíder"})).toHaveCount(role==="Líder"?3:0);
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
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(runtimeErrors,[]);
   if(process.env.LAB_GROUP_SCREENSHOTS_DIR){
    await page.screenshot({path:`${process.env.LAB_GROUP_SCREENSHOTS_DIR}/${device.replace(/[^A-Za-z0-9]/g,"")}.png`,fullPage:true});
   }
   console.log(`PASS ${device}: ${role}, gráficos, campos opcionais, PNG e compartilhamento`);
  }finally{await context.close();}
 }
}finally{await browser.close();}
