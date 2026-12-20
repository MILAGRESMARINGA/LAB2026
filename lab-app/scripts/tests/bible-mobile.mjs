import {chromium,devices,expect} from "playwright/test";
const browser=await chromium.launch({executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});
try{
 for(const device of ["Galaxy S9+","Pixel 7"]){
  const page=await browser.newPage(devices[device]);
  page.setDefaultTimeout(8000);
  await page.route("**/rest/v1/**",route=>route.fulfill({json:route.request().url().includes("lab_reader_chapters")?[{chapter_id:"1:1"},{chapter_id:"1:2"}]:[]}));
  for(const theme of ["day","night"]){
   await page.goto("http://127.0.0.1:5173/scripts/tests/bible-mobile.html");
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   const text=page.locator(".bible-verse-scroll");
   await expect(text.locator("[data-verse-number]").last()).toHaveAttribute("data-verse-number","31");
   if(!await text.evaluate(el=>el.clientHeight>=el.scrollHeight-1&&document.documentElement.scrollWidth<=innerWidth+1))throw Error("Capítulo cortado");
   await page.getByLabel("Ajustes de leitura").click();
   await page.getByLabel("Aumentar fonte").click();
   await page.getByLabel("Fechar opções").click();
   await page.getByLabel("Buscar nos capítulos").click();
   await expect(page.locator("#bible-verse-query")).toBeVisible();
   await page.getByRole("button",{name:"Próximo"}).click();
   await expect(page.locator("#bible-chapter-select")).toHaveValue("1:2");
   await page.getByRole("button",{name:"Anterior"}).click();
   await page.getByRole("button",{name:"Panorama",exact:true}).click();
   await page.getByRole("button",{name:"Assistir ao panorama do capítulo"}).click();
   console.log("PASS",device,theme);
  }
  await page.close();
 }
}finally{await browser.close()}
