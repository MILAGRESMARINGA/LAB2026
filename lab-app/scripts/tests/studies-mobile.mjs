import {chromium,devices,expect} from "playwright/test";
const browser=await chromium.launch({executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});
try{
 const screens=[
  ["Galaxy S9+",devices["Galaxy S9+"]],
  ["Pixel 7",devices["Pixel 7"]],
  ["iPhone 13", {...devices["iPhone 13"],defaultBrowserType:"chromium"}],
  ["Xiaomi Redmi Note 12",{viewport:{width:393,height:873},deviceScaleFactor:2.75,isMobile:true,hasTouch:true}],
 ];
 for(const [name,screen] of screens){
  const page=await browser.newPage(screen);
  for(const theme of ["day","night"]){
   await page.goto("http://127.0.0.1:5173/scripts/tests/studies-mobile.html");
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   await page.getByRole("button",{name:"Temas bíblicos",exact:true}).click();
   await page.locator(".study-tile").first().click();
   const dialog=page.getByRole("dialog");
   await expect(dialog).toBeVisible();
   if(!await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))throw Error(name+" leitura transborda");
   await page.screenshot({path:"/tmp/studies-"+name.replace(/[^a-z0-9]/gi,"")+"-"+theme+".png"});
   await page.getByRole("button",{name:"Fechar estudo"}).click();
   await page.getByRole("button",{name:"Formação cristã",exact:true}).click();
   await expect(page.getByRole("region",{name:"Formação cristã contínua"})).toBeVisible();
   await page.getByRole("button",{name:"Tipologia e panoramas",exact:true}).click();
   await page.locator("#bibleproject-book").selectOption("João");
   await expect(page.locator(".book-video-item")).toHaveCount(2);
   if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))throw Error(name+" transborda");
   console.log("PASS",name,theme);
  }
  await page.close();
 }
}finally{await browser.close()}
