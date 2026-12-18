import catalog from "../data/onbv.json";

export const OPEN_PORTUGUESE_EDITION = "ONBV";
export const OPEN_BIBLE_TITLE = "Biblica® Open Nova Bíblia Viva 2007";
export const KING_JAMES_EDITION = "KJV";
export const KING_JAMES_TITLE = "King James Version (inglês)";

export type OpenBiblePart = {text: string; style?: string} | {verse: number} | {note: string};
export type OpenBibleBlock = {style: string; parts: OpenBiblePart[]};
export type OpenBibleBook = typeof catalog.books[number];

const books = new Map<string, Promise<OpenBibleBlock[][]>>();

export function loadOpenBibleBook(book: OpenBibleBook): Promise<OpenBibleBlock[][]> {
 const cached = books.get(book.id);
 if (cached) return cached;
 const request = fetch(`/bible/onbv/${book.id}.json`, {signal: AbortSignal.timeout(15000)})
  .then(async response => {
   if (!response.ok) throw Error("Livro indisponível.");
   const chapters = await response.json();
   if (!Array.isArray(chapters) || chapters.length !== book.chapters) throw Error("Livro inválido.");
   return chapters as OpenBibleBlock[][];
  })
  .catch(error => {
   books.delete(book.id);
   throw error;
  });
 books.set(book.id, request);
 return request;
}

export function openBibleVerses(blocks: OpenBibleBlock[]) {
 const verses: {number: number; text: string}[] = [];
 let current: typeof verses[number] | undefined;
 for (const block of blocks) {
  if (["s1", "d", "sp", "qa", "b"].includes(block.style)) continue;
  let continuation = true;
  for (const part of block.parts) {
   if ("verse" in part) {
    current = {number: part.verse, text: ""};
    verses.push(current);
    continuation = false;
   } else if ("text" in part && current) {
    if (continuation && current.text && !/\s$/.test(current.text) && !/^\s/.test(part.text)) current.text += " ";
    current.text += part.text;
    continuation = false;
   }
  }
 }
 return verses;
}

export async function readOpenBibleVerses(bookIndex: number, chapter: number) {
 const blocks = (await loadOpenBibleBook(catalog.books[bookIndex]))[chapter - 1];
 return openBibleVerses(blocks);
}
