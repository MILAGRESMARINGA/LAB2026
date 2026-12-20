import {checkTheme} from "./check-theme.mjs";
/** Actual Chromium + React/Mux playback. HLS and RPC TRANSPORT ARE SIMULATED.
 * This verifies browser integration, not server authorization or SQL anti-cheat.
 * Real database contracts are exercised separately by video-comprehension-smoke.sql.
 * Fixture: original synthetic green 160x90 H264 clip, four seconds, generated with ffmpeg.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const fixture=JSON.parse(readFileSync(new URL('./video-browser-fixture.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true,executablePath:process.env.LAB_BROWSER_EXECUTABLE_PATH||undefined,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.addInitScript(()=>localStorage.setItem("labgame.theme.v1","day"));
 const setTheme=async day=>{
  await page.evaluate(value=>{
   localStorage.setItem("labgame.theme.v1",value);
   dispatchEvent(new StorageEvent("storage",{key:"labgame.theme.v1",newValue:value}));
  },day?"day":"night");
  await page.locator(day?"html[data-theme=day]":"html[data-theme=night]").waitFor({timeout:3000});
 };
 const calls=[];
 let covered=0,lastPosition=null,lastAt=0,awarded=false;
 const questions=[{id:1,prompt:'Pergunta sintética um',options:['Correta','Outra']},{id:2,prompt:'Pergunta sintética dois',options:['Correta','Outra']}];
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname.includes('/rest/v1/lab_')){
   const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':'*'};
   if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const data=url.pathname.endsWith('/lab_bible_chapters')?{
    edition:"ALM1911",chapter_id:"1:1",book_name:"Gênesis",chapter_number:1,
    verses:Array.from({length:31},(_,i)=>({number:i+1,text:"Texto de teste da jornada."}))
   }:url.pathname.endsWith('/lab_game_video_rewards')&&awarded?[{video_key:"videos:genesis-1-11"}]:[];
   return route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(data)});
  }
  if(url.pathname.endsWith('/rpc/lab_video_watch')){
   if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'*'}});
   const body=request.postDataJSON();calls.push(body);
   const now=Date.now(),position=Number(body.p_position??0);
   if(body.p_action==='state'){covered=0;lastPosition=null;awarded=false;}
   else if(['tick','pause','ended'].includes(body.p_action)){
    if(lastPosition!==null){
     const delta=position-lastPosition,wall=(now-lastAt)/1000;
     if(delta>=0&&delta<=wall+0.3&&delta<=2.8&&lastPosition<=covered+0.3)covered=Math.min(4,Math.max(covered,position));
    }
    lastPosition=body.p_action==='pause'?null:position;lastAt=now;
   }
   const complete=covered>=3.85;
   if(body.p_action==='quiz'&&complete&&body.p_answers?.['1']===0&&body.p_answers?.['2']===0)awarded=true;
   return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({session_id:'00000000-0000-4000-8000-000000000002',ready:true,duration_seconds:4,covered_seconds:covered,next_position:covered,playback_complete:complete,already_awarded:awarded,awarded,total_xp:awarded?5:0,questions:complete?questions:[]})});
  }
  if(url.hostname==='stream.mux.com'){
   const name=url.pathname.endsWith('.m3u8')?'index.m3u8':url.pathname.split('/').pop();
   if(fixture[name])return route.fulfill({status:200,contentType:name.endsWith('.ts')?'video/mp2t':'application/vnd.apple.mpegurl',headers:{'access-control-allow-origin':'*'},body:Buffer.from(fixture[name],'base64')});
  }
  // No real video/provider traffic or telemetry leaves CI.
  if(!['127.0.0.1','localhost'].includes(url.hostname))return route.abort();
  return route.continue();
 });
 await page.goto('http://127.0.0.1:5173/scripts/tests/video-browser.html');
 await page.waitForFunction(()=>document.querySelector('mux-player')?.readyState>=1);
 assert.ok(Math.abs(await page.locator('mux-player').evaluate(p=>p.duration)-4)<0.1,'Real Mux metadata must report four seconds');
 for(const day of [false,true]){
  await setTheme(day);
  await checkTheme(page,"video",day,[".video-modal",".video-modal-header h2",".video-reward p",".video-credit",".video-controls button"]);
 }
 await page.getByRole("button",{name:"TELA CHEIA",exact:true}).click();
 const full=page.locator(".video-frame.panorama-expanded");
 await full.waitFor({timeout:4000});
 await page.waitForFunction(()=>document.querySelector(".video-frame").getBoundingClientRect().height>=window.innerHeight-2);
 assert.ok(await full.locator("mux-player").count());
 await page.getByRole("button",{name:"Sair da tela cheia"}).click();
 await page.waitForFunction(()=>!document.fullscreenElement);
 await page.getByRole('progressbar',{name:'Progresso validado do panorama'}).waitFor();
 assert.equal(await page.getByRole('form',{name:'Compreensão do panorama'}).count(),0);
 // Programmatic seek invokes actual media events, never a synthetic dispatched event.
 await page.locator('mux-player').evaluate(p=>{p.currentTime=3.8});
 await page.waitForTimeout(350);
 assert.equal(await page.getByRole('form',{name:'Compreensão do panorama'}).count(),0,'Seek cannot expose questions');
 assert.equal(await page.getByLabel('XP recebido').textContent(),'0');
 assert.ok(calls.some(c=>c.p_action==='pause'),'Actual seeking event must reach pause RPC');
 // Fresh session tests normal playback, a real pause and preserved progress.
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('mux-player')?.readyState>=2);
 await page.getByRole('progressbar',{name:'Progresso validado do panorama'}).waitFor();
 await page.locator('mux-player').evaluate(async p=>{p.muted=true;await p.play()});
 await page.waitForTimeout(1100);
 await page.locator('mux-player').evaluate(p=>p.pause());
 await page.waitForTimeout(300);
 const pausedPosition=await page.locator('mux-player').evaluate(p=>p.currentTime);
 await page.waitForTimeout(500);
 assert.ok(Math.abs(await page.locator('mux-player').evaluate(p=>p.currentTime)-pausedPosition)<0.05);
 assert.equal(await page.getByRole('form',{name:'Compreensão do panorama'}).count(),0);
 await page.locator('mux-player').evaluate(p=>p.play());
 await page.getByRole('form',{name:'Compreensão do panorama'}).waitFor({timeout:15000});
 assert.ok(covered>=3.85,'Questions follow simulated server coverage receipt');
 const quiz=page.getByRole('form',{name:'Compreensão do panorama'});
 await checkTheme(page,"questions",true,[".video-quiz-option","legend"]);
 await quiz.getByLabel('Correta',{exact:true}).nth(0).check();
 await quiz.getByLabel('Correta',{exact:true}).nth(1).check();
 await quiz.getByRole('button',{name:/CONFIRMAR COMPREENSÃO/}).click();
 await page.waitForFunction(()=>document.querySelector('output')?.textContent==='5');
 await page.getByText("+5 XP confirmados",{exact:true}).waitFor({timeout:5000});
 await page.getByRole("button",{name:"Copiar comprovante"}).waitFor();
 for(const day of [false,true]){
  await setTheme(day);
  await checkTheme(page,"receipt",day,[".panorama-proof h2",".panorama-proof strong",".panorama-proof p"]);
 }
 assert.equal(await page.locator("mux-player").count(),0);
 await page.getByRole('button',{name:'Fechar vídeo'}).focus();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Reabrir panorama'}).waitFor();
 const readerUrl="http://127.0.0.1:5173/scripts/tests/video-browser.html?reading";
 for(const [width,height] of [[390,844],[320,640]]){
  await page.setViewportSize({width,height});
  await Promise.all([page.waitForResponse(r=>r.url().includes('lab_game_video_rewards'),{timeout:6000}),page.goto(readerUrl)]);
  const verses=page.locator('.bible-verse-scroll');
  await verses.waitFor({timeout:5000});
  const box=await verses.boundingBox();
  const viewport=await page.locator('.game-content').boundingBox();
  assert.deepEqual(viewport,{x:0,y:0,width,height},"Reading takes the whole mobile viewport");
  assert.ok(box&&box.height>=144&&box.width>=width-24&&box.y+box.height<=height,JSON.stringify(box));
  assert.ok(await page.locator('.game-header').isHidden()&&await page.locator('.game-main-navigation').isHidden());
  assert.equal(await page.locator('.journey-panorama-offer').count(),0);
  await verses.evaluate(e=>e.scrollTop=e.scrollHeight);
  const confirm=page.getByRole("button",{name:"CONCLUÍ A LEITURA"});
  await confirm.scrollIntoViewIfNeeded({timeout:3000});
  const action=await confirm.boundingBox();
  assert.ok(action&&action.y>=0&&action.y+action.height<=height&&await confirm.isEnabled(),
   "Reading confirmation remains accessible after scrolling on compact screens");
 }
 awarded=false;
 await page.reload();
 await page.getByRole('button',{name:'Assistir',exact:true}).waitFor({timeout:4000});
 for(const day of [true,false]){
  await setTheme(day);
  await checkTheme(page,"reader",day,[".lesson-screen",".lesson-back",".bible-verse",".reader-font-controls button",".journey-panorama-offer strong",".journey-panorama-skip"]);
 }
 await page.locator('.bible-verse-scroll').evaluate(e=>e.scrollTop=e.scrollHeight);
 await page.getByRole('button',{name:'CONCLUÍ A LEITURA'}).click();
 for(const day of [false,true]){
  await setTheme(day);
  await checkTheme(page,"complete",day,[".lesson-feedback h1",".lesson-feedback p",".lesson-feedback strong",".victory-icon"]);
 }
 console.log('PASS: reader, completion, panorama and XP contrast');
 console.log('PASS: full-screen reading, hidden earned panorama, unearned invitation on mobile');
 console.log('PASS: Chromium actual Mux metadata/play/pause/resume/seek, mobile quiz and Escape; synthetic HLS and mocked RPC only');
}finally{await browser.close()}
