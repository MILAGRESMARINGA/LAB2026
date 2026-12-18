import {readFileSync} from "node:fs";
import {expect, it} from "vitest";
import edition from "../src/data/onbv.json";

type Block = {style: string; parts: {verse?: number; text?: string; note?: string}[]};
const read = (id: string): Block[][] =>
 JSON.parse(readFileSync(new URL(`../public/bible/onbv/${id}.json`, import.meta.url), "utf-8"));

it("ships the complete canon, from Genesis to Revelation", () => {
 expect(edition.books).toHaveLength(66);
 expect(new Set(edition.books.map(item => item.id)).size).toBe(66);
 expect(edition.books[0].id).toBe("GEN");
 expect(edition.books.at(-1)?.id).toBe("REV");
});

it("ships all 1,189 chapters with 31,105 ordered verse markers", () => {
 let chaptersTotal = 0;
 let versesTotal = 0;
 for (const book of edition.books) {
  const chapters = read(book.id);
  expect(chapters.length).toBe(book.chapters);
  chaptersTotal += chapters.length;
  for (const blocks of chapters) {
   const markers = blocks.flatMap(block => block.parts.flatMap(part => part.verse ?? []));
   expect(markers).toEqual(Array.from({length: markers.length}, (_, index) => index + 1));
   versesTotal += markers.length;
  }
 }
 expect(chaptersTotal).toBe(1189);
 expect(versesTotal).toBe(31105);
});

it("preserves the original wording and in-paragraph spacing", () => {
 const genesis = read("GEN")[0];
 expect(genesis[0].parts).toEqual([
  {verse: 1}, {text: "No princípio Deus criou os céus e a terra."},
 ]);
 expect(genesis[2].parts[1].text).toBe("Deus disse: “Haja luz”, e houve luz. ");
});

it("preserves poetic paragraphs and separates translator notes", () => {
 const psalms = read("PSA");
 expect(psalms.flat().some(block => block.style === "q2")).toBe(true);
 expect(psalms.flat().some(block => block.parts.some(part => part.note))).toBe(true);
});

it("identifies the official edition and CC BY-SA license", () => {
 expect(edition.notice[0].trimEnd()).toBe("Biblica® Open Nova Bíblia Viva™");
 expect(edition.notice[1].trimEnd()).toBe("Copyright © 2007, 2010 by Biblica, Inc.");
 expect(edition.licenseUrl).toBe("https://creativecommons.org/licenses/by-sa/4.0");
});
