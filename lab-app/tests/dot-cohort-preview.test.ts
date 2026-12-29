import {describe,it,expect} from 'vitest';
import {createPreviewState,createPreviewCohort,requestPreviewEntry,reviewPreviewEntry,confirmPreviewDay,recordPreviewIncident,leavePreviewCohort,endPreviewCohort,advancePreviewClock,previewCohortTotals,previewEnrollmentState,lifeBalance,shiftDate,validCivilDate,demoReaderId,demoLeaderId} from '../src/preview/cohort-preview';
const group='demo-2027';
function enrolled(){let state=createPreviewState();state=requestPreviewEntry(state,group,demoReaderId);return reviewPreviewEntry(state,'leader',group,demoReaderId,true)}
describe('Prévia isolada das turmas',()=>{
 it('cria turma efetiva sem matricular pessoas nem importar XP',()=>{
  const original=createPreviewState(),state=createPreviewCohort(original,'leader','  Nova   leitura  ','2027-01-14');
  expect(state.cohorts[0]).toMatchObject({status:'scheduled',title:'Nova leitura',members:[],requests:[]});
  expect(state.people).toEqual(original.people);expect(original.cohorts).toHaveLength(1);
 });
 it('barra criação por participante, nomes inválidos e datas impossíveis ou passadas',()=>{
  expect(()=>createPreviewCohort(createPreviewState(),'reader','Turma','2027-01-14')).toThrow();
  for(const date of ['2027-02-29','2027-01-01','invalida'])expect(()=>createPreviewCohort(createPreviewState(),'leader','Turma',date)).toThrow();
  expect(validCivilDate('2028-02-29')).toBe(true);expect(shiftDate('2027-01-31',1)).toBe('2027-02-01');
 });
 it('separa pedido de entrada e aprovação, sem ingresso forçado',()=>{
  const initial=createPreviewState(),asked=requestPreviewEntry(initial,group,demoReaderId);
  expect(asked.cohorts[0].members).toHaveLength(2);expect(asked.cohorts[0].requests).toEqual([demoReaderId]);
  expect(requestPreviewEntry(asked,group,demoReaderId)).toBe(asked);
  expect(()=>reviewPreviewEntry(asked,'reader',group,demoReaderId,true)).toThrow();
  expect(reviewPreviewEntry(asked,'leader',group,demoReaderId,false).cohorts[0].requests).toEqual([]);
 });
 it('aprova entrada tardia no Dia 1 e 0 XP sem alterar agregado original ou XP pessoal',()=>{
  const original=createPreviewState(),next=enrolled();
  expect(next.cohorts[0].members[2]).toMatchObject({late:true,completedDays:0,xp:0});
  expect(next.people).toEqual(original.people);expect(previewCohortTotals(next.cohorts[0]).xp).toBe(900);
  const earned=confirmPreviewDay(next,group,demoReaderId);
  expect(earned.people[2].personalXp).toBe(710);expect(earned.cohorts[0].members[2].xp).toBe(30);
  expect(previewCohortTotals(earned.cohorts[0]).xp).toBe(900);
 });
 it('impede antecipar o próximo dia ou confirmar o mesmo dia duas vezes',()=>{
  const first=confirmPreviewDay(enrolled(),group,demoReaderId);
  expect(()=>confirmPreviewDay(first,group,demoReaderId)).toThrow('ainda não abriu');
  const second=confirmPreviewDay(advancePreviewClock(first,'2027-01-14'),group,demoReaderId);
  expect(second.awards).toHaveLength(2);
  expect(second.people[2].personalXp).toBe(740);
 });
 it('débito de vida é individual e idempotente',()=>{
  const first=recordPreviewIncident(enrolled(),group,demoReaderId,'falta-1');
  expect(recordPreviewIncident(first,group,demoReaderId,'falta-1')).toBe(first);
  expect(lifeBalance(first.people[2],first.date)).toBe(2);expect(lifeBalance(first.people[0],first.date)).toBe(3);
 });
 it('quarta falta elimina da turma, reinicia dia pessoal e preserva XP',()=>{
  let state=confirmPreviewDay(enrolled(),group,demoReaderId);const xp=state.people[2].personalXp;
  for(let i=0;i<4;i++)state=recordPreviewIncident(state,group,demoReaderId,'falta-'+i);
  expect(state.cohorts[0].members[2].status).toBe('eliminated');
  expect(state.people[2]).toMatchObject({personalXp:xp,individualDay:1});
  expect(state.people).toHaveLength(3);expect(state.cohorts[0].members[2].xp).toBe(30);
  expect(()=>requestPreviewEntry(state,group,demoReaderId)).toThrow('nova turma');
 });
 it('renova três vidas no mês seguinte, sem reabrir a matrícula e sem reclassificar janeiro',()=>{
  let state=enrolled();for(let i=0;i<4;i++)state=recordPreviewIncident(state,group,demoReaderId,'janeiro-'+i);
  const feb=advancePreviewClock(state,'2027-02-01');
  expect(lifeBalance(feb.people[2],feb.date)).toBe(3);expect(feb.cohorts[0].members[2].status).toBe('eliminated');
  expect(lifeBalance(feb.people[2],'2027-01-31')).toBe(0);
 });
 it('último leitor continua e pode terminar os 365 dias',()=>{
  let state=createPreviewState();state=leavePreviewCohort(state,group,'demo-bruno');
  expect(previewCohortTotals(state.cohorts[0]).active).toBe(1);
  state.cohorts[0].members[0].completedDays=364;state.date='2027-12-31';
  const completed=confirmPreviewDay(state,group,demoLeaderId);
  expect(completed.cohorts[0].members[0]).toMatchObject({status:'completed',completedDays:365});
 });
 it('saída terminal preserva conta e permite nova turma',()=>{
  const before=enrolled(),left=leavePreviewCohort(before,group,demoReaderId);
  expect(left.people).toEqual(before.people);expect(()=>requestPreviewEntry(left,group,demoReaderId)).toThrow();
  const created=createPreviewCohort(left,'leader','Nova turma',left.date);
  const asked=requestPreviewEntry(created,created.cohorts[0].id,demoReaderId);
  expect(reviewPreviewEntry(asked,'leader',asked.cohorts[0].id,demoReaderId,true).cohorts[0].members).toHaveLength(1);
 });
 it('encerrar arquiva sem apagar pessoas e impede novas inscrições',()=>{
  const state=createPreviewState();const ended=endPreviewCohort(state,'leader',group);
  expect(ended.people).toEqual(state.people);expect(ended.cohorts[0].members).toEqual(state.cohorts[0].members);
  expect(()=>endPreviewCohort(state,'reader',group)).toThrow();
  expect(()=>requestPreviewEntry(ended,group,demoReaderId)).toThrow('encerradas');
 });
 it('turma futura abre no início e não antes',()=>{
  let state=createPreviewCohort(createPreviewState(),'leader','Fevereiro','2027-02-01');
  const id=state.cohorts[0].id;state=requestPreviewEntry(state,id,demoReaderId);
  state=reviewPreviewEntry(state,'leader',id,demoReaderId,true);
  expect(()=>confirmPreviewDay(state,id,demoReaderId)).toThrow('ainda não abriu');
  const active=advancePreviewClock(state,'2027-02-01');expect(active.cohorts[0].status).toBe('active');
  expect(confirmPreviewDay(active,id,demoReaderId).cohorts[0].members[0].completedDays).toBe(1);
 });
});
it('conclui a competição sem esperar o ingresso tardio, preservando seu histórico',()=>{
 let state=enrolled();state=leavePreviewCohort(state,group,'demo-bruno');
 state.cohorts[0].members[0].completedDays=364;state.date='2027-12-31';
 const result=confirmPreviewDay(state,group,demoLeaderId);
 expect(result.cohorts[0].status).toBe('ended');
 expect(result.cohorts[0].members[2]).toMatchObject({late:true,completedDays:0,xp:0});
 expect(result.people[2].personalXp).toBe(680);
});
it('encerra com histórico quando todos os elegíveis saem',()=>{
 const original=createPreviewState();
 const left=leavePreviewCohort(leavePreviewCohort(original,group,demoLeaderId),group,'demo-bruno');
 expect(left.cohorts[0].status).toBe('ended');expect(left.cohorts[0].members).toHaveLength(2);
 expect(left.people).toEqual(original.people);
});
it('confirmação tardia nunca retrocede a etapa individual',()=>{
 const before=enrolled(),after=confirmPreviewDay(before,group,demoReaderId);
 expect(after.people[2].individualDay).toBeGreaterThanOrEqual(before.people[2].individualDay);
});
it('tardio continua a leitura após encerramento competitivo sem afetar o resultado',()=>{
 let state=enrolled();state=leavePreviewCohort(state,group,'demo-bruno');
 state.cohorts[0].members[0].completedDays=364;state.date='2027-12-31';
 state=confirmPreviewDay(state,group,demoLeaderId);
 const collective=previewCohortTotals(state.cohorts[0]).xp;
 const after=confirmPreviewDay(state,group,demoReaderId);
 expect(after.cohorts[0].members[2].completedDays).toBe(1);
 expect(previewCohortTotals(after.cohorts[0]).xp).toBe(collective);
 expect(after.people[2].personalXp).toBe(710);
});
it('não debita vida antes da abertura da turma ou do ingresso',()=>{
 let state=createPreviewCohort(createPreviewState(),'leader','Fevereiro','2027-02-01');
 const id=state.cohorts[0].id;state=requestPreviewEntry(state,id,demoReaderId);state=reviewPreviewEntry(state,'leader',id,demoReaderId,true);
 expect(()=>recordPreviewIncident(state,id,demoReaderId,'antes-abertura')).toThrow('não iniciou');
 const late=enrolled();expect(()=>recordPreviewIncident(late,group,demoReaderId,'antes-ingresso','2027-01-02')).toThrow('não iniciou');
});

