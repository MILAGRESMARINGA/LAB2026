/**
 * Browser QA of the public demonstration only. No login, API, or persistent
 * user state. Use a local Vite server with static ONBV files.
 */
import assert from "node:assert/strict";
const {chromium}=await import(process.env.LAB_PLAYWRIGHT_MODULE||"playwright");
const base=process.env.LAB_DOT_PREVIEW_URL||"http://127.0.0.1:5173";
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/,"Run only against the local app");
const browser=await chromium.launch({executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
const sizes=[["Galaxy S9+",360,740],["Pixel 7",412,915],["iPhone 13",390,844],["Xiaomi",393,873],["320px",320,640],["desktop",1280,800]];
try{
 for (const [name,width,height] of sizes){
  for(const dark of [false,true]){
   const context=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600,serviceWorkers:"block"});
   try{
    const page=await context.newPage(),errors=[],external=[];
    page.setDefaultTimeout(12000);
    page.on("pageerror",error=>errors.push(String(error)));
    await page.route("**/*",route=>{
      if(route.request().url().startsWith(base+"/"))return route.continue();
      external.push(route.request().url());return route.abort();
    });
    await page.goto(base+"/dot-preview.html");
    const button=name=>page.getByRole("button",{name,exact:true});
    if(dark)await button("Ativar modo Noite").click();
    assert.equal(await page.locator(".dot-app.dot-dark").count(),dark?1:0);
    await button("Ler esta etapa").click();
    await page.locator(".dot-verse").first().waitFor();
    await page.locator(".dot-reader-cultural > summary").click();
    await page.locator(".dot-reader-cultural summary").filter({hasText:"Calendário bíblico, festas e colheitas"}).click();
    await page.locator(".dot-reader-cultural summary").filter({hasText:"Os doze meses"}).click();
    await page.getByRole("heading",{name:"1. Nisã / Abibe",exact:true}).waitFor();
    assert.ok(await page.locator(".dot-reader-dialog").evaluate(e=>e.scrollWidth<=e.clientWidth+1),name+" leitor");
    await button("Voltar").click();
    await button("Grupos").click();
    await page.locator(".dot-cohort-card").first().click();
    await page.locator(".dot-scenario-controls > summary").click();
    await button("Encerrar esta turma").click();
    await button("Confirmar encerramento").click();
    assert.match(await page.locator(".dot-summary-grid").innerText(),/Leitores ativos\s*0/);
    assert.match(await page.locator(".dot-person-row").first().innerText(),/Encerrada pela liderança/);
    assert.equal(await page.getByRole("button",{name:/Simular conclusão do Dia/}).count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" turmas");
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[],"A demonstração não deve enviar tráfego externo");
    console.log("PASS",name,width,height,dark?"Noite":"Dia");
   }finally{await context.close()}
  }
 }
}finally{await browser.close()}
