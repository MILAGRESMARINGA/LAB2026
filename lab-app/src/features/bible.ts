import {supabase} from "../lib/supabase";
import catalog from "../data/onbv.json";
import {KING_JAMES_EDITION,KING_JAMES_TITLE,OPEN_BIBLE_TITLE,OPEN_PORTUGUESE_EDITION,loadOpenBibleBook,openBibleVerses,readOpenBibleVerses} from "./open-bible";
export {OPEN_PORTUGUESE_EDITION} from "./open-bible";
import {bibleReferenceById} from "../domain/bible-navigation";
import type {JesusSpeechSpan} from "../domain/bible-speech";
export {splitVerseSpeech} from "../domain/bible-speech";
export type {JesusSpeechSpan} from "../domain/bible-speech";
export type BibleVerse={number:number;text:string};
export type BibleChapter={edition:string;chapter_id:string;book_name:string;chapter_number:number;verses:BibleVerse[]};
export const DEFAULT_EDITION=OPEN_PORTUGUESE_EDITION;
export type BibleEdition={code:string;title:string;available:boolean;requires_auth:boolean;license_label:string};
export const FALLBACK_BIBLE_EDITIONS:readonly BibleEdition[]=[
 {code:OPEN_PORTUGUESE_EDITION,title:OPEN_BIBLE_TITLE,available:true,requires_auth:false,license_label:"CC BY-SA 4.0"},
 {code:KING_JAMES_EDITION,title:KING_JAMES_TITLE,available:true,requires_auth:false,license_label:"Texto clássico em inglês; alinhamento Strong às fontes STEPBible."},
];
function validateReference(chapterId:string){try{return bibleReferenceById(chapterId)}catch{throw Error("Referência inválida")}}
export const PUBLIC_BIBLE_EDITIONS=Object.freeze([OPEN_PORTUGUESE_EDITION,KING_JAMES_EDITION] as const);
export function isPublicBibleEdition(code:string):boolean{return PUBLIC_BIBLE_EDITIONS.some(edition=>edition===code)}
function validateEdition(edition:string){if(!isPublicBibleEdition(edition))throw Error("Edição indisponível: escolha uma tradução no leitor.")}
export async function listBibleEditions():Promise<BibleEdition[]>{
 if(!supabase)return FALLBACK_BIBLE_EDITIONS.map(edition=>({...edition}));
 const {data,error}=await supabase.from("lab_bible_edition_availability").select("code,title,available,requires_auth,license_label").order("display_order");
 if(error||!Array.isArray(data)||!data.length)return FALLBACK_BIBLE_EDITIONS.map(edition=>({...edition}));
 return FALLBACK_BIBLE_EDITIONS.filter(edition=>edition.code===OPEN_PORTUGUESE_EDITION
  || data.some(item=>item.code===edition.code&&item.available)).map(edition=>({...edition}));
}
export async function readBibleChapter(chapterId:string,edition:string=DEFAULT_EDITION):Promise<BibleChapter>{
 const reference=validateReference(chapterId);validateEdition(edition);
 if(edition===OPEN_PORTUGUESE_EDITION){
  const verses=await readOpenBibleVerses(reference.bookIndex,reference.chapter);
  return {edition,chapter_id:chapterId,book_name:reference.book,chapter_number:reference.chapter,verses};
 }
 if(!supabase)throw Error("Leitor indisponível: falta configurar a conexão do LABGAME");
 const {data,error}=await supabase.from("lab_bible_chapters")
 .select("edition,chapter_id,book_name,chapter_number,verses")
 .eq("edition",edition).eq("chapter_id",chapterId).single();
 if(error)throw Error("Não foi possível carregar o capítulo da Bíblia. Tente novamente.");
 if(!data||!Array.isArray(data.verses)||data.verses.length===0)throw Error("Texto bíblico não disponível.");
 return data as BibleChapter;
}

/** Missing/unreviewed annotations never imply that a complete verse is Jesus' speech. */
export async function readBibleSpeechSpans(chapterId:string,edition:string=DEFAULT_EDITION):Promise<Record<number,JesusSpeechSpan[]>>{
 validateReference(chapterId);validateEdition(edition);
 if(!supabase)return {};
 const {data,error}=await supabase.from("lab_bible_jesus_speech").select("verse_number,start_utf16,end_utf16,source_text").eq("edition",edition).eq("chapter_id",chapterId);
 if(error||!Array.isArray(data))return {};
 const result:Record<number,JesusSpeechSpan[]>={};
 for(const row of data){
  if(!Number.isInteger(row.verse_number)||row.verse_number<1||typeof row.source_text!=="string")continue;
  (result[row.verse_number]??=[]).push({start:row.start_utf16,end:row.end_utf16,sourceText:row.source_text});
 }
 return result;
}

export type BibleSearchHit={
 book_name:string;chapter_id:string;chapter_number:number;
 verse_number:number;verse_text:string;
};
const normalizeSearch=(text:string)=>text.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("pt-BR");

export async function searchBibleVerses(query:string,limit=40,released?:ReadonlySet<string>):Promise<BibleSearchHit[]>{
 const term=query.trim();
 if(term.length<2||term.length>100)throw Error("Digite de 2 a 100 caracteres para pesquisar");
 const words=normalizeSearch(term).match(/[\p{L}\p{N}]+/gu);
 if(!words)return [];
 const maximum=Math.min(50,Math.max(1,limit));
 const matches:BibleSearchHit[]=[];
 try{
  for(let offset=0;offset<catalog.books.length&&matches.length<maximum;offset+=6){
   const batch=catalog.books.slice(offset,offset+6);
   const books=await Promise.all(batch.map((book,index)=>{
    const prefix=(offset+index+1)+":";
    return !released||Array.from(released).some(id=>id.startsWith(prefix))?loadOpenBibleBook(book):[];
   }));
   for(const [index,chapters] of books.entries()){
    for(const [chapter,blocks] of chapters.entries()){
     const chapterId=`${offset+index+1}:${chapter+1}`;
     if(released&&!released.has(chapterId))continue;
     for(const verse of openBibleVerses(blocks)){
      const verseWords=new Set(normalizeSearch(verse.text).match(/[\p{L}\p{N}]+/gu));
      if(!words.every(word=>verseWords.has(word)))continue;
      matches.push({book_name:batch[index].name,chapter_id:chapterId,
       chapter_number:chapter+1,verse_number:verse.number,verse_text:verse.text});
      if(matches.length===maximum)return matches;
     }
    }
   }
  }
 }catch{throw Error("Não foi possível pesquisar os versículos. Tente novamente.");}
 return matches;
}
