/** Local browser smoke test for the production components with intercepted,
 * fictitious read RPCs. Never signs in or reaches a remote database. */
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.LAB_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.LAB_JOURNEY_BROWSER_URL||'http://127.0.0.1:5173';
const fixtureApi='http://127.0.0.1:54329';
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
const browser=await chromium.launch({executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const runId='10000000-0000-4000-8000-000000000001',ids=['1:2','19:2','43:2'];
const sizes=[['Galaxy S9+',360,740],['Pixel 7',412,915],['iPhone 13',390,844],['Xiaomi',393,873],['320px',320,640],['desktop',1280,800]];
try{
 for(const [name,width,height] of sizes)for(const theme of ['day','night']){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600,serviceWorkers:'block'});
  try{
   const page=await ctx.newPage(),errors=[],unexpected=[];
   await page.addInitScript(theme=>localStorage.setItem('labgame.theme.v1',theme),theme);
   page.setDefaultTimeout(10000);
   page.on('pageerror',e=>errors.push(String(e)));
   const now=new Date(),at=now.toISOString();
   let failed=true,starts=0;
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===base)return route.continue();
    if(url.origin!==fixtureApi){unexpected.push(url.href);return route.abort()}
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,apikey,content-type,x-client-info','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    let json;
    if(url.pathname.endsWith('/lab_v2_runs'))json={id:runId,status:failed?'failed':'active',started_at:at};
    else if(url.pathname.endsWith('/lab_v2_sync')||url.pathname.endsWith('/lab_v2_start_historical')){
     if(url.pathname.endsWith('/lab_v2_start_historical')){starts++;failed=false}
     json={run_id:runId,plan_key:'historica-2027-v1',plan_length:365,status:failed?'failed':'active',stage:failed?2:null,completed_stages:failed?2:0,remaining_lives_this_month:0,server_at:at,run_xp:failed?60:0,best_completed_stages:2,completed_at:failed?at:null,next_eligible_at:null,activated_at:null,normal_deadline_at:null,grace_deadline_at:null};
    }else if(url.pathname.endsWith('/lab_my_v2_plan_day'))json=ids.map((chapter_id,index)=>({day_number:2,slot:index+1,chapter_id}));
    else if(url.pathname.endsWith('/lab_v2_chapter_checks'))json=ids.map(chapter_id=>({chapter_id}));
    else{unexpected.push(url.href);return route.fulfill({status:404,headers,body:'{}'})}
    return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(json)});
   });
   await page.goto(base+'/scripts/tests/journey-dot-browser.html');
   const restart=page.getByRole('button',{name:'Recomeçar em Gênesis 1',exact:true});
   await restart.waitFor();
   assert.equal(await page.locator('.game-main-navigation button').count(),6);
   assert.equal(await page.locator('[aria-label="0 de 3 vidas disponíveis no mês"]').count(),1);
   assert.equal(await page.locator('.vt-chapter-list li[data-confirmed=true]').count(),3);
   assert.equal(await page.locator('.vt-week > li').count(),7);
   const card=page.locator('.vt-today').first();
   assert.ok(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await page.getByRole('button',{name:'Guia do bloco',exact:true}).click();
   const dialog=page.getByRole('dialog');
   await dialog.getByText('Contexto cultural dos capítulos',{exact:true}).click();
   await dialog.getByText('Calendário bíblico, festas e colheitas',{exact:true}).click();
   await dialog.getByText('Os doze meses',{exact:true}).click();
   await dialog.getByRole('heading',{name:'1. Nisã / Abibe',exact:true}).waitFor();
   assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await dialog.getByRole('button',{name:'Fechar guia',exact:true}).click();
   await page.getByText('Como funciona a trilha?',{exact:true}).click();
   assert.ok(await card.getByText('Vidas:',{exact:true}).isVisible());
   await page.getByText('Como funciona a trilha?',{exact:true}).click();
   assert.equal(starts,0);
   await restart.click();
   await page.getByRole('button',{name:'Ler agora',exact:true}).waitFor();
   await page.locator('[aria-label="0 de 3 vidas disponíveis no mês"]').waitFor();
   assert.equal(starts,1);
   assert.equal(await page.locator('.vt-chapter-list li[data-confirmed=true]').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);
   assert.deepEqual(unexpected,[]);
   console.log('PASS',name,width,height,theme);
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
