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
   if(name==="Galaxy S9+"||name==="Pixel 7"){
    const tracks=[["Primeiros passos na fé",6],["Teologia Sistemática",8],["Vida e Caráter Cristão",6]];
    for(const [track,count] of tracks){
     await page.getByRole("button",{name:new RegExp(track)}).click();
     await expect(page.getByText("Roteiro inicial de estudo",{exact:false})).toHaveCount(0);
     const lessons=page.getByRole("button",{name:/· Abrir estudo$/});
     await expect(lessons).toHaveCount(count);
     const titles=(await lessons.allTextContents()).map(label=>label.replace(/ · Abrir estudo$/,""));
     await lessons.first().click();
     for(const [i,title] of titles.entries()){
      const reading=page.getByRole("dialog",{name:title,exact:true});
      await expect(reading).toBeVisible();
      await expect(reading.locator("article h3")).toHaveCount(6);
      await expect(reading.locator("blockquote").first()).toBeAttached();
      await expect(reading.getByText("Encontro "+(i+1)+" de "+count,{exact:true})).toBeVisible();
      await expect(reading.locator("article h3").first()).toBeInViewport();
      const last=reading.locator("article section").last().locator("li").last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      if(!await reading.evaluate(el=>el.scrollWidth<=el.clientWidth+1))throw Error(name+" "+track+" encontro "+(i+1)+" transborda");
      if(i<titles.length-1)await reading.getByRole("button",{name:"Próximo estudo"}).click();
      else await expect(reading.getByRole("button",{name:"Próximo estudo"})).toHaveCount(0);
     }
     await page.getByRole("button",{name:"Estudo anterior"}).click();
     await expect(page.getByRole("dialog",{name:titles[count-2],exact:true})).toBeVisible();
     await page.getByRole("button",{name:"Fechar estudo"}).click();
    }
   }
   await page.getByRole("button",{name:"Tipologia e panoramas",exact:true}).click();
   await page.locator("#bibleproject-book").selectOption("João");
   await expect(page.locator(".book-video-item")).toHaveCount(2);
   if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))throw Error(name+" transborda");
   console.log("PASS",name,theme);
  }
  await page.close();
 }
}finally{await browser.close()}
