import {historicalChapters,historicalPlan,HISTORICAL_PLAN_ID} from "./historical-plan";
import {CLOCK_RULES,incidentMonth,monthlyLifeBalance,quotePassage,stageXp} from "./journey-clock-next";

const HOUR=3_600_000;
const DAY=CLOCK_RULES.normalHours*HOUR;
const GRACE=CLOCK_RULES.graceHours*HOUR;
const RESCUE=CLOCK_RULES.lifeExtensionHours*HOUR;
const STAGES=historicalPlan.map(historicalChapters);
export const DEMO_COHORT_COMPLETION_XP=25; // Illustrative only; not a launch policy.
export type CohortErrorCode="not_open"|"cohort_closed"|"already_joined"|"eliminated"|"not_joined"|"already_finished"|"not_yet"|"wrong_chapter"|"duplicate";
export type ReadingMember={
 readerId:string; joinedAt:number; status:"active"|"completed"|"eliminated";
 day:number; stageActivatedAt:number; confirmedChapterIds:string[];
 completedStages:number; completedChapters:number; cohortXp:number; completionBonus:number;
 priorLifeUse:Readonly<Record<string,number>>; lifeUses:{day:number;period:string;count:number}[]; endedAt:number|null;
};
export type ReadingCohort={
 id:string; gcId:string; title:string; planId:typeof HISTORICAL_PLAN_ID;
 openedAt:number; lastCheckedAt:number; endedAt:number|null; completionBonusXp:number;
 status:"open"|"active"|"completed"|"ended_early"; members:ReadingMember[];
};
const iso=(milliseconds:number)=>new Date(milliseconds).toISOString();
const totalFor=(member:ReadingMember,period:string,excludingDay:number|null=null)=>(member.priorLifeUse[period]??0)+member.lifeUses.reduce((sum,use)=>sum+(use.period===period&&use.day!==excludingDay?use.count:0),0);
const finiteTime=(value:number)=>Number.isFinite(new Date(value).getTime());

export function createReadingCohort(input:{id:string;gcId:string;title:string;openedAt:number;completionBonusXp?:number}):ReadingCohort{
 const completionBonusXp=input.completionBonusXp??DEMO_COHORT_COMPLETION_XP;
 if(!input.id.trim()||!input.gcId.trim()||!input.title.trim()||!finiteTime(input.openedAt)||!Number.isSafeInteger(completionBonusXp)||completionBonusXp<0)throw Error("Turma inválida.");
 return {...input,completionBonusXp,planId:HISTORICAL_PLAN_ID,lastCheckedAt:input.openedAt,endedAt:null,status:"open",members:[]};
}

function settleMember(member:ReadingMember,now:number):ReadingMember{
 if(member.status!=="active"||now<=member.stageActivatedAt+DAY+GRACE)return member;
 const grace=member.stageActivatedAt+DAY+GRACE;
 const period=incidentMonth(iso(grace));
 const availableAtIncident=monthlyLifeBalance(totalFor(member,period,member.day));
 const quote=quotePassage(iso(member.stageActivatedAt),iso(now),availableAtIncident);
 const count=Math.min(quote.requiredLives,availableAtIncident);
 const prior=member.lifeUses.find(use=>use.day===member.day);
 const lifeUses=count===(prior?.count??0)?member.lifeUses:[...member.lifeUses.filter(use=>use.day!==member.day),{day:member.day,period,count}];
 if(quote.phase==="failed")return {...member,lifeUses,status:"eliminated",endedAt:grace+availableAtIncident*RESCUE};
 return lifeUses===member.lifeUses?member:{...member,lifeUses};
}

function deriveCohort(cohort:ReadingCohort):ReadingCohort{
 if(!cohort.members.length||cohort.members.some(member=>member.status==="active"))return cohort;
 return {...cohort,status:cohort.members.some(member=>member.status==="completed")?"completed":"ended_early",endedAt:Math.max(...cohort.members.map(member=>member.endedAt??cohort.lastCheckedAt))};
}

export function settleReadingCohort(cohort:ReadingCohort,now:number):ReadingCohort{
 if(!finiteTime(now))throw Error("Horário inválido.");
 if(now<cohort.lastCheckedAt||cohort.status==="completed"||cohort.status==="ended_early")return cohort;
 return deriveCohort({...cohort,lastCheckedAt:now,members:cohort.members.map(member=>settleMember(member,now))});
}

