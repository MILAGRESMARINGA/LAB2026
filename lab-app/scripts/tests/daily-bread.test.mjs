import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DAILY_BREAD_VERSION, validChapterExposition, validDailyBread } from "../../supabase/functions/study-generate/daily-bread-schema.mjs";
import { DAILY_BREAD_SYSTEM, serveDailyBread } from "../../supabase/functions/study-generate/daily-bread.mjs";

const fixtures = JSON.parse(readFileSync(new URL("../../tests/daily-bread-fixtures.json", import.meta.url), "utf8"));
const editorial = JSON.parse(readFileSync(new URL("../sql/seeds/genesis-1-exposition.json", import.meta.url), "utf8"));
const {version,chapter_id,edition,comments,...overview}=editorial.exposition;
function setup(study) {
 const calls = [];
 const repository = {
  isReleased: async () => true,
  cached: async () => null,
  reserve: async () => ({status:"reserved",token:"lease"}),
  chapter: async id => ({chapter_id:id,verses:[{number:1,text:"Texto de teste"}]}),
  passage: async (id,start,end) => Array.from({length:end-start+1},(_,i)=>({verse_number:start+i,verse_text:"Texto de teste"})),
  publish: async (...args) => calls.push(["publish", ...args.slice(0,3)]),
  release: async () => calls.push(["release"]),
 };
 const provider = {available:true,dailyBread:async ({name})=>{
  calls.push([name]);
  if(name.endsWith("review"))return {approved:true};
  if(name.endsWith("verses"))return {comments:[comments[0]]};
  return {...study,exposition:{
   ...overview,
   movements:[{...overview.movements[0],end:1}],
   observations:overview.observations.map(item=>({...item,verse:1})),
   doctrines:overview.doctrines.map(item=>({...item,verse:1})),
  }};
 }};
 return {repository,provider,calls};
}

