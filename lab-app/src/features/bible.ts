import {supabase} from "../lib/supabase";
import {bibleReferenceById} from "../domain/bible-navigation";
import type {JesusSpeechSpan} from "../domain/bible-speech";
export {splitVerseSpeech} from "../domain/bible-speech";
export type {JesusSpeechSpan} from "../domain/bible-speech";
export type BibleVerse={number:number;text:string};
export type BibleChapter={edition:string;chapter_id:string;book_name:string;chapter_number:number;verses:BibleVerse[]};
export const DEFAULT_EDITION="ALM1911";
export const OPEN_PORTUGUESE_EDITION="ONBV";
export const LICENSED_PORTUGUESE_EDITION="NVI";
export type BibleEdition={code:string;title:string;available:boolean;requires_auth:boolean;license_label:string};
export const FALLBACK_BIBLE_EDITIONS:readonly BibleEdition[]=[
 {code:"ALM1911",title:"Almeida 1911",available:true,requires_auth:false,license_label:"Domínio público: edição histórica de 1911"},
 {code:"KJV",title:"King James Version (1611/1769)",available:true,requires_auth:false,license_label:"Texto clássico em inglês; alinhamento Strong às fontes STEPBible."},
];
function validateReference(chapterId:string){try{bibleReferenceById(chapterId)}catch{throw Error("Referência inválida")}}
export const PUBLIC_BIBLE_EDITIONS=Object.freeze(["ALM1911","KJV",OPEN_PORTUGUESE_EDITION] as const);
export function isPublicBibleEdition(code:string):boolean{return PUBLIC_BIBLE_EDITIONS.some(edition=>edition===code)}
async function hasBibleAccount(){
 if(!supabase)return false;
 const {data,error}=await supabase.auth.getSession();
 return !error&&!!data.session?.user.id&&!data.session.user.is_anonymous;
}
async function validateEdition(edition:string){
 if(isPublicBibleEdition(edition))return;
 if(edition===LICENSED_PORTUGUESE_EDITION&&await hasBibleAccount())return;
 throw Error("Edição indisponível: escolha uma tradução no leitor.");
}
export async function listBibleEditions():Promise<BibleEdition[]>{
 if(!supabase)return FALLBACK_BIBLE_EDITIONS.map(edition=>({...edition}));
 const {data,error}=await supabase.from("lab_bible_edition_availability").select("code,title,available,requires_auth,license_label").order("display_order");
 if(error||!Array.isArray(data)||!data.length)return FALLBACK_BIBLE_EDITIONS.map(edition=>({...edition}));
 const editions=(data as BibleEdition[]).filter(edition=>edition.available);
 const licensed=editions.some(edition=>edition.code===LICENSED_PORTUGUESE_EDITION&&edition.requires_auth===true)
  &&await hasBibleAccount();
 return editions.filter(edition=>isPublicBibleEdition(edition.code)
  ||(licensed&&edition.code===LICENSED_PORTUGUESE_EDITION&&edition.requires_auth===true));
}
export async function readBibleChapter(chapterId:string,edition=DEFAULT_EDITION):Promise<BibleChapter>{
 validateReference(chapterId);await validateEdition(edition);
 if(!supabase)throw Error("Leitor indisponível: falta configurar a conexão do LABGAME");
 const {data,error}=await supabase.from("lab_bible_chapters")
 .select("edition,chapter_id,book_name,chapter_number,verses")
 .eq("edition",edition).eq("chapter_id",chapterId).single();
 if(error)throw Error("Não foi possível carregar o capítulo da Bíblia. Tente novamente.");
 if(!data||!Array.isArray(data.verses)||data.verses.length===0)throw Error("Texto bíblico não disponível.");
 return data as BibleChapter;
}

/** Missing/unreviewed annotations never imply that a complete verse is Jesus' speech. */
export async function readBibleSpeechSpans(chapterId:string,edition=DEFAULT_EDITION):Promise<Record<number,JesusSpeechSpan[]>>{
 validateReference(chapterId);await validateEdition(edition);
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
export async function searchBibleVerses(query:string,limit=40):Promise<BibleSearchHit[]>{
 if(!supabase)throw Error("Banco da Bíblia indisponível");
 const term=query.trim();
 if(term.length<2||term.length>100)throw Error("Digite de 2 a 100 caracteres para pesquisar");
 const {data,error}=await supabase.rpc("lab_bible_search",{p_query:term,p_limit:Math.min(50,Math.max(1,limit))});
 if(error)throw Error("Não foi possível pesquisar os versículos. Tente novamente.");
 return (data??[]) as BibleSearchHit[];
}
