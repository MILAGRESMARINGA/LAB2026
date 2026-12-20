import {chromium,devices,expect} from "playwright/test";
const browser=await chromium.launch({executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});
try{
 const screens=[["Galaxy S9+",devices["Galaxy S9+"]],["Pixel 7",devices["Pixel 7"]],["iPhone 13",devices["iPhone 13"]],["Xiaomi Redmi Note 12",{viewport:{width:393,height:873},deviceScaleFactor:2.75,isMobile:true,hasTouch:true}]];
 for(const [name,screen] of screens){
  const page=await browser.newPage(screen);
  await page.route("**/rest/v1/rpc/*",route=>{
   const {p_action,p_data}=route.request().postDataJSON();
   let json=[];
   if(p_action==="my_groups")json=[{id:"group-test",name:"Grupo de leitura",is_member:true,church:"Igreja de teste"}];
   if(p_action==="home")json={me:{alias:"Leitor"}};
   if(p_action==="board")json=p_data.scope==="world"?{entries:[{name:"Leitor",place:1,score:185,mine:true}],page:0,total:1,mine:{name:"Leitor",place:1,score:185,page:0}}:{church:"Igreja de teste",entries:[{name:"Grupo de leitura",place:1,points:185,mine:false}],page:0,total:1};
   return route.fulfill({json});
  });
  for(const theme of ["day","night"]){
   await page.goto("http://127.0.0.1:5173/scripts/tests/rankings-mobile.html");
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   const nav=page.getByRole("group",{name:"Placar que você quer ver"});
   const sizes=await nav.locator("button").evaluateAll(buttons=>buttons.map(button=>{const r=button.getBoundingClientRect();return {y:r.y,w:r.width,h:r.height}}));
   if(sizes.some(s=>Math.abs(s.w-sizes[0].w)>1||s.y!==sizes[0].y||s.h<48))throw Error("Abas desalinhadas");
   await expect(page.getByRole("list",{name:"Meus grupos de leitura"})).toBeVisible();
   await nav.getByRole("button",{name:"Minha igreja",exact:true}).click();
   await expect(page.getByRole("list",{name:"Classificação dos grupos"})).toBeVisible();
   await nav.getByRole("button",{name:"Global",exact:true}).click();
   await expect(page.getByLabel("Sua posição global")).toContainText("185 pontos");
   if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))throw Error("Transbordamento");
   await page.screenshot({path:"/tmp/rankings-"+name.replace(/[^a-z0-9]/gi,"")+"-"+theme+".png"});
   await nav.getByRole("button",{name:"Meus grupos",exact:true}).click();
   console.log("PASS",name,theme);
  }
  await page.close();
 }
}finally{await browser.close()}
