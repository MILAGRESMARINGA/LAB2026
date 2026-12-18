import {beforeEach,expect,it,vi} from "vitest";
const {cup}=vi.hoisted(()=>({cup:vi.fn()}));
vi.mock("../src/features/cup",()=>({cup}));
import {churchMapsSearchUrl,findChurchesInCity} from "../src/features/church-directory";

beforeEach(()=>vi.clearAllMocks());

it("uses the verified directory and matches the complete city and state independently of accents",async()=>{
 cup.mockResolvedValue([
  {id:"local",name:"Igreja Local",city:"Maringá",state:"PR"},
  {id:"neighbor",name:"Igreja Maringá",city:"Sarandi",state:"PR"},
  {id:"other-state",name:"Igreja",city:"Maringá",state:"SP"},
 ]);
 const churches=await findChurchesInCity(" maringa ","pr");
 expect(cup).toHaveBeenCalledWith("church_find",{name:"maringa PR"});
 expect(churches.map(church=>church.id)).toEqual(["local"]);
});

it("makes no directory request without city and UF",async()=>{
 await expect(findChurchesInCity("Maringá","")).rejects.toThrow("cidade e a UF");
 expect(cup).not.toHaveBeenCalled();
});

it("opens public Maps search with city and UF only",()=>{
 const url=new URL(churchMapsSearchUrl("Embu das Artes","sp")!);
 expect(url.origin).toBe("https://www.google.com");
 expect(url.pathname).toBe("/maps/search/");
 expect(url.searchParams.get("api")).toBe("1");
 expect(url.searchParams.get("query")).toBe("Igrejas em Embu das Artes, SP, Brasil");
 expect(churchMapsSearchUrl("Rua 123, 20","PR")).toBeNull();
 expect(churchMapsSearchUrl("Maringá","")).toBeNull();
});
