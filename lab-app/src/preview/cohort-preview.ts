/** Product simulation only. No server client, browser storage, rewards API or account mutations. */
import {historicalChapters,historicalPlan} from '../domain/historical-plan';
export type PreviewRole='leader'|'reader';
export type Person={id:string;name:string;personalXp:number;individualDay:number;lifeIncidents:{id:string;month:string}[]};
export type Enrollment={personId:string;joinedOn:string;status:'active'|'completed'|'eliminated'|'left';late:boolean;completedDays:number;xp:number;nextOpen:string};
export type Cohort={id:string;title:string;start:string;accepting:boolean;status:'scheduled'|'active'|'ended';closedBecause?:'originals_finished'|'manual';members:Enrollment[];requests:string[]};
export type PreviewState={date:string;serial:number;people:Person[];cohorts:Cohort[];awards:string[]};
export const demoReaderId='demo-reader';
export const demoLeaderId='demo-leader';
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
export function validCivilDate(value:string){
 return dayPattern.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
}
export function shiftDate(value:string,days:number){
 if(!validCivilDate(value)||!Number.isInteger(days))throw Error('Data inválida.');
 const date=new Date(value+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+days);
 return date.toISOString().slice(0,10);
}
export const monthOf=(date:string)=>date.slice(0,7);
export const lifeBalance=(person:Person,date:string)=>Math.max(0,3-person.lifeIncidents.filter(i=>i.month===monthOf(date)).length);
export function createPreviewState():PreviewState{
 return {date:'2027-01-13',serial:1,awards:[],people:[
  {id:demoLeaderId,name:'Ana Martins',personalXp:1240,individualDay:13,lifeIncidents:[]},
  {id:'demo-bruno',name:'Bruno Costa',personalXp:970,individualDay:13,lifeIncidents:[]},
  {id:demoReaderId,name:'Clara Oliveira',personalXp:680,individualDay:8,lifeIncidents:[]},
 ],cohorts:[{id:'demo-2027',title:'Uma Bíblia, um novo ano',start:'2027-01-01',accepting:true,status:'active',requests:[],members:[
  {personId:demoLeaderId,joinedOn:'2027-01-01',status:'active',late:false,completedDays:12,xp:historicalPlan.slice(0,12).reduce((sum,stage)=>sum+historicalChapters(stage).length*10,0),nextOpen:'2027-01-13'},
  {personId:'demo-bruno',joinedOn:'2027-01-01',status:'active',late:false,completedDays:12,xp:historicalPlan.slice(0,12).reduce((sum,stage)=>sum+historicalChapters(stage).length*10,0),nextOpen:'2027-01-13'},
 ]}]};
}
const clone=(state:PreviewState):PreviewState=>structuredClone(state);
const requireLeader=(role:PreviewRole)=>{if(role!=='leader')throw Error('Somente a liderança pode gerenciar a turma.');};
function cohortById(state:PreviewState,id:string){const result=state.cohorts.find(c=>c.id===id);if(!result)throw Error('Turma não encontrada.');return result;}
export function createPreviewCohort(state:PreviewState,role:PreviewRole,title:string,start:string){
 requireLeader(role);
 const clean=title.trim().replace(/\s+/g,' ');
 if(clean.length<2||clean.length>100||!validCivilDate(start)||start<state.date)throw Error('Informe nome e data de início válidos.');
 const next=clone(state);
 next.cohorts.unshift({id:'demo-new-'+next.serial++,title:clean,start,accepting:true,status:start>state.date?'scheduled':'active',members:[],requests:[]});
 return next;
}
export function requestPreviewEntry(state:PreviewState,id:string,personId:string){
 const next=clone(state),cohort=cohortById(next,id);
 if(!next.people.some(p=>p.id===personId))throw Error('Leitor não encontrado.');
 if(cohort.members.some(m=>m.personId===personId))throw Error('Você já teve uma inscrição nesta turma. Escolha uma nova turma.');
 if(cohort.status==='ended'||!cohort.accepting)throw Error('As inscrições desta turma estão encerradas.');
 if(cohort.requests.includes(personId))return state;
 cohort.requests.push(personId);return next;
}
export function reviewPreviewEntry(state:PreviewState,role:PreviewRole,id:string,personId:string,approve:boolean){
 requireLeader(role);
 const next=clone(state),cohort=cohortById(next,id);
 if(!cohort.requests.includes(personId))throw Error('Pedido já analisado.');
 if(cohort.status==='ended'||!cohort.accepting)throw Error('As inscrições desta turma estão encerradas.');
 if(approve){
  if(cohort.members.some(m=>m.personId===personId))throw Error('Inscrição anterior preservada.');
  // Competition closure does not terminate a late entrant's own reading.
  // Count that still-active attempt too, or one reader could credit two cohorts.
  if(next.cohorts.some(c=>c.members.some(m=>m.personId===personId&&mayContinuePreviewReading(c,m))))throw Error('O leitor já tem uma turma em andamento.');
  cohort.members.push({personId,joinedOn:next.date,status:'active',late:next.date>cohort.start,completedDays:0,xp:0,nextOpen:next.date>cohort.start?next.date:cohort.start});
 }
 cohort.requests=cohort.requests.filter(p=>p!==personId);return next;
}
function closeFinishedCompetition(cohort:Cohort){
 const original=cohort.members.filter(member=>!member.late);
 if(cohort.members.length>0&&!cohort.members.some(member=>member.status==='active'&&(!member.late||original.length===0))){
  cohort.status='ended';cohort.closedBecause='originals_finished';cohort.accepting=false;cohort.requests=[];
 }
}
export const mayContinuePreviewReading=(cohort:Cohort,member:Enrollment)=>member.status==='active'&&(cohort.status!=='ended'||(cohort.closedBecause==='originals_finished'&&member.late));
// Closing a cycle is not a voluntary withdrawal or an elimination. Preserve the
// enrollment's last recorded status/XP while deriving its current display state.
export function previewEnrollmentState(cohort:Cohort,member:Enrollment):Enrollment['status']|'closed'|'scheduled'{
 if(member.status!=='active')return member.status;
 if(!mayContinuePreviewReading(cohort,member))return 'closed';
 return cohort.status==='scheduled'?'scheduled':'active';
}
export function confirmPreviewDay(state:PreviewState,id:string,personId:string){
 const next=clone(state),cohort=cohortById(next,id),member=cohort.members.find(m=>m.personId===personId),person=next.people.find(p=>p.id===personId);
 if(!member||!person||!mayContinuePreviewReading(cohort,member))throw Error('Esta inscrição não permite confirmar leitura.');
 if(next.date<member.nextOpen)throw Error('A próxima etapa ainda não abriu.');
 const day=member.completedDays+1;
 if(day>365)throw Error('Jornada concluída.');
 const eventKey=cohort.id+':'+personId+':'+day;
 if(next.awards.includes(eventKey))return state;
 next.awards.push(eventKey);
 const xp=historicalChapters(historicalPlan[day-1]).length*10;
 member.completedDays++;member.xp+=xp;person.personalXp+=xp;person.individualDay=Math.min(365,person.individualDay+1);
 member.nextOpen=shiftDate(next.date,1);
 if(member.completedDays===365){member.status='completed';person.individualDay=365;}
 closeFinishedCompetition(cohort);return next;
}
/** Each incident is already adjudicated; this is NOT the server's 24h + 6h reconciliation clock. */
export function recordPreviewIncident(state:PreviewState,id:string,personId:string,incidentId:string,incidentDate=state.date){
 if(!validCivilDate(incidentDate)||incidentDate>state.date||!incidentId.trim())throw Error('Incidente inválido.');
 const next=clone(state),cohort=cohortById(next,id),person=next.people.find(p=>p.id===personId),member=cohort.members.find(m=>m.personId===personId);
 if(!person||!member||!mayContinuePreviewReading(cohort,member))throw Error('Inscrição inativa.');
 if(incidentDate<cohort.start||incidentDate<member.joinedOn||cohort.status==='scheduled')throw Error('A turma ou a inscrição ainda não iniciou.');
 if(person.lifeIncidents.some(i=>i.id===incidentId))return state;
 person.lifeIncidents.push({id:incidentId,month:monthOf(incidentDate)});next.serial++;
 if(person.lifeIncidents.filter(i=>i.month===monthOf(incidentDate)).length>3){member.status='eliminated';person.individualDay=1;}
 closeFinishedCompetition(cohort);return next;
}
export function leavePreviewCohort(state:PreviewState,id:string,personId:string){
 const next=clone(state),cohort=cohortById(next,id),member=cohort.members.find(m=>m.personId===personId);
 if(!member||!mayContinuePreviewReading(cohort,member))throw Error('Inscrição inativa.');
 member.status='left';closeFinishedCompetition(cohort);return next;
}
export function endPreviewCohort(state:PreviewState,role:PreviewRole,id:string){
 requireLeader(role);const next=clone(state),cohort=cohortById(next,id);cohort.status='ended';cohort.closedBecause='manual';cohort.accepting=false;cohort.requests=[];return next;
}
export function advancePreviewClock(state:PreviewState,date:string){
 if(!validCivilDate(date)||date<state.date)throw Error('O relógio não pode voltar.');
 const next=clone(state);next.date=date;
 for(const cohort of next.cohorts)if(cohort.status==='scheduled'&&cohort.start<=date)cohort.status='active';
 return next;
}
export function previewCohortTotals(cohort:Cohort){
 const eligible=cohort.members.filter(m=>!m.late);
 const active=cohort.members.filter(m=>mayContinuePreviewReading(cohort,m));
 return {people:cohort.members.length,active:active.length,late:cohort.members.filter(m=>m.late).length,
  xp:eligible.filter(m=>m.status==='active'||m.status==='completed').reduce((sum,m)=>sum+m.xp,0),
  progress:eligible.length?eligible.reduce((sum,m)=>sum+m.completedDays,0)/eligible.length/365*100:0,
  completed:cohort.members.filter(m=>m.status==='completed').length,
 };
}
