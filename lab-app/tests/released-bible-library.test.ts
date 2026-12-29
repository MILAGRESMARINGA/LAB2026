// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {BibleLibrary} from "../src/components/BibleLibrary";
import {releasedReaderChapters} from "../src/features/reader-access";

const {load,search,readerProps}=vi.hoisted(()=>({load:vi.fn(),search:vi.fn(),readerProps:vi.fn()}));
vi.mock("../src/features/reader-access",async importOriginal=>({
 ...await importOriginal<typeof import("../src/features/reader-access")>(),loadReleasedReaderChapters:load,
}));
vi.mock("../src/features/bible",()=>({searchBibleVerses:search}));
vi.mock("../src/features/bible-favorites",()=>({
 listBibleFavorites:async()=>["66:22"],saveBibleFavorite:vi.fn(),
}));
vi.mock("../src/components/BibleReader",()=>({
 BibleReader:(props:{chapterId:string;referenceScope:ReadonlySet<string>;onReferenceChapter:(id:string,verse:number|null)=>void;focusReference?:boolean;highlightVerse?:number|null})=>{readerProps(props);return createElement("p",{"data-chapter":props.chapterId},props.chapterId)},
}));

it("uses only released chapters for books, navigation and favorites",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 vi.stubGlobal("scrollTo",vi.fn());
 load.mockResolvedValue(releasedReaderChapters(["1:1","1:3","43:1"]));
 const host=document.createElement("div");
 const root=createRoot(host);
 try{
  await act(async()=>root.render(createElement(BibleLibrary,{signedIn:true,onVideo:vi.fn()})));
  const options=(id:string)=>Array.from(host.querySelectorAll<HTMLOptionElement>(`#${id} option`)).map(o=>o.value);
  expect(options("bible-book-select")).toEqual(["Gênesis","João"]);
  expect(Array.from(host.querySelectorAll<HTMLOptGroupElement>("#bible-book-select optgroup")).map(group=>group.label)).toEqual(["Antigo Testamento","Novo Testamento"]);
  expect(options("bible-chapter-select")).toEqual(["1:1","1:3"]);
  expect(host.textContent).not.toContain("Apocalipse");
  const next=Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(button=>button.textContent?.includes("Próximo"))!;
  act(()=>next.click());
  expect(host.querySelector("[data-chapter]")?.textContent).toBe("1:3");
  act(()=>next.click());
  expect(host.querySelector("[data-chapter]")?.textContent).toBe("43:1");
  expect(next.disabled).toBe(true);
  const current=readerProps.mock.lastCall![0];
  expect([...current.referenceScope]).toEqual(['1:1','1:3','43:1']);
  act(()=>current.onReferenceChapter('66:22',1));
  expect(host.querySelector('[data-chapter]')?.textContent).toBe('43:1');
  act(()=>current.onReferenceChapter('1:3',2));
  expect(host.querySelector('[data-chapter]')?.textContent).toBe('1:3');
  expect(readerProps.mock.lastCall![0]).toMatchObject({highlightVerse:2,focusReference:true});
 }finally{
  act(()=>root.unmount());
  vi.unstubAllGlobals();
 }
});