for(const [kind,chapterId] of [["narrative",[43,2]],["genealogy",[1,5]]]){
 test(`validates, checks cross references and caches a complete ${kind}`,async()=>{
  const study=fixtures[kind];
  assert.equal(validDailyBread(study),true);
  const {repository,provider,calls}=setup(study);
  const response=await serveDailyBread({book_id:chapterId[0],chapter_number:chapterId[1]},"user",repository,provider);
  assert.equal(response.status,200);
  assert.equal(response.body.cache,false);
  assert.equal(response.body.study.prayer,study.prayer);
  assert.ok(validChapterExposition(response.body.study.exposition,chapterId.join(":"),[1]));
  assert.deepEqual(calls,[["labgame_daily_bread"],["labgame_daily_bread_verses"],["labgame_daily_bread_review"],["publish",...chapterId,"lease"]]);
 });
}
test("validates all 31 editorial comments and rejects gaps, repeated entries and a cross-chapter response",()=>{
 const expected=Array.from({length:31},(_,i)=>i+1);
 assert.equal(validChapterExposition(editorial.exposition,"1:1",expected),true);
 assert.equal(validChapterExposition(editorial.exposition,"1:2",expected),false);
 assert.equal(validChapterExposition({...editorial.exposition,comments:comments.slice(1)},"1:1",expected),false);
 const repeated=[...comments];
 repeated[2]={...repeated[2],interpretation:repeated[1].interpretation};
 assert.equal(validChapterExposition({...editorial.exposition,comments:repeated},"1:1",expected),false);
});
test("does not publish if the provider omits a verse from its batch",async()=>{
 const {repository,provider,calls}=setup(fixtures.narrative);
 repository.chapter=async id=>({chapter_id:id,verses:[{number:1,text:"Texto"},{number:2,text:"Continuação"}]});
 const result=await serveDailyBread({book_id:1,chapter_number:1},"user",repository,provider);
 assert.equal(result.status,502);
 assert.ok(calls.some(call=>call[0]==="release"));
 assert.ok(calls.every(call=>call[0]!=="publish"));
});
test("a 31-verse chapter is reconstructed from two batches before publishing",async()=>{
 const {repository,provider,calls}=setup(fixtures.narrative);
 const targets=[];
 repository.chapter=async id=>({chapter_id:id,verses:comments.map(item=>({number:item.verse,text:"Texto de teste"}))});
 provider.dailyBread=async ({name,prompt})=>{
  if(name.endsWith("review"))return {approved:true};
  if(name.endsWith("verses")){
   const verses=JSON.parse(prompt).target_verses;
   targets.push(verses.length);
   return {comments:comments.filter(item=>verses.includes(item.verse))};
  }
  return {...fixtures.narrative,exposition:overview};
 };
 const result=await serveDailyBread({book_id:1,chapter_number:1},"user",repository,provider);
 assert.equal(result.status,200);
 assert.deepEqual(targets,[24,7]);
 assert.deepEqual(result.body.study.exposition.comments.map(item=>item.verse),comments.map(item=>item.verse));
 assert.equal(calls[0][0],"publish");
});
test("cache hits skip quota and AI even when the provider is down",async()=>{
 const {repository,provider,calls}=setup(fixtures.narrative);
 repository.cached=async()=>({schema_version:DAILY_BREAD_VERSION,study:fixtures.narrative});
 repository.reserve=async()=>{throw Error("unexpected reservation")};
 provider.available=false;
 assert.equal((await serveDailyBread({book_id:43,chapter_number:2},"user",repository,provider)).body.cache,true);
 assert.deepEqual(calls,[]);
});
test("incomplete studies and unsupported verses never reach the cache",async()=>{
 const incomplete=setup({...fixtures.genealogy,prayer:"   ",applications:[]});
 const invalid=setup(fixtures.genealogy);
 invalid.repository.passage=async()=>[];
 for(const {repository,provider,calls} of [incomplete,invalid]){
  const response=await serveDailyBread({book_id:1,chapter_number:5},"user",repository,provider);
  assert.notEqual(response.status,200);
  assert.ok(calls.some(call=>call[0]==="release"));
  assert.ok(calls.every(call=>call[0]!=="publish"));
 }
 assert.equal(validDailyBread({...fixtures.genealogy,historical_sources:[{source_id:"invented",insight:"Detalhes históricos sem referência validada."}]}),false);
 assert.match(DAILY_BREAD_SYSTEM,/genealogias, cronologias, censos, leis rituais ou divisões territoriais/);
 assert.match(DAILY_BREAD_SYSTEM,/Antigo Oriente Próximo/);
});
test("concurrent requests respect the pending lease and quota",async()=>{
 const {repository,provider,calls}=setup(fixtures.genealogy);
 repository.reserve=async()=>({status:"pending"});
 assert.equal((await serveDailyBread({book_id:1,chapter_number:5},"user",repository,provider)).status,202);
 repository.reserve=async()=>({status:"limited"});
 assert.equal((await serveDailyBread({book_id:1,chapter_number:5},"user",repository,provider)).status,429);
 assert.deepEqual(calls,[]);
});


test("blocks a future chapter before accessing even a cached study",async()=>{
 const {repository,provider,calls}=setup(fixtures.narrative);
 repository.isReleased=async()=>false;
 repository.cached=async()=>{throw Error("future chapter cache consulted")};
 const denied=await serveDailyBread({book_id:43,chapter_number:2},"user",repository,provider);
 assert.equal(denied.status,403);
 assert.deepEqual(calls,[]);
});

test("João 1 tem exposição válida com os 51 versículos na ordem da ONBV",()=>{
 const seed=JSON.parse(readFileSync(new URL("../sql/seeds/john-1-exposition.json",import.meta.url),"utf8"));
 const base=JSON.parse(readFileSync(new URL("../sql/seeds/daily-bread-editorial.json",import.meta.url),"utf8"))
  .find(row=>row.book_id===43&&row.chapter_number===1).study;
 const expected=Array.from({length:51},(_,i)=>i+1);
 assert.equal(validDailyBread({...base,...seed},"43:1"),true);
 assert.equal(validChapterExposition(seed.exposition,"43:1",expected),true);
 assert.equal(validChapterExposition({...seed.exposition,comments:seed.exposition.comments.slice(1)},"43:1",expected),false);
});

