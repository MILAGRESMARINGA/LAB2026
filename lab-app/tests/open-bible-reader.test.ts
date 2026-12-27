// @vitest-environment jsdom
import React, {act} from "react";
import {createRoot} from "react-dom/client";
import {expect, it, vi} from "vitest";
import {OpenBibleAbout, OpenBibleReader} from "../src/components/OpenBibleReader";
import edition from "../src/data/onbv.json";
const {readKjv} = vi.hoisted(() => ({readKjv: vi.fn()}));
vi.mock("../src/features/bible", () => ({readBibleChapter: readKjv}));

async function withReader(run: (host: HTMLElement, renderAbout: () => Promise<void>) => Promise<void>) {
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
 const host = document.createElement("div");
 const root = createRoot(host);
 try {
  await act(async () => root.render(React.createElement(OpenBibleReader)));
  await act(async () => {});
  await run(host, async () => { await act(async () => root.render(React.createElement(OpenBibleAbout))); });
 } finally {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
 }
}

it("renders literal text, section headings, verse markers and attribution", async () => {
 const text = "  Exemplo <em>literal</em>. ";
 const blocks = [
  {style: "s1", parts: [{text: "Título"}]},
  {style: "p", parts: [{verse: 1}, {text}, {note: "1.1 Nota da tradução."}]},
 ];
 vi.stubGlobal("fetch", vi.fn(async () => Response.json(Array(50).fill(blocks))));
 await withReader(async (host, renderAbout) => {
  expect(host.querySelector("h3")?.textContent).toBe("Título");
  expect(host.querySelector(".api-reading-text p span")?.textContent).toBe(text);
  expect(host.querySelector(".api-reading-text em")).toBeNull();
  expect(host.querySelector("sup")?.textContent).toBe("1");
  expect(host.querySelector(".api-reading-text")?.textContent).not.toContain("Nota da tradução");
  expect(host.querySelector("details li")?.textContent).toBe("1.1 Nota da tradução.");
  const attribution = host.querySelector("footer")?.textContent;
  edition.notice.forEach(line => expect(attribution).toContain(line));
  expect(host.querySelector("footer a")?.getAttribute("href")).toBe(edition.licenseUrl);
  await renderAbout();
  expect(host.querySelector("footer")?.textContent).toBe(attribution);
 });
});

it("retries a failed book and switches chapters without fetching it again", async () => {
 const chapters = Array.from({length: 50}, (_, index) => [{style: "p", parts: [{text: `Capítulo ${index + 1}`}]}]);
 const fetchMock = vi.fn()
  .mockResolvedValueOnce(new Response(null, {status: 503}))
  .mockResolvedValueOnce(Response.json(chapters))
  .mockResolvedValueOnce(Response.json(chapters.slice(0, 40)));
 vi.stubGlobal("fetch", fetchMock);
 await withReader(async host => {
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("Não foi possível");
  await act(async () => Array.from(host.querySelectorAll<HTMLButtonElement>("article button")).find(button => button.textContent === "Tentar novamente")?.click());
  const [, book, chapter] = Array.from(host.querySelectorAll("select"));
  const select = async (element: HTMLSelectElement, value: string) => {
   await act(async () => {
    element.value = value;
    element.dispatchEvent(new Event("change", {bubbles: true}));
   });
  };
  await select(chapter, "50");
  expect(host.querySelector("h2")?.textContent).toBe("Gênesis 50");
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await select(book, "EXO");
  expect(host.querySelector("h2")?.textContent).toBe("Êxodo 1");
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
   "/bible/onbv/GEN.json", "/bible/onbv/GEN.json", "/bible/onbv/EXO.json",
  ]);
 });
});

it("opens in Portuguese and offers King James as the only secondary translation", async () => {
 vi.stubGlobal("fetch", vi.fn(async () => Response.json(Array(50).fill([
  {style: "p", parts: [{verse: 1}, {text: "No princípio Deus criou os céus e a terra."}]},
 ]))));
 readKjv.mockResolvedValue({verses: [{number: 1, text: "In the beginning God created the heaven and the earth."}]});
 await withReader(async host => {
  const selector = host.querySelector("select")!;
  expect(Array.from(selector.options, option => option.value)).toEqual(["ONBV", "KJV"]);
  expect(selector.value).toBe("ONBV");
  expect(host.querySelector(".api-reading-text")?.getAttribute("lang")).toBe("pt-BR");
  await act(async () => {
   selector.value = "KJV";
   selector.dispatchEvent(new Event("change", {bubbles: true}));
  });
  expect(readKjv).toHaveBeenCalledWith("1:1", "KJV");
  expect(host.querySelector(".api-reading-text")?.getAttribute("lang")).toBe("en-US");
  expect(host.querySelector(".api-reading-text")?.textContent).toContain("In the beginning");
 });
});

it("centralizes public source credits without claiming that every lexical resource is published", async () => {
 vi.stubGlobal("fetch", vi.fn(async () => Response.json(Array(50).fill([{style: "p", parts: [{text: "Exemplo"}]}]))));
 await withReader(async (host, renderAbout) => {
  await renderAbout();
  const section = host.querySelector('[aria-labelledby="credits-title"]')!;
  const links = [...section.querySelectorAll("a")].map(a => a.getAttribute("href"));
  expect(links).toContain("https://github.com/STEPBible/STEPBible-Data");
  expect(links).toContain("https://creativecommons.org/licenses/by/4.0/");
  expect(links).toContain("https://bibleproject.com/pt-br/");
  expect(links).toContain("mailto:suporte@institutoavivamento.com.br");
  expect(section.textContent).toContain("não confirma a publicação integral");
  expect(section.textContent).toContain("hipóteses, não como certezas");
  expect(host.querySelector("footer")?.textContent).toContain("Copyright © 2007, 2010 by Biblica, Inc.");
 });
});
