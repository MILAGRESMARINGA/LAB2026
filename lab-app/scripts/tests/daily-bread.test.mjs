import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DAILY_BREAD_VERSION, validDailyBread } from "../../supabase/functions/study-generate/daily-bread-schema.mjs";
import { DAILY_BREAD_SYSTEM, serveDailyBread } from "../../supabase/functions/study-generate/daily-bread.mjs";

const fixtures = JSON.parse(readFileSync(new URL("../../tests/daily-bread-fixtures.json", import.meta.url), "utf8"));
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
  return name.endsWith("review") ? {approved:true} : study;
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
  assert.deepEqual(response.body,{study,cache:false});
  assert.deepEqual(calls,[["labgame_daily_bread"],["labgame_daily_bread_review"],["publish",...chapterId,"lease"]]);
 });
}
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
