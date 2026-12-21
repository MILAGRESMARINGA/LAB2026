// Synthetic data only; never attach this lab state to an account or a persistence API.
import {historicalChapters,historicalPlan} from "./historical-plan";
import {type ReadingCohort,createReadingCohort,joinReadingCohort,settleReadingCohort,confirmCohortChapter} from "./reading-cohorts";

export const HOUR=3_600_000;
export const DAY=24*HOUR;
export const LAB_START=Date.parse("2027-01-01T08:00:00-03:00");
export const labGroups=[{id:"caminho",title:"GC O Caminho",type:"Grupo de igreja"},{id:"independente",title:"Leitores independentes",type:"Grupo independente"}] as const;
export const labReaders=[{id:"lia",name:"Lia",initialXp:120},{id:"caio",name:"Caio",initialXp:0},{id:"noa",name:"Noa",initialXp:0}] as const;
export type ReaderId=(typeof labReaders)[number]["id"];
export type LabState={now:number; groups:ReadingCohort[]; solo:Partial<Record<ReaderId,ReadingCohort>>; archivedSolo:ReadingCohort[]; personal:Record<ReaderId,number>; notice:string};
const stages=historicalPlan.map(historicalChapters);
const label={not_open:"A turma ainda não abriu.",cohort_closed:"Essa turma já foi encerrada.",already_joined:"Você já entrou nesta turma.",eliminated:"Sua participação nesta turma foi eliminada. Você só pode entrar em uma nova turma.",not_joined:"Entre na turma para começar.",already_finished:"Você já concluiu a leitura.",not_yet:"Essa etapa ainda não foi liberada.",wrong_chapter:"Confirme primeiro o capítulo atual.",duplicate:"Este capítulo já foi confirmado."} as const;

function readerLifeUses(groups:ReadingCohort[],solo:LabState["solo"],archived:ReadingCohort[],reader:ReaderId){
 const usages:Record<string,number>={};
 for(const cohort of [...groups,...archived,...(solo[reader]?[solo[reader]!]:[])]){
  for(const entry of cohort.members.find(member=>member.readerId===reader)?.lifeUses??[]){
   usages[entry.period]=(usages[entry.period]??0)+entry.count;
  }
 }
 return usages;
}
function startSolo(readerId:ReaderId,now:number,priorLifeUse:Readonly<Record<string,number>>={}){
 return joinReadingCohort(createReadingCohort({id:"solo-"+readerId,gcId:"individual",title:"Leitura individual",openedAt:now,completionBonusXp:0}),readerId,now,priorLifeUse).cohort;
}
export const activeLabCohort=(state:LabState,reader:ReaderId)=>state.groups.find(group=>group.members.some(member=>member.readerId===reader&&member.status==="active"));
const activePeople=(groups:ReadingCohort[])=>new Set(groups.flatMap(group=>group.members.filter(member=>member.status==="active").map(member=>member.readerId)));

