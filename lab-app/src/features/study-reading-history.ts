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
 const [classic,v2,runs,stages]=await Promise.all([
  loadChecks("lab_game_chapter_checks"),
  includeV2?loadChecks("lab_v2_chapter_checks"):Promise.resolve([]),
  loadCompletedClassicRuns(),
  includeV2?loadCompletedV2Stages():Promise.resolve([]),
 ]);
 const eligible=eligibleStudyChecks(classic,v2,runs,stages);
 const confirmed=new Set([...eligible.classic,...eligible.v2].map(check=>check.chapter_id));
 return {chapters:CHAPTERS.filter(chapter=>confirmed.has(chapter.id)),v2:eligible.v2};
}

export function selectedV2Day(chapterIds:readonly string[],checks:readonly ReadingCheck[],runId:string|null){
 if(!runId||!chapterIds.length)return null;
 const stagesByChapter=new Map(checks.filter(check=>check.run_id===runId)
  .map(check=>[check.chapter_id,check.day_number]));
 const day=stagesByChapter.get(chapterIds[0]);
 return day!==undefined&&chapterIds.every(chapterId=>stagesByChapter.get(chapterId)===day)?day:null;
}

type ClassicRun={id:string;completed_days:number};
type V2Day={run_id:string;day_number:number};

async function loadCompletedClassicRuns():Promise<ClassicRun[]>{
 const runs:ClassicRun[]=[];
 for(let start=0;;start+=pageSize){
  const {data,error}=await supabase!.from("lab_game_runs").select("id,completed_days")
   .gt("completed_days",0).order("id").range(start,start+pageSize-1);
  if(error)throw error;
  runs.push(...data);
  if(data.length<pageSize)return runs;
 }
}

async function loadCompletedV2Stages():Promise<V2Day[]>{
 const days:V2Day[]=[];
 for(let start=0;;start+=pageSize){
  const {data,error}=await supabase!.from("lab_v2_stages").select("run_id,day_number")
   .not("completed_at","is",null).order("run_id").order("day_number").range(start,start+pageSize-1);
  if(error)throw error;
  days.push(...data);
  if(data.length<pageSize)return days;
 }
}

export function eligibleStudyChecks(classic:ReadingCheck[],v2:ReadingCheck[],runs:ClassicRun[],stages:V2Day[]){
 const classicCompleted=new Map(runs.map(run=>[run.id,run.completed_days]));
 const stageKey=(stage:V2Day)=>stage.run_id+":"+stage.day_number;
 const v2Completed=new Set(stages.map(stageKey));
 return {
  classic:classic.filter(check=>check.day_number<=(classicCompleted.get(check.run_id)??0)),
  v2:v2.filter(check=>v2Completed.has(stageKey(check))),
 };
}
