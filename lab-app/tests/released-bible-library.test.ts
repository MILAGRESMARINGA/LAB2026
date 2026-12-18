// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {BibleLibrary} from "../src/components/BibleLibrary";
import {releasedReaderChapters} from "../src/features/reader-access";

const {load,search}=vi.hoisted(()=>({load:vi.fn(),search:vi.fn()}));
vi.mock("../src/features/reader-access",async importOriginal=>({
 ...await importOriginal<typeof import("../src/features/reader-access")>(),loadReleasedReaderChapters:load,
}));
vi.mock("../src/features/bible",()=>({searchBibleVerses:search}));
vi.mock("../src/features/bible-favorites",()=>({
 listBibleFavorites:async()=>["66:22"],saveBibleFavorite:vi.fn(),
}));
vi.mock("../src/components/BibleReader",()=>({
 BibleReader:({chapterId}:{chapterId:string})=>createElement("p",{"data-chapter":chapterId},chapterId),
}));

it("uses only released chapters for books, navigation and favorites",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 load.mockResolvedValue(releasedReaderChapters(["1:1","1:3","43:1"]));
 const host=document.createElement("div");
 const root=createRoot(host);
 try{
  await act(async()=>root.render(createElement(BibleLibrary,{signedIn:true,onVideo:vi.fn()})));
  const options=(id:string)=>Array.from(host.querySelectorAll<HTMLOptionElement>(`#${id} option`)).map(o=>o.value);
  expect(options("bible-book-select")).toEqual(["Gênesis","João"]);
  expect(options("bible-chapter-select")).toEqual(["1:1","1:3"]);
  expect(host.textContent).not.toContain("Apocalipse");
  const next=Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(button=>button.textContent?.includes("Próximo"))!;
  act(()=>next.click());
  expect(host.querySelector("[data-chapter]")?.textContent).toBe("1:3");
  act(()=>next.click());
  expect(host.querySelector("[data-chapter]")?.textContent).toBe("43:1");
  expect(next.disabled).toBe(true);
 }finally{
  act(()=>root.unmount());
  vi.unstubAllGlobals();
 }
});