test("o lote editorial do Dia 2 coincide com a Jornada e não contém novos capítulos fora da etapa",()=>{
 const records=JSON.parse(readFileSync(new URL("../sql/seeds/daily-bread-stage-002.json",import.meta.url),"utf8"));
 const plan=JSON.parse(readFileSync(new URL("../../src/domain/historical-plan-2027.json",import.meta.url),"utf8"));
 const ids=records.map(row=>`${row.book_id}:${row.chapter_number}`);
 assert.deepEqual(ids,plan[1].flat());
 assert.deepEqual(ids,["1:2","19:2","43:2"]);
 records.forEach(({study},i)=>{
  const verses=Array.from({length:[25,12,25][i]},(_,n)=>n+1);
  assert.equal(validDailyBread(study,ids[i]),true);
  assert.equal(validChapterExposition(study.exposition,ids[i],verses),true);
 });
});

test("o lote editorial do Dia 3 preserva Gênesis e cobre as três leituras históricas",()=>{
 const rows=JSON.parse(readFileSync(new URL("../sql/seeds/daily-bread-stage-003.json",import.meta.url),"utf8"));
 const catalog=JSON.parse(readFileSync(new URL("../sql/seeds/daily-bread-editorial.json",import.meta.url),"utf8"));
 const plan=JSON.parse(readFileSync(new URL("../../src/domain/historical-plan-2027.json",import.meta.url),"utf8"));
 const ids=rows.map(row=>`${row.book_id}:${row.chapter_number}`);
 assert.deepEqual(ids,plan[2].flat());
 assert.deepEqual(ids,["1:3","19:3","43:3"]);
 const {exposition:genesis, ...base}=rows[0].study;
 assert.deepEqual(base,catalog.find(row=>row.book_id===1&&row.chapter_number===3).study);
 rows.forEach(({study},i)=>{
  const verses=Array.from({length:[24,8,36][i]},(_,n)=>n+1);
  assert.equal(validDailyBread(study,ids[i]),true);
  assert.equal(validChapterExposition(study.exposition,ids[i],verses),true);
 });
});

test("o Dia 4 traz os 120 comentários da ONBV sem reescrever Gênesis 5",()=>{
 const rows=JSON.parse(readFileSync(new URL("../sql/seeds/daily-bread-stage-004.json",import.meta.url),"utf8"));
 const catalog=JSON.parse(readFileSync(new URL("../sql/seeds/daily-bread-editorial.json",import.meta.url),"utf8"));
 const plan=JSON.parse(readFileSync(new URL("../../src/domain/historical-plan-2027.json",import.meta.url),"utf8"));
 const ids=rows.map(row=>`${row.book_id}:${row.chapter_number}`);
 assert.deepEqual(ids,plan[3].flat());
 assert.deepEqual(ids,["1:4","1:5","19:4","43:4"]);
 const {exposition:genealogy, ...base}=rows[1].study;
 assert.deepEqual(base,catalog.find(row=>row.book_id===1&&row.chapter_number===5).study);
 rows.forEach(({study},i)=>{
  const verses=Array.from({length:[26,32,8,54][i]},(_,n)=>n+1);
  assert.equal(validDailyBread(study,ids[i]),true);
  assert.equal(validChapterExposition(study.exposition,ids[i],verses),true);
 });
});

