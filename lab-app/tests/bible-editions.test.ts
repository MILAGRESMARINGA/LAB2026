import {beforeEach,describe,expect,it,vi} from "vitest";
const mocks=vi.hoisted(()=>({from:vi.fn(),single:vi.fn(),order:vi.fn(),eq:vi.fn(),select:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{from:mocks.from}}));
import {FALLBACK_BIBLE_EDITIONS,listBibleEditions,readBibleChapter,readBibleSpeechSpans} from "../src/features/bible";
beforeEach(()=>{
 vi.resetAllMocks();
 mocks.from.mockReturnValue({select:mocks.select});
 mocks.select.mockReturnValue({eq:mocks.eq,order:mocks.order});
 mocks.eq.mockReturnValue({eq:mocks.eq,single:mocks.single});
});
describe("Bible edition availability",()=>{
 it("keeps ONBV first and King James second when metadata cannot be loaded",async()=>{
  mocks.order.mockResolvedValue({data:null,error:{message:"table not yet deployed"}});
  expect((await listBibleEditions()).filter(v=>v.available).map(v=>v.code)).toEqual(["ONBV","KJV"]);
  expect(FALLBACK_BIBLE_EDITIONS.map(v=>v.code)).toEqual(["ONBV","KJV"]);
 });
 it("uses the chosen edition and rejects noncanonical chapters before querying",async()=>{
  mocks.single.mockResolvedValue({data:{edition:"KJV",chapter_id:"43:1",book_name:"João",chapter_number:1,verses:[{number:1,text:"fixture"}]},error:null});
  expect((await readBibleChapter("43:1","KJV")).edition).toBe("KJV");
  expect(mocks.eq).toHaveBeenCalledWith("edition","KJV");
  mocks.from.mockClear();
  await expect(readBibleChapter("1:51")).rejects.toThrow("Referência inválida");
  await expect(readBibleChapter("43:1","../../secret")).rejects.toThrow("Edição indisponível");
  expect(mocks.from).not.toHaveBeenCalled();
 });
 it("prevents querying licensed translations even with forged edition selection",async()=>{
  mocks.order.mockResolvedValue({data:[{code:"ALM1911",available:true},{code:"KJV",available:true},{code:"NVI",available:true},{code:"ARA",available:true}],error:null});
  expect((await listBibleEditions()).map(e=>e.code)).toEqual(["ONBV","KJV"]);
  mocks.from.mockClear();
  await expect(readBibleChapter("1:1","ALM1911")).rejects.toThrow("Edição indisponível");
  await expect(readBibleChapter("1:1","NVI")).rejects.toThrow("Edição indisponível");
  await expect(readBibleSpeechSpans("1:1","NTLH")).rejects.toThrow("Edição indisponível");
  expect(mocks.from).not.toHaveBeenCalled();
 });
 it("keeps bundled ONBV available regardless of database publication",async()=>{
  const edition={code:"ONBV",title:"Biblica® Open Nova Bíblia Viva™",requires_auth:false,license_label:"CC BY-SA 4.0"};
  mocks.order.mockResolvedValueOnce({data:[{...edition,available:false}],error:null});
  expect((await listBibleEditions()).map(e=>e.code)).toEqual(["ONBV"]);
  mocks.order.mockResolvedValueOnce({data:[{...edition,available:true}],error:null});
  expect((await listBibleEditions()).map(e=>e.code)).toEqual(["ONBV"]);
 });
 it("loads the default Portuguese text from the shipped USX data",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json(Array(50).fill([{style:"p",parts:[
   {verse:1},{text:"No princípio Deus criou os céus e a terra."},{note:"Nota"},
  ]}]))));
  try{
   const chapter=await readBibleChapter("1:1");
   expect(chapter.edition).toBe("ONBV");
   expect(chapter.verses).toEqual([{number:1,text:"No princípio Deus criou os céus e a terra."}]);
   expect(mocks.from).not.toHaveBeenCalled();
  }finally{vi.unstubAllGlobals()}
 });
 it("maps curated spans with their exact text snapshot",async()=>{
  mocks.eq.mockReturnValueOnce({eq:mocks.eq}).mockResolvedValueOnce({data:[{verse_number:1,start_utf16:7,end_utf16:11,source_text:"Disse: Paz!"}],error:null});
  expect(await readBibleSpeechSpans("40:1")).toEqual({1:[{start:7,end:11,sourceText:"Disse: Paz!"}]});
 });
});
