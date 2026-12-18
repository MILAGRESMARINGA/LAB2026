import {existsSync,readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {connectionsForVerse,GENESIS_1_1_STRONG,VERSE_COMMENTARY} from "../src/domain/verse-study";

type Block={parts:Array<{verse?:number}>};
const codes:Record<string,string>={"1":"GEN","2":"EXO","6":"JOS","19":"PSA","23":"ISA","24":"JER","40":"MAT","43":"JHN","58":"HEB"};
function numbers(chapterId:string){
 const [book,chapter]=chapterId.split(":");
 const path=new URL(`../public/bible/onbv/${codes[book]}.json`,import.meta.url);
 expect(existsSync(path)).toBe(true);
 const blocks=(JSON.parse(readFileSync(path,"utf8")) as Block[][])[Number(chapter)-1];
 return new Set(blocks.flatMap(block=>block.parts.flatMap(part=>part.verse===undefined?[]:[part.verse])));
}
describe("Verse-level editorial coverage in the ONBV",()=>{
 it("covers each verse of the published narrative, genealogy, poem and Gospel chapter with distinct comments and valid connections",()=>{
  expect(Object.keys(VERSE_COMMENTARY)).toEqual(["1:1","1:5","19:1","43:1"]);
  for(const [chapterId,commentary] of Object.entries(VERSE_COMMENTARY)){
   const source=numbers(chapterId);
   expect(commentary).toHaveLength(source.size);
   expect(new Set(commentary).size).toBe(source.size);
   for(const verse of source){
    expect(commentary[verse-1]?.length).toBeGreaterThan(55);
    const links=connectionsForVerse(chapterId,verse);
    expect(links.length).toBeGreaterThan(0);
    for(const link of links){
     const target=numbers(link.chapterId);
     for(let n=link.start;n<=link.end;n++)expect(target.has(n),`${link.chapterId}:${n}`).toBe(true);
    }
   }
  }
  expect(VERSE_COMMENTARY["1:5"][23]).toContain("andar com Deus");
  expect(VERSE_COMMENTARY["43:1"][50]).toContain("Jacó");
  expect(connectionsForVerse("1:6",1)).toEqual([]);
 });
 it("lists the six distinct Strong codes from the attested Hebrew tagging of Genesis 1:1",()=>{
  expect(GENESIS_1_1_STRONG.map(term=>term.code)).toEqual(["H7225","H1254","H430","H853","H8064","H776"]);
 });
});
