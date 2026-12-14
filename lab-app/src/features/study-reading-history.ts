import {supabase} from "../lib/supabase";
import {CHAPTERS} from "../domain/canon";

export type ReadingCheck={chapter_id:string;day_number:number;run_id:string};
const pageSize=500;

async function loadChecks(table:"lab_game_chapter_checks"|"lab_v2_chapter_checks"):Promise<ReadingCheck[]>{
 const checks:ReadingCheck[]=[];
 for(let start=0;;start+=pageSize){
  const {data,error}=await supabase!.from(table).select("chapter_id,day_number,run_id")
   .order("run_id").order("day_number").order("chapter_id").range(start,start+pageSize-1);
  if(error)throw error;
  checks.push(...data);
  if(data.length<pageSize)return checks;
 }
}

/** Each table exposes only the signed-in reader's confirmations under RLS. */
export async function loadStudyReadingHistory(includeV2:boolean){
 if(!supabase)throw Error("O histórico de leituras está indisponível.");
 const [classic,v2]=await Promise.all([
  loadChecks("lab_game_chapter_checks"),
  includeV2?loadChecks("lab_v2_chapter_checks"):Promise.resolve([]),
 ]);
 const confirmed=new Set([...classic,...v2].map(check=>check.chapter_id));
 return {chapters:CHAPTERS.filter(chapter=>confirmed.has(chapter.id)),v2};
}

export function selectedV2Day(chapterIds:readonly string[],checks:readonly ReadingCheck[],runId:string|null){
 if(!runId||!chapterIds.length)return null;
 const stagesByChapter=new Map(checks.filter(check=>check.run_id===runId)
  .map(check=>[check.chapter_id,check.day_number]));
 const day=stagesByChapter.get(chapterIds[0]);
 return day!==undefined&&chapterIds.every(chapterId=>stagesByChapter.get(chapterId)===day)?day:null;
}
