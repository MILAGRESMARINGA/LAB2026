// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeAll,describe,it,expect,vi} from 'vitest';
import {JourneyV2Panel} from '../src/components/JourneyV2Panel';
import {JourneyHome} from '../src/components/JourneyHome';
import {createGamePlan} from '../src/domain/game-plan';
import {activateJourneyV2,beginJourneyV2Chapter,confirmJourneyV2Chapter,getJourneyV2Checks,startJourneyV2} from '../src/features/journey-v2';
const fixtures=vi.hoisted(()=>({game:{run_id:'test-run',status:'active',stage:1,plan_length:365,completed_at:null,normal_deadline_at:'2026-10-24T12:00:00Z',grace_deadline_at:'2026-10-24T18:00:00Z',server_at:'2026-10-23T12:00:00Z',completed_stages:0,remaining_lives_this_month:3,run_xp:0},chapters:[{chapter_id:'1:1'},{chapter_id:'19:1'},{chapter_id:'43:1'}]}));
vi.mock('../src/features/journey-v2',()=>({historicalSoloEnabled:false,loadLatestJourneyV2:vi.fn(async()=>fixtures.game),getJourneyV2Chapters:vi.fn(async()=>fixtures.chapters),getJourneyV2Checks:vi.fn(async()=>[]),activateJourneyV2:vi.fn(),startJourneyV2:vi.fn(),beginJourneyV2Chapter:vi.fn(),confirmJourneyV2Chapter:vi.fn()}));
vi.mock('../src/components/BibleReader',()=>({BibleReader:({chapterId,onOpen,onConfirm}:{chapterId:string;onOpen?:unknown;onConfirm?:unknown})=>React.createElement('article',{'data-testid':'reader','data-track':String(Boolean(onOpen||onConfirm))},chapterId)}));
vi.mock('../src/components/JourneyScene3D',()=>({JourneyScene3D:()=>React.createElement('div',{'data-testid':'scene3d-mock'})}));
describe('Fluxo direto da Jornada',()=>{
 beforeAll(()=>{
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(){this.setAttribute('open','')}});
  Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(){this.removeAttribute('open')}});
 });
 it('abre Gênesis 1 diretamente pela etapa e retorna à trilha atual',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
   await act(async()=>root.render(React.createElement(JourneyV2Panel,{userId:'test-user'})));
   expect(host.querySelector('[data-testid="reader"]')).toBeNull();
   expect(host.querySelectorAll('[data-trail-day]')).toHaveLength(7);
   await act(async()=>host.querySelector('[data-trail-day="2"]')!.dispatchEvent(new MouseEvent('click',{bubbles:true})));
   expect(host.querySelector('[data-testid="reader"]')).toBeNull();
   await act(async()=>host.querySelector('[data-testid="trail-read"]')!.dispatchEvent(new MouseEvent('click',{bubbles:true})));
   expect(host.querySelector('dialog[open]')).toBeNull();
   expect(host.querySelector('[data-testid="reader"]')?.textContent).toBe('1:1');
   expect(host.querySelector('.journey-world')).toBeNull();
   const back=[...host.querySelectorAll('button')].find(b=>b.textContent?.includes('Voltar à jornada'))!;
   await act(async()=>back.click());expect(host.querySelector('[data-testid="reader"]')).toBeNull();expect(host.querySelector('[data-layout=trail]')).not.toBeNull();
  }finally{await act(async()=>root.unmount());host.remove()}
 });
 it('permite reler as etapas concluídas sem confirmar capítulos ou liberar a etapa seguinte',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const original={...fixtures.game};
  Object.assign(fixtures.game,{stage:2,completed_stages:2,completed_at:'2026-10-23T12:00:00Z',next_eligible_at:'2026-10-24T12:00:00Z'});
  try{
   await act(async()=>root.render(React.createElement(JourneyV2Panel,{userId:'test-user'})));
   expect(host.querySelector('[data-testid=trail-read]')).toBeNull();
   const future=host.querySelector('[data-trail-day="3"]')!;
   expect(future.querySelector('button')).toBeNull();
   await act(async()=>future.dispatchEvent(new MouseEvent('click',{bubbles:true})));
   expect(host.querySelector('dialog[open]')).toBeNull();

   await act(async()=>host.querySelector<HTMLButtonElement>('button[aria-label="Reler etapa 1"]')!.click());
   const review=host.querySelector('dialog[open]')!;
   expect(review.getAttribute('aria-label')).toBe('Reler etapa 1');
   expect(review.querySelector('[data-testid=reader]')?.textContent).toBe('1:1');
   const chapters=review.querySelector('select')!;
   await act(async()=>{chapters.value='43:1';chapters.dispatchEvent(new Event('change',{bubbles:true}))});
   expect(review.querySelector('[data-testid=reader]')?.textContent).toBe('43:1');
   expect(review.querySelector('[data-testid=reader]')?.getAttribute('data-track')).toBe('false');
   await act(async()=>review.querySelector<HTMLButtonElement>('button')!.click());
   expect(host.querySelector('dialog')).toBeNull();
   expect(host.querySelector('[data-trail-day="3"] button')).toBeNull();
   expect(activateJourneyV2).not.toHaveBeenCalled();
   expect(beginJourneyV2Chapter).not.toHaveBeenCalled();
   expect(confirmJourneyV2Chapter).not.toHaveBeenCalled();
  }finally{
   await act(async()=>root.unmount());host.remove();
   Object.assign(fixtures.game,original,{next_eligible_at:undefined});
  }
 });
 it('exibe vidas reais e reinício na leitura de hoje sem ativação automática',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const original={...fixtures.game};
  Object.assign(fixtures.game,{status:'failed',stage:1,completed_stages:1,completed_at:'2026-10-23T12:00:00Z',remaining_lives_this_month:0});
  vi.mocked(getJourneyV2Checks).mockResolvedValueOnce(['1:1','19:1','43:1']);
  let resolve!: (value:any)=>void;
  vi.mocked(startJourneyV2).mockImplementationOnce(()=>new Promise(res=>{resolve=res}));
  try{
   await act(async()=>root.render(React.createElement(JourneyV2Panel,{userId:'test-user'})));
   expect(host.querySelector('[aria-label="0 de 3 vidas disponíveis no mês"]')).not.toBeNull();
   expect(host.querySelector('.journey-mini-status')?.textContent).toContain('Tentativa encerrada');
   expect(host.querySelectorAll('.vt-chapter-list li[data-confirmed=true]')).toHaveLength(3);
   const restart=host.querySelector<HTMLButtonElement>('.vt-today [data-testid=trail-restart]')!;
   expect(restart).not.toBeNull();
   expect(host.querySelector('[data-testid=trail-read]')).toBeNull();
   expect(startJourneyV2).not.toHaveBeenCalled();
   await act(async()=>{restart.click();restart.click()});
   expect(startJourneyV2).toHaveBeenCalledTimes(1);
   expect(startJourneyV2).toHaveBeenCalledWith(365);
   expect(restart.disabled).toBe(true);
   Object.assign(fixtures.game,{...original,stage:null,remaining_lives_this_month:0});
   await act(async()=>resolve(fixtures.game));
   expect(host.querySelector('[data-testid=trail-restart]')).toBeNull();
   expect(host.querySelector('[aria-label="0 de 3 vidas disponíveis no mês"]')).not.toBeNull();
   expect(activateJourneyV2).not.toHaveBeenCalled();
  }finally{
   await act(async()=>root.unmount());host.remove();
   Object.assign(fixtures.game,original);
   vi.mocked(startJourneyV2).mockClear();
  }
 });
 it('não transfere as confirmações do dia anterior para a etapa liberada',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const original={...fixtures.game};
  Object.assign(fixtures.game,{status:'active',stage:1,completed_stages:1,completed_at:'2026-10-23T12:00:00Z',next_eligible_at:'2026-10-23T11:00:00Z'});
  vi.mocked(getJourneyV2Checks).mockResolvedValueOnce(['1:1','19:1','43:1']);
  try{
   await act(async()=>root.render(React.createElement(JourneyV2Panel,{userId:'test-user'})));
   expect(host.querySelector('[aria-label="0 de 3 capítulos confirmados"]')).not.toBeNull();
   expect(host.querySelectorAll('.vt-chapter-list li[data-confirmed=true]')).toHaveLength(0);
   expect(host.querySelector('.vt-chapter-list')?.textContent).toContain('Gênesis 2');
   expect(host.querySelector('[data-testid=trail-read]')).not.toBeNull();
   expect(host.querySelector('.vt-guide')?.textContent).toContain('não renovam a proteção de atrasos anteriores');
   expect(activateJourneyV2).not.toHaveBeenCalled();
  }finally{
   await act(async()=>root.unmount());host.remove();
   Object.assign(fixtures.game,original,{next_eligible_at:undefined});
  }
 });
 it('reabre uma etapa de outra semana na trilha usada pela Jornada clássica',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host),read=vi.fn();
  try{
   const plan=createGamePlan();
   await act(async()=>root.render(React.createElement(JourneyHome,{stage:8,completedStages:7,readingAvailable:true,onRead:read,chapters:[],plan})));
   expect(host.querySelector('[data-trail-day="1"]')).toBeNull();
   const chooser=host.querySelector<HTMLDetailsElement>('.vt-past')!;
   const days=chooser.querySelector('select')!;
   expect([...days.options].map(option=>Number(option.value))).toEqual([7,6,5,4,3,2,1]);
   await act(async()=>{chooser.open=true;days.value='1';days.dispatchEvent(new Event('change',{bubbles:true}))});
   await act(async()=>chooser.querySelector('button')!.click());
   expect(host.querySelector('dialog[open]')?.getAttribute('aria-label')).toBe('Reler etapa 1');
   expect(read).not.toHaveBeenCalled();
   await act(async()=>host.querySelector('dialog')!.dispatchEvent(new Event('cancel',{cancelable:true})));
   await act(async()=>host.querySelector<HTMLButtonElement>('[data-testid=trail-read]')!.click());
   expect(read).toHaveBeenCalledOnce();
  }finally{await act(async()=>root.unmount());host.remove()}
 });
});