test("o Dia 5 cobre os 105 versículos de Gênesis 6–7, Salmo 5 e João 5",()=>{
 const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
 const rows=read("../sql/seeds/daily-bread-stage-005.json");
 const ids=rows.map(row=>`${row.book_id}:${row.chapter_number}`);
 assert.deepEqual(ids,read("../../src/domain/historical-plan-2027.json")[4].flat());
 assert.deepEqual(ids,["1:6","1:7","19:5","43:5"]);
 const books=read("../../src/data/onbv.json").books;
 for(const [i,{book_id,chapter_number,study}] of rows.entries()){
  const chapter=read(`../../public/bible/onbv/${books[book_id-1].id}.json`)[chapter_number-1];
  const verses=Array.from(new Set(chapter.flatMap(p=>p.parts??[]).map(p=>p.verse).filter(Number.isInteger)));
  assert.equal(verses.length,[22,24,12,47][i]);
  assert.equal(validDailyBread(study,ids[i]),true);
  assert.equal(validChapterExposition(study.exposition,ids[i],verses),true);
 }
});

test("o Dia 6 cobre os 132 versículos de Gênesis 8–9, Salmo 6 e João 6",()=>{
 const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
 const rows=read("../sql/seeds/daily-bread-stage-006.json");
 const ids=rows.map(row=>`${row.book_id}:${row.chapter_number}`);
 assert.deepEqual(ids,read("../../src/domain/historical-plan-2027.json")[5].flat());
 assert.deepEqual(ids,["1:8","1:9","19:6","43:6"]);
 const books=read("../../src/data/onbv.json").books;
 for(const [i,{book_id,chapter_number,study}] of rows.entries()){
  const chapter=read(`../../public/bible/onbv/${books[book_id-1].id}.json`)[chapter_number-1];
  const verses=Array.from(new Set(chapter.flatMap(p=>p.parts??[]).map(p=>p.verse).filter(Number.isInteger)));
  assert.equal(verses.length,[22,29,10,71][i]);
  assert.equal(validDailyBread(study,ids[i]),true);
  assert.equal(validChapterExposition(study.exposition,ids[i],verses),true);
 }
});

test("o Dia 7 cobre os 134 versículos de Gênesis 10–11, Salmo 7 e João 7",()=>{
 const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
 const rows=read("../sql/seeds/daily-bread-stage-007.json");
 const ids=rows.map(row=>`${row.book_id}:${row.chapter_number}`);
 assert.deepEqual(ids,read("../../src/domain/historical-plan-2027.json")[6].flat());
 assert.deepEqual(ids,["1:10","1:11","19:7","43:7"]);
 const books=read("../../src/data/onbv.json").books;
 for(const [i,{book_id,chapter_number,study}] of rows.entries()){
  const chapter=read(`../../public/bible/onbv/${books[book_id-1].id}.json`)[chapter_number-1];
  const verses=Array.from(new Set(chapter.flatMap(p=>p.parts??[]).map(p=>p.verse).filter(Number.isInteger)));
  assert.equal(verses.length,[32,32,17,53][i]);
  assert.equal(validDailyBread(study,ids[i]),true);
  assert.equal(validChapterExposition(study.exposition,ids[i],verses),true);
 }
});

test("o Dia 8 cobre os 106 versículos de Gênesis 12–13, Salmo 8 e João 8",()=>{
 const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
 const rows=read("../sql/seeds/daily-bread-stage-008.json");
 const ids=rows.map(row=>`${row.book_id}:${row.chapter_number}`);
 assert.deepEqual(ids,read("../../src/domain/historical-plan-2027.json")[7].flat());
 assert.deepEqual(ids,["1:12","1:13","19:8","43:8"]);
 const books=read("../../src/data/onbv.json").books;
 for(const [i,{book_id,chapter_number,study}] of rows.entries()){
  const chapter=read(`../../public/bible/onbv/${books[book_id-1].id}.json`)[chapter_number-1];
  const verses=Array.from(new Set(chapter.flatMap(p=>p.parts??[]).map(p=>p.verse).filter(Number.isInteger)));
  assert.equal(verses.length,[20,18,9,59][i]);
  assert.equal(validDailyBread(study,ids[i]),true);
  assert.equal(validChapterExposition(study.exposition,ids[i],verses),true);
 }
});
