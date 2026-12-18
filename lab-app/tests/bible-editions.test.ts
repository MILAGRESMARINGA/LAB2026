import {beforeEach,describe,expect,it,vi} from "vitest";
const mocks=vi.hoisted(()=>({from:vi.fn(),single:vi.fn(),order:vi.fn(),eq:vi.fn(),select:vi.fn(),getSession:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{from:mocks.from,auth:{getSession:mocks.getSession}}}));
import {FALLBACK_BIBLE_EDITIONS,listBibleEditions,readBibleChapter,readBibleSpeechSpans} from "../src/features/bible";
beforeEach(()=>{
 vi.resetAllMocks();
 mocks.from.mockReturnValue({select:mocks.select});
 mocks.select.mockReturnValue({eq:mocks.eq,order:mocks.order});
 mocks.eq.mockReturnValue({eq:mocks.eq,single:mocks.single});
 mocks.getSession.mockResolvedValue({data:{session:null},error:null});
});
describe("Bible edition availability",()=>{
 it("keeps only the historical edition available when metadata cannot be loaded",async()=>{
  mocks.order.mockResolvedValue({data:null,error:{message:"table not yet deployed"}});
  expect((await listBibleEditions()).filter(v=>v.available).map(v=>v.code)).toEqual(["ALM1911","KJV"]);
  expect(FALLBACK_BIBLE_EDITIONS.map(v=>v.code)).toEqual(["ALM1911","KJV"]);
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
  mocks.order.mockResolvedValue({data:[{code:"ALM1911",available:true},{code:"KJV",available:true},{code:"NVI",available:true,requires_auth:true},{code:"ARA",available:true,requires_auth:true}],error:null});
  expect((await listBibleEditions()).map(e=>e.code)).toEqual(["ALM1911","KJV"]);
  mocks.from.mockClear();
  await expect(readBibleChapter("1:1","NVI")).rejects.toThrow("Edição indisponível");
  await expect(readBibleSpeechSpans("1:1","NTLH")).rejects.toThrow("Edição indisponível");
  expect(mocks.from).not.toHaveBeenCalled();
 });
 it("lists and reads the NVI for an account only after catalog activation",async()=>{
  const nvi={code:"NVI",requires_auth:true,license_label:"Crédito de teste"};
  mocks.getSession.mockResolvedValue({data:{session:{user:{id:"reader",is_anonymous:false}}},error:null});
  mocks.order.mockResolvedValue({data:[{...nvi,available:false}],error:null});
  expect(await listBibleEditions()).toEqual([]);
  mocks.order.mockResolvedValue({data:[{...nvi,available:true,requires_auth:false},{code:"ARA",available:true,requires_auth:true}],error:null});
  expect(await listBibleEditions()).toEqual([]);
  mocks.order.mockResolvedValue({data:[{...nvi,available:true}],error:null});
  expect((await listBibleEditions()).map(edition=>edition.code)).toEqual(["NVI"]);
  mocks.single.mockResolvedValue({data:{edition:"NVI",verses:[{number:1,text:"fixture"}]},error:null});
  expect((await readBibleChapter("1:1","NVI")).edition).toBe("NVI");
  expect(mocks.eq).toHaveBeenCalledWith("edition","NVI");
  mocks.getSession.mockResolvedValue({data:{session:{user:{id:"guest",is_anonymous:true}}},error:null});
  expect(await listBibleEditions()).toEqual([]);
  await expect(readBibleChapter("1:1","NVI")).rejects.toThrow("Edição indisponível");
 });
 it("lists ONBV only once the server marks its full corpus available",async()=>{
  const edition={code:"ONBV",title:"Biblica® Open Nova Bíblia Viva™",requires_auth:false,license_label:"CC BY-SA 4.0"};
  mocks.order.mockResolvedValueOnce({data:[{...edition,available:false}],error:null});
  expect(await listBibleEditions()).toEqual([]);
  mocks.order.mockResolvedValueOnce({data:[{...edition,available:true}],error:null});
  expect((await listBibleEditions()).map(e=>e.code)).toEqual(["ONBV"]);
 });
 it("maps curated spans with their exact text snapshot",async()=>{
  mocks.eq.mockReturnValueOnce({eq:mocks.eq}).mockResolvedValueOnce({data:[{verse_number:1,start_utf16:7,end_utf16:11,source_text:"Disse: Paz!"}],error:null});
  expect(await readBibleSpeechSpans("40:1")).toEqual({1:[{start:7,end:11,sourceText:"Disse: Paz!"}]});
 });
});
