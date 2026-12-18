import {CHAPTERS} from "../domain/canon";
import {supabase} from "../lib/supabase";

export function releasedReaderChapters(ids:readonly string[]) {
 const released=new Set(ids);
 return CHAPTERS.filter(chapter=>released.has(chapter.id));
}

export async function loadReleasedReaderChapters() {
 if(!supabase)throw Error("Não foi possível consultar sua Jornada.");
 const ids:string[]=[];
 const pageSize=500;
 for(let offset=0;;offset+=pageSize){
  const {data,error}=await supabase.rpc("lab_reader_chapters").order("chapter_id").range(offset,offset+pageSize-1);
  if(error||!Array.isArray(data))throw Error("Não foi possível consultar os capítulos liberados.");
  ids.push(...data.map(row=>row.chapter_id));
  if(data.length<pageSize)return releasedReaderChapters(ids);
 }
}
