import {describe,expect,it} from "vitest";
import {advanceLab,confirmLabChapter,createLabGroup,DAY,HOUR,joinLabGroup,seedCohortLab} from "../src/domain/cohort-lab";
import {confirmCohortChapter,createReadingCohort,joinReadingCohort,readingCohortSummary,readingMemberProgress,settleReadingCohort,type ReadingCohort} from "../src/domain/reading-cohorts";
import {historicalChapters,historicalPlan} from "../src/domain/historical-plan";

const start=Date.parse("2027-01-01T09:00:00-03:00");
const group=(id="turma-1",openedAt=start)=>createReadingCohort({id,gcId:"gc-caminho",title:id,openedAt,completionBonusXp:50});
const member=(cohort:ReadingCohort,id:string)=>cohort.members.find(row=>row.readerId===id)!;
function readStage(cohort:ReadingCohort,readerId:string,now:number){
 const stage=historicalPlan[member(cohort,readerId).day-1];
 let solo=0,team=0;
 for(const chapter of historicalChapters(stage)){
  const result=confirmCohortChapter(cohort,{readerId,chapterId:chapter.id,now});
  expect(result.error).toBeUndefined();
  cohort=result.cohort;solo+=result.earnedIndividualXp;team+=result.earnedCohortXp;
 }
 return {cohort,solo,team};
}

describe("turmas da Jornada Histórica",()=>{
 it.each([30,60])("entra no Dia 1 e com 0 XP mesmo %i dias após a abertura",delay=>{
  let cohort=joinReadingCohort(group(),"antigo",start).cohort;
  for(let day=0;day<delay;day++)cohort=readStage(cohort,"antigo",start+day*DAY).cohort;
  cohort=joinReadingCohort(cohort,"novo",start+delay*DAY).cohort;
  expect(member(cohort,"antigo").day).toBe(delay+1);
  expect(member(cohort,"novo")).toMatchObject({day:1,cohortXp:0,completedChapters:0});
  expect(readingMemberProgress(member(cohort,"novo"),start+delay*DAY).chapter?.id).toBe("1:1");
 });
 it("não antecipa a próxima etapa nem duplica XP",()=>{
  const cohort=joinReadingCohort(group(),"r",start).cohort;
  const first=confirmCohortChapter(cohort,{readerId:"r",chapterId:"1:1",now:start});
  expect(confirmCohortChapter(first.cohort,{readerId:"r",chapterId:"1:1",now:start})).toMatchObject({earnedCohortXp:0,earnedIndividualXp:0,error:"duplicate"});
  const done=readStage(cohort,"r",start);
  expect(done.solo).toBe(30);
  expect(confirmCohortChapter(done.cohort,{readerId:"r",chapterId:"1:2",now:start+DAY-1}).error).toBe("not_yet");
 });
 it("consome uma vida por resgate e não pula capítulos",()=>{
  const cohort=joinReadingCohort(group(),"r",start).cohort;
  let next=settleReadingCohort(cohort,start+30*HOUR+1);
  expect(member(next,"r").lifeUses).toEqual([{day:1,period:"2027-01",count:1}]);
  next=settleReadingCohort(next,start+54*HOUR+1);
  const time=start+78*HOUR+1;
  next=settleReadingCohort(next,time);
  expect(readingMemberProgress(member(next,"r"),time)).toMatchObject({status:"active",day:1,livesRemaining:0});
  expect(settleReadingCohort(next,time)).toEqual(next);
  const recovered=readStage(next,"r",time);
  expect(recovered.solo).toBe(24);
  expect(member(recovered.cohort,"r")).toMatchObject({day:2,completedChapters:3});
 });
 it("não usa as vidas do mês seguinte em incidente aberto antes da virada",()=>{
  const late=Date.parse("2027-01-30T12:00:00-03:00");
  const cohort=joinReadingCohort(group("janeiro",late),"r",late).cohort;
  const ended=settleReadingCohort(cohort,late+102*HOUR+1);
  expect(member(ended,"r")).toMatchObject({status:"eliminated",lifeUses:[{day:1,period:"2027-01",count:3}]});
  expect(ended.status).toBe("ended_early");
  expect(joinReadingCohort(ended,"sem-vinculo",late+103*HOUR).error).toBe("cohort_closed");
 });
 it("bloqueia reentrada nas Turmas 1 e 3, e preserva quem continua",()=>{
  for(const id of ["turma-1","turma-3"]){
   let cohort=joinReadingCohort(group(id),"queda",start).cohort;
   cohort=joinReadingCohort(cohort,"continua",start).cohort;
   for(let day=0;day<5;day++)cohort=readStage(cohort,"continua",start+day*DAY).cohort;
   const now=start+5*DAY;
   cohort=settleReadingCohort(cohort,now);
   expect(cohort.status).toBe("active");
   expect(readingCohortSummary(cohort)).toMatchObject({entrants:2,active:1,eliminated:1});
   expect(joinReadingCohort(cohort,"queda",now).error).toBe("eliminated");
   expect(readStage(cohort,"continua",now).cohort.members[1].completedStages).toBe(6);
  }
  const restart=joinReadingCohort(group("turma-4",start+5*DAY),"queda",start+5*DAY);
  expect(restart.error).toBeUndefined();
  expect(member(restart.cohort,"queda")).toMatchObject({day:1,cohortXp:0});
 });
 it("conclui os 1.189 capítulos e premia apenas a turma com o bônus configurado",()=>{
  let cohort=joinReadingCohort(group(),"r",start).cohort;
  let individual=0,groupXp=0;
  for(let day=0;day<365;day++){
   const stage=readStage(cohort,"r",start+day*DAY);
   individual+=stage.solo;groupXp+=stage.team;cohort=stage.cohort;
  }
  expect(individual).toBe(11890);
  expect(groupXp-individual).toBe(50);
  expect(cohort.status).toBe("completed");
  expect(member(cohort,"r")).toMatchObject({status:"completed",completedStages:365,completedChapters:1189,completionBonus:50});
  expect(readingCohortSummary(cohort)).toMatchObject({completionPercentage:100,topCompletedStages:365,active:0});
 });
 it("reinicia sozinho sem apagar XP e não recarrega vidas ao trocar de turma no mesmo mês",()=>{
  let state=joinLabGroup(seedCohortLab("empty"),"turma-1","lia");
  for(const chapter of historicalChapters(historicalPlan[0]))state=confirmLabChapter(state,"lia",chapter.id);
  const missed=state.now+DAY+102*HOUR+1;
  state=advanceLab(state,missed);
  expect(state.personal.lia).toBe(150);
  expect(member(state.solo.lia!,"lia")).toMatchObject({day:1,cohortXp:0,priorLifeUse:{"2027-01":3}});
  expect(joinLabGroup(state,"turma-1","lia").notice).toContain("só pode entrar em uma nova turma");
  state=createLabGroup(state,"caminho","Outra tentativa");
  state=joinLabGroup(state,"turma-2","lia");
  const joined=member(state.groups[1],"lia");
  expect(readingMemberProgress(joined,state.now)).toMatchObject({day:1,livesRemaining:0,cohortXp:0});
  expect(state.personal.lia).toBe(150);
  state=advanceLab(state,state.now+30*HOUR+1);
  expect(member(state.groups[1],"lia").status).toBe("eliminated");
  expect(member(state.solo.lia!,"lia").priorLifeUse).toEqual({"2027-01":3});
 });
});
