import {readFileSync,existsSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {describe,it,expect} from 'vitest';
import {historicalChapters,historicalPlan} from '../src/domain/historical-plan';
import {advancePreviewClock,confirmPreviewDay,createPreviewCohort,createPreviewState,demoReaderId,previewCohortTotals,requestPreviewEntry,reviewPreviewEntry,shiftDate} from '../src/preview/cohort-preview';

const srcRoot=fileURLToPath(new URL('../src/',import.meta.url));
function sourceClosure(file:string,seen=new Set<string>()){
 if(seen.has(file))return seen;
 seen.add(file);
 const source=readFileSync(file,'utf8');
 for(const match of source.matchAll(/(?:from\s*|import\s*)["']([^"']+)["']/g)){
  if(!match[1].startsWith('.'))continue;
  const path=resolve(dirname(file),match[1]);
  if(/\.(css|json)$/.test(path))continue;
  const target=[path,path+'.ts',path+'.tsx',resolve(path,'index.ts')].find(candidate=>existsSync(candidate));
  if(target)sourceClosure(target,seen);
 }
 return seen;
}

describe('regressões de isolamento e plano da prévia DOT',()=>{
 it('a árvore da prévia não importa cliente Supabase, Auth nem persistência do leitor',()=>{
  const files=sourceClosure(resolve(srcRoot,'preview/main.tsx'));
  const joined=[...files].map(file=>readFileSync(file,'utf8')).join('\n');
  expect([...files].some(file=>/[/\\](?:lib[/\\]supabase|features[/\\](?:auth|cohort-drafts))\.tsx?$/.test(file))).toBe(false);
  expect(joined).not.toMatch(/from\s*["']@supabase\//);
  expect(joined).not.toMatch(/\b(?:localStorage|sessionStorage)\s*\./);
  expect(joined).not.toMatch(/\.auth\.(?:getSession|signIn|signOut)|\.rpc\s*\(/);
 });
 it('reutiliza o plano canônico sem gerar lacunas ou repetição nos 1.189 capítulos',()=>{
  const ids=historicalPlan.flatMap(historicalChapters).map(ch=>ch.id);
  expect(historicalPlan).toHaveLength(365);
  expect(ids).toHaveLength(1189);
  expect(new Set(ids).size).toBe(1189);
  expect(historicalChapters(historicalPlan[0]).map(ch=>ch.id)).toEqual(['1:1','19:1','43:1']);
  expect(historicalChapters(historicalPlan[118]).map(ch=>ch.id)).toEqual(['19:119']);
  expect(historicalChapters(historicalPlan[364]).map(ch=>ch.id)).toEqual(['39:4','66:21','66:22']);
 });
 it('simula o ano inteiro usando os capítulos reais do plano e credita somente 11.890 XP nominais de leitura',()=>{
  let state=createPreviewState();
  const original=structuredClone(state);
  const personalStart=state.people.find(person=>person.id===demoReaderId)!.personalXp;
  state=createPreviewCohort(state,'leader','Ciclo completo',state.date);
  const id=state.cohorts[0].id;
  state=requestPreviewEntry(state,id,demoReaderId);
  state=reviewPreviewEntry(state,'leader',id,demoReaderId,true);
  for(let day=1;day<=365;day++){
   state=confirmPreviewDay(state,id,demoReaderId);
   if(day<365)state=advancePreviewClock(state,shiftDate(state.date,1));
  }
  const completed=state.cohorts.find(cohort=>cohort.id===id)!;
  expect(completed.status).toBe('ended');
  expect(completed.members[0]).toMatchObject({completedDays:365,xp:11890,status:'completed'});
  expect(state.people.find(person=>person.id===demoReaderId)?.personalXp).toBe(personalStart+11890);
  expect(state.awards).toHaveLength(365);
  expect(previewCohortTotals(completed)).toMatchObject({completed:1,progress:100,xp:11890});
  expect(original).toEqual(createPreviewState());
 });
 it('não expõe a navegação livre como a Jornada real nem apresenta a prévia como homologação',()=>{
  const ui=readFileSync(resolve(srcRoot,'preview/DotPreview.tsx'),'utf8');
  expect(ui).toContain('Navegação livre nesta prévia');
  expect(ui).toContain('não uma homologação do servidor');
  expect(ui).toContain('sem pontuação real');
 });
});
