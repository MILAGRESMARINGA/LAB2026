import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

test("Day 1 editorial studies cover the actual ONBV verses of Genesis 1, Psalm 1 and John 1",()=>{
 const seeds=JSON.parse(readFileSync(new URL("../sql/seeds/daily-bread-editorial.json",import.meta.url),"utf8"));
 for(const [book,id,file] of [
  ["GEN","1:1","genesis-1-exposition.json"],["PSA","19:1","psalm-1-exposition.json"],["JHN","43:1","john-1-exposition.json"],
 ]){
  const [blocks]=JSON.parse(readFileSync(new URL(`../../public/bible/onbv/${book}.json`,import.meta.url),"utf8"));
  const expected=[...new Set(blocks.flatMap(block=>block.parts.flatMap(part=>part.verse?[part.verse]:[])))];
  const record=seeds.find(row=>`${row.book_id}:${row.chapter_number}`===id);
  const source=JSON.parse(readFileSync(new URL(`../sql/seeds/${file}`,import.meta.url),"utf8"));
  assert.equal(validDailyBread({...record.study,...source},id),true);
  assert.equal(validChapterExposition(source.exposition,id,expected),true);
  assert.deepEqual(source.exposition.comments.map(comment=>comment.verse),expected);
 }
});

test("Day 119 editorial study covers all 22 stanzas and 176 actual ONBV verses",()=>{
 const record=JSON.parse(readFileSync(new URL("../sql/seeds/psalm-119-study.json",import.meta.url),"utf8"));
 const blocks=JSON.parse(readFileSync(new URL("../../public/bible/onbv/PSA.json",import.meta.url),"utf8"))[118];
 const expected=[...new Set(blocks.flatMap(block=>block.parts.flatMap(part=>part.verse?[part.verse]:[])))];
 assert.equal(record.book_id,19);
 assert.equal(record.chapter_number,119);
 assert.equal(validDailyBread(record.study,"19:119"),true);
 assert.equal(validChapterExposition(record.study.exposition,"19:119",expected),true);
 assert.equal(record.study.exposition.movements.length,22);
 assert.equal(expected.length,176);
});

const editorialSeedSql=()=>execFileSync(process.execPath,[
 fileURLToPath(new URL("../build-daily-bread-editorial.mjs",import.meta.url)),
],{encoding:"utf8"});

test("editorial SQL does not unconditionally overwrite a pending generation row",()=>{
 assert.match(editorialSeedSql(),/WHERE \(chapter_daily_bread\.study IS NULL\s+AND \(chapter_daily_bread\.lease_until IS NULL OR chapter_daily_bread\.lease_until <= now\(\)\)\)/);
});

test("editorial seed preserves an active lease, resumes after expiry, and is idempotent",{
 skip:!process.env.LAB_COHORT_PGLITE_MODULE && "Requires local PostgreSQL-WASM"
},async()=>{
 const {PGlite}=await import(process.env.LAB_COHORT_PGLITE_MODULE);
 const db=new PGlite();
 try {
  await db.exec(`
   create role anon;
   create role authenticated;
   create role service_role;
   create table public.lab_bible_chapters(edition text,chapter_id text,primary key(edition,chapter_id));
   create table public.lab_bible_verses(edition text,chapter_id text,verse_number int,primary key(edition,chapter_id,verse_number));
  `);
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261218000300_chapter_daily_bread.sql",import.meta.url),"utf8"));
  await db.exec(`alter table public.chapter_daily_bread add column source_kind text not null default 'generated' check(source_kind in ('generated','editorial'));`);
  const {books}=JSON.parse(readFileSync(new URL("../../src/data/onbv.json",import.meta.url),"utf8"));
  const chapters=[],verses=[];
  for(const [i,book] of books.entries()){
   const corpus=JSON.parse(readFileSync(new URL(`../../public/bible/onbv/${book.id}.json`,import.meta.url),"utf8"));
   for(const [j,blocks] of corpus.entries()){
    const id=`${i+1}:${j+1}`;
    chapters.push(id);
    for(const verse of blocks.flatMap(b=>b.parts.flatMap(p=>p.verse??[])))verses.push([id,verse]);
   }
  }
  assert.equal(chapters.length,1189);
  assert.equal(verses.length,31105);
  await db.query("insert into public.lab_bible_chapters select 'ONBV',id from unnest($1::text[]) id",[chapters]);
  await db.query("insert into public.lab_bible_verses select 'ONBV',v.value->>0,(v.value->>1)::int from jsonb_array_elements($1::jsonb) v",[JSON.stringify(verses)]);
  const lease="00000000-0000-4000-8000-000000000100";
  await db.query("insert into public.chapter_daily_bread(book_id,chapter_number,lease_token,lease_until) values(19,119,$1,now()+interval '10 minutes')",[lease]);
  const sql=editorialSeedSql();
  await db.exec(sql);
  const read=async()=> (await db.query(`select chapter_id,source_kind,lease_token,generated_at,
    jsonb_array_length(study->'exposition'->'comments') as verse_notes from public.chapter_daily_bread order by chapter_id`)).rows;
  const pending=(await read()).find(row=>row.chapter_id==="19:119");
  assert.deepEqual(pending,{chapter_id:"19:119",source_kind:"generated",lease_token:lease,generated_at:null,verse_notes:null});
  assert.equal((await read()).find(row=>row.chapter_id==="43:1")?.verse_notes,51);
  await db.exec("update public.chapter_daily_bread set lease_until=now()-interval '1 second' where chapter_id='19:119'");
  await db.exec(sql);
  const seeded=await read();
  assert.equal(seeded.length,6);
  assert.deepEqual(seeded.map(row=>[row.chapter_id,row.verse_notes]),[["19:1",6],["19:119",176],["1:1",31],["1:3",null],["1:5",null],["43:1",51]]);
  const psalm=seeded.find(row=>row.chapter_id==="19:119");
  assert.equal(psalm.source_kind,"editorial");
  assert.equal(psalm.lease_token,null);
  assert.ok(psalm.generated_at);
  await db.exec(sql);
  assert.deepEqual(await read(),seeded);
 } finally {
  await db.close();
 }
});