export function advanceLab(state:LabState,now:number):LabState{
 if(!Number.isFinite(now)||now<state.now)return {...state,notice:"Não é possível voltar no relógio desta simulação."};
 const before=activePeople(state.groups);
 const groups=state.groups.map(group=>settleReadingCohort(group,now));
 const after=activePeople(groups);
 const solo={...state.solo};
 const archivedSolo=[...state.archivedSolo];
 const restart=(id:ReaderId)=>{
  const used=readerLifeUses(groups,solo,archivedSolo,id);
  if(solo[id])archivedSolo.push(solo[id]!);
  solo[id]=startSolo(id,now,used);
 };
 const eliminated=labReaders.filter(reader=>before.has(reader.id)&&!after.has(reader.id));
 for(const reader of eliminated)restart(reader.id);
 for(const {id} of labReaders){
  const attempt=solo[id];
  if(!attempt||after.has(id))continue;
  const settled=settleReadingCohort(attempt,now);
  solo[id]=settled;
  if(settled.status==="ended_early")restart(id);
 }
 return {...state,now,groups,solo,archivedSolo,notice:eliminated.length?eliminated.map(r=>r.name).join(", ")+": tentativa na turma encerrada. Leitura individual reiniciada no Dia 1.":"Relógio do teste avançado."};
}
export function createLabGroup(state:LabState,gcId:string,title:string):LabState{
 if(!labGroups.some(group=>group.id===gcId)||!title.trim()||title.length>70)return {...state,notice:"Escolha o GC e informe um nome de até 70 caracteres."};
 const cohort=createReadingCohort({id:"turma-"+(state.groups.length+1),gcId,title:title.trim(),openedAt:state.now});
 return {...state,groups:[...state.groups,cohort],notice:cohort.title+" aberta para novos leitores."};
}
export function joinLabGroup(state:LabState,cohortId:string,reader:ReaderId):LabState{
 const cohort=state.groups.find(group=>group.id===cohortId);
 if(!cohort)return state;
 const current=activeLabCohort(state,reader);
 if(current&&current.id!==cohort.id)return {...state,notice:"Este jogador já tem uma turma ativa."};
 const joined=joinReadingCohort(cohort,reader,state.now,readerLifeUses(state.groups,state.solo,state.archivedSolo,reader));
 const solo={...state.solo};
 const archivedSolo=[...state.archivedSolo];
 if(!joined.error&&solo[reader]){archivedSolo.push(solo[reader]!);delete solo[reader]}
 return {...state,solo,archivedSolo,groups:state.groups.map(group=>group.id===cohortId?joined.cohort:group),notice:joined.error?label[joined.error]:"Você entrou no Dia 1 com 0 XP na turma. Seu XP pessoal foi preservado."};
}
export function startLabSolo(state:LabState,reader:ReaderId):LabState{
 if(activeLabCohort(state,reader))return {...state,notice:"Este jogador já está lendo em uma turma."};
 if(state.solo[reader]?.status==="active")return {...state,notice:"Este jogador já tem uma leitura individual em andamento."};
 const used=readerLifeUses(state.groups,state.solo,state.archivedSolo,reader);
 const archivedSolo=state.solo[reader]?[...state.archivedSolo,state.solo[reader]!]:state.archivedSolo;
 return {...state,archivedSolo,solo:{...state.solo,[reader]:startSolo(reader,state.now,used)},notice:"Leitura individual iniciada no Dia 1."};
}
export function confirmLabChapter(state:LabState,reader:ReaderId,chapterId:string):LabState{
 const group=activeLabCohort(state,reader);
 const attempt=group??state.solo[reader];
 if(!attempt)return {...state,notice:"Inicie a leitura para confirmar um capítulo."};
 const result=confirmCohortChapter(attempt,{readerId:reader,chapterId,now:state.now});
 return {...state,
  groups:group?state.groups.map(item=>item.id===group.id?result.cohort:item):state.groups,
  solo:group?state.solo:{...state.solo,[reader]:result.cohort},
  personal:{...state.personal,[reader]:state.personal[reader]+result.earnedIndividualXp},
  notice:result.error?label[result.error]:result.earnedIndividualXp?"Etapa concluída. +"+result.earnedIndividualXp+" XP pessoal.":"Capítulo confirmado.",
 };
}
function replayDays(initial:LabState,reader:ReaderId,days:number):LabState{
 let state=initial;
 for(let i=0;i<days;i++){
  if(i>0)state=advanceLab(state,initial.now+i*DAY);
  for(const chapter of stages[i])state=confirmLabChapter(state,reader,chapter.id);
 }
 return state;
}
export function seedCohortLab(scenario:"late"|"final"|"empty"="late"):LabState{
 let state:LabState={now:LAB_START,groups:[],solo:{},archivedSolo:[],personal:{lia:120,caio:0,noa:0},notice:""};
 state=createLabGroup(state,"caminho","Turma 1");
 if(scenario==="empty")return {...state,notice:"Turma criada. Nenhum participante entrou."};
 state=joinLabGroup(state,"turma-1","caio");
 const days=scenario==="final"?364:30;
 state=replayDays(state,"caio",days);
 state=advanceLab(state,LAB_START+days*DAY);
 return {...state,notice:scenario==="final"?"Caio chegou ao Dia 365. Confirme os últimos capítulos para ver o resultado.":"Caio está no Dia 31. Lia pode entrar hoje e começar no Dia 1."};
}
