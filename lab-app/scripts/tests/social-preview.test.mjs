import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const read=path=>readFileSync(new URL(`../../${path}`,import.meta.url));
const html=read("index.html").toString();
const origin="https://labgame-biblia.vercel.app";
function metadata(key){
 const matches=[...html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"\s*\/?\s*>/g)]
  .filter(match=>match[1]===key);
 assert.equal(matches.length,1,`Exactly one ${key} is rendered in initial HTML`);
 return matches[0][2];
}

test("social previews expose only static public app identity before JavaScript runs",()=>{
 assert.equal(metadata("og:type"),"website");
 assert.equal(metadata("og:locale"),"pt_BR");
 assert.equal(metadata("og:site_name"),"LABGAME");
 assert.equal(metadata("og:title"),"LABGAME — Leitura Anual da Bíblia");
 assert.equal(metadata("og:url"),origin+"/");
 assert.equal(metadata("twitter:card"),"summary_large_image");
 for(const kind of ["og","twitter"]){
  assert.equal(metadata(`${kind}:image`),origin+"/social/labgame-share.png");
  assert.match(metadata(`${kind}:image:alt`),/Bíblia aberta e uma chama/);
 }
 assert.equal(metadata("twitter:title"),metadata("og:title"));
 assert.equal(metadata("twitter:description"),metadata("og:description"));
 for(const match of html.matchAll(/<meta\s+(?:property|name)="(?:og:|twitter:)[^"]+"\s+content="([^"]*)"/g)){
  assert.doesNotMatch(match[1],/convite=|token=|access_token|refresh_token|cpf|@/i);
 }
});

test("the social image is a real 1200×630 PNG and metadata uses the same dimensions",()=>{
 const png=read("public/social/labgame-share.png");
 assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 assert.equal(png.subarray(12,16).toString(),"IHDR");
 assert.equal(png.readUInt32BE(16),1200);
 assert.equal(png.readUInt32BE(20),630);
 assert.equal(metadata("og:image:type"),"image/png");
 assert.equal(metadata("og:image:width"),"1200");
 assert.equal(metadata("og:image:height"),"630");
 assert.ok(png.length<250_000,"public preview is small enough for link crawlers");
});
