import {beforeEach,describe,it,expect,vi} from "vitest";
import type {OpenBibleBlock} from "../src/features/open-bible";
const {loadBook}=vi.hoisted(()=>({loadBook:vi.fn()}));
vi.mock("../src/features/open-bible",async importOriginal=>({
 ...await importOriginal<typeof import("../src/features/open-bible")>(),
 loadOpenBibleBook:loadBook,
}));
import {searchBibleVerses} from "../src/features/bible";
const chapter=(text:string):OpenBibleBlock[]=>[{style:"p",parts:[{verse:1},{text}]}];
describe("Busca pública de versículos da Nova Bíblia Viva",()=>{
 beforeEach(()=>{loadBook.mockReset()});
 it("pesquisa sem acentos e devolve a redação original e o número do versículo",async()=>{
  const text="No princípio Deus criou os céus e a terra.";
  loadBook.mockImplementation(async book=>book.id==="GEN"?[chapter(text)]:[]);
  expect(await searchBibleVerses("  principio  ")).toEqual([
   {book_name:"Gênesis",chapter_id:"1:1",chapter_number:1,verse_number:1,verse_text:text},
  ]);
 });
 it("não consulta textos excessivamente curtos ou longos",async()=>{
  await expect(searchBibleVerses("a")).rejects.toThrow("2 a 100");
  await expect(searchBibleVerses("x".repeat(101))).rejects.toThrow("2 a 100");
  expect(loadBook).not.toHaveBeenCalled();
 });
 it("limita a quantidade de resultados a 50",async()=>{
  loadBook.mockResolvedValue(Array.from({length:50},()=>chapter("Amor")));
  expect(await searchBibleVerses("amor",999)).toHaveLength(50);
  expect(loadBook).toHaveBeenCalledTimes(6);
 });
 it("retorna erro legível quando uma fonte está indisponível",async()=>{
  loadBook.mockRejectedValue(new Error("Fonte indisponível"));
  await expect(searchBibleVerses("amor")).rejects.toThrow("Não foi possível pesquisar");
 });
});
