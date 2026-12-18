import {bibleReferenceById} from "../domain/bible-navigation";
import {readOpenBibleVerses} from "./open-bible";

export type DemoChapter={book:string;chapter:number;verses:{number:number;text:string}[]};

export async function loadDemoChapter(id:string):Promise<DemoChapter>{
 const {book,chapter,bookIndex}=bibleReferenceById(id);
 return {book,chapter,verses:await readOpenBibleVerses(bookIndex,chapter)};
}