type JoinResult={cohort:ReadingCohort; error?:CohortErrorCode};
export function joinReadingCohort(previous:ReadingCohort,readerId:string,now:number,priorLifeUse:Readonly<Record<string,number>>={}):JoinResult{
 if(!readerId.trim())throw Error("Leitor inválido.");
 const cohort=settleReadingCohort(previous,now);
 const existing=cohort.members.find(member=>member.readerId===readerId);
 if(existing)return {cohort,error:existing.status==="eliminated"?"eliminated":"already_joined"};
 if(now<cohort.openedAt)return {cohort,error:"not_open"};
 if(now<cohort.lastCheckedAt)return {cohort,error:"not_yet"};
 if(cohort.status==="completed"||cohort.status==="ended_early")return {cohort,error:"cohort_closed"};
 const member:ReadingMember={readerId,joinedAt:now,status:"active",day:1,stageActivatedAt:now,confirmedChapterIds:[],completedStages:0,completedChapters:0,cohortXp:0,completionBonus:0,priorLifeUse:{...priorLifeUse},lifeUses:[],endedAt:null};
 return {cohort:{...cohort,status:"active",members:[...cohort.members,member]}};
}

export type ConfirmReadingResult={cohort:ReadingCohort; earnedIndividualXp:number; earnedCohortXp:number; error?:CohortErrorCode};
export function confirmCohortChapter(previous:ReadingCohort,input:{readerId:string;chapterId:string;now:number}):ConfirmReadingResult{
 const {readerId,chapterId,now}=input;
 const cohort=settleReadingCohort(previous,now);
 const fail=(error:CohortErrorCode):ConfirmReadingResult=>({cohort,earnedIndividualXp:0,earnedCohortXp:0,error});
 const member=cohort.members.find(candidate=>candidate.readerId===readerId);
 if(!member)return fail("not_joined");
 if(member.status==="eliminated")return fail("eliminated");
 if(member.status==="completed")return fail("already_finished");
 if(now<cohort.lastCheckedAt||now<member.stageActivatedAt)return fail("not_yet");
 if(member.confirmedChapterIds.includes(chapterId))return fail("duplicate");
 const chapters=STAGES[member.day-1];
 if(chapters[member.confirmedChapterIds.length]?.id!==chapterId)return fail("wrong_chapter");
 const chapterIds=[...member.confirmedChapterIds,chapterId];
 let next:ReadingMember={...member,confirmedChapterIds:chapterIds,completedChapters:member.completedChapters+1};
 let earnedIndividualXp=0;
 let earnedCohortXp=0;
 if(chapterIds.length===chapters.length){
  const elapsed=now-member.stageActivatedAt;
  const penaltyXp=elapsed<=DAY?0:elapsed<=DAY+3*HOUR?3:6;
  earnedIndividualXp=stageXp({chapterIds,penaltyXp});
  const finished=member.day===STAGES.length;
  const completionBonus=finished?cohort.completionBonusXp:0;
  earnedCohortXp=earnedIndividualXp+completionBonus;
  next={...next,completedStages:member.completedStages+1,cohortXp:member.cohortXp+earnedCohortXp,completionBonus};
  next=finished?{...next,status:"completed",endedAt:now}:{...next,day:member.day+1,stageActivatedAt:Math.max(member.stageActivatedAt+DAY,now),confirmedChapterIds:[]};
 }
 return {cohort:deriveCohort({...cohort,members:cohort.members.map(candidate=>candidate.readerId===readerId?next:candidate)}),earnedIndividualXp,earnedCohortXp};
}

export function readingMemberProgress(member:ReadingMember,now:number){
 const period=incidentMonth(iso(now));
 const livesRemaining=monthlyLifeBalance(totalFor(member,period));
 const active=member.status==="active";
 const graceAt=member.stageActivatedAt+DAY+GRACE;
 const incidentPeriod=incidentMonth(iso(graceAt));
 const passage=active&&now>=member.stageActivatedAt?quotePassage(iso(member.stageActivatedAt),iso(now),monthlyLifeBalance(totalFor(member,incidentPeriod,member.day))):null;
 return {
  day:member.day, status:member.status,
  chapter:active?STAGES[member.day-1][member.confirmedChapterIds.length]??null:null,
  livesRemaining, completedStages:member.completedStages, completedChapters:member.completedChapters,
  unlockAt:member.stageActivatedAt, normalAt:member.stageActivatedAt+DAY, graceAt,
  rescueUntil:passage?.rescueLimitAt?Date.parse(passage.rescueLimitAt):null,
  incidentPeriod:passage?.incidentPeriod, phase:passage?.phase,
  waiting:active&&now<member.stageActivatedAt, activeCohortXp:member.status==="eliminated"?0:member.cohortXp,
  cohortXp:member.cohortXp,
 };
}

export function readingCohortSummary(cohort:ReadingCohort){
 const entrants=cohort.members.length;
 const completed=cohort.members.filter(member=>member.status==="completed").length;
 const eliminated=cohort.members.filter(member=>member.status==="eliminated").length;
 return {entrants,completed,eliminated,active:entrants-completed-eliminated,
  completionPercentage:entrants?100*completed/entrants:0,
  eliminationPercentage:entrants?100*eliminated/entrants:0,
  topCompletedStages:cohort.members.reduce((best,member)=>Math.max(best,member.completedStages),0),
 };
}