it('impede duas inscrições simultâneas mesmo após fechamento competitivo para leitores tardios',()=>{
 let state=enrolled();state=leavePreviewCohort(state,group,'demo-bruno');
 state.cohorts[0].members[0].completedDays=364;state.date='2027-12-31';
 state=confirmPreviewDay(state,group,demoLeaderId);
 expect(state.cohorts[0].status).toBe('ended');
 state=createPreviewCohort(state,'leader','Novo ciclo',state.date);
 const newId=state.cohorts[0].id;
 state=requestPreviewEntry(state,newId,demoReaderId);
 expect(()=>reviewPreviewEntry(state,'leader',newId,demoReaderId,true)).toThrow('já tem uma turma');
 const left=leavePreviewCohort(state,group,demoReaderId);
 expect(reviewPreviewEntry(left,'leader',newId,demoReaderId,true).cohorts[0].members[0]).toMatchObject({personId:demoReaderId,status:'active',completedDays:0,xp:0});
});

it('encerramento manual não deixa leitores ativos fictícios nem apaga o resultado histórico',()=>{
 const state=enrolled(),before=previewCohortTotals(state.cohorts[0]),ended=endPreviewCohort(state,'leader',group);
 expect(previewCohortTotals(ended.cohorts[0])).toMatchObject({people:before.people,active:0,xp:before.xp,progress:before.progress,completed:before.completed});
 expect(ended.cohorts[0].members.every(m=>previewEnrollmentState(ended.cohorts[0],m)==='closed')).toBe(true);
 expect(ended.people).toEqual(state.people);
 expect(()=>confirmPreviewDay(ended,group,demoReaderId)).toThrow('não permite');
 const created=createPreviewCohort(ended,'leader','Novo ciclo',ended.date);
 const nextId=created.cohorts[0].id;
 const requested=requestPreviewEntry(created,nextId,demoReaderId);
 expect(reviewPreviewEntry(requested,'leader',nextId,demoReaderId,true).cohorts[0].members[0]).toMatchObject({status:'active',xp:0,completedDays:0});
});
