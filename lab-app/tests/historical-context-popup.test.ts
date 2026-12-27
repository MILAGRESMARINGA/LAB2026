// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {it,vi,expect} from 'vitest';
import {NativeHistoricalContext} from '../src/components/NativeHistoricalContext';
import {historicalChapters,historicalPlan} from '../src/domain/historical-plan';
import {historicalReadingFlow,historicalBlocks} from '../src/components/historical-reading-flow';

it('assigns exactly one successive block and distinct notes to all 365 days',()=>{
 expect(historicalBlocks.map(b=>b.first)).toEqual([1,28,93,139,191,263,328,357]);
 const flow=Array.from({length:365},(_,i)=>historicalReadingFlow(i+1)!);
 expect(flow.every(Boolean)).toBe(true);
 expect(new Set(flow.map(f=>f.context)).size).toBe(365);
 expect(new Set(flow.map(f=>f.connection)).size).toBe(365);
 expect(flow.slice(1).every((f,i)=>f.block.id>=flow[i].block.id)).toBe(true);
 expect(flow[2].context).toContain('Nicodemos');
 expect(flow[118].relation).toBe('single');
 expect(flow[343].context).toContain('Susã');
 expect(flow[364].block.bridge).toContain('árvore da vida');
 expect(historicalReadingFlow(366)).toBeUndefined();
});

it('opens and closes only the relevant context and keeps the eight phases out of the reading view',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const descriptors=Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);
 Object.defineProperties(HTMLDialogElement.prototype,{
  showModal:{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute('open','')}},
  close:{configurable:true,value:function(this:HTMLDialogElement){this.removeAttribute('open');this.dispatchEvent(new Event('close'))}},
 });
 const host=document.createElement('div');document.body.appendChild(host);
 const root=createRoot(host);
 try{
  for(const day of [1,3,119,234,344,365]){
   await act(async()=>root.render(React.createElement(NativeHistoricalContext,{day,key:day})));
   const trigger=host.querySelector<HTMLButtonElement>('.historical-context-trigger')!;
   const dialog=host.querySelector<HTMLDialogElement>('.historical-context-dialog')!;
   expect(dialog.open).toBe(false);
   await act(async()=>trigger.click());expect(dialog.open).toBe(true);
   expect(dialog.querySelector('h2')?.textContent).toBe(historicalReadingFlow(day)?.block.title);
   expect(dialog.querySelector('.historical-block-select select')?.getAttribute('aria-label')).toBeNull();
   const cultural=dialog.querySelector<HTMLDetailsElement>('.historical-culture')!;
   expect(cultural.open).toBe(false);
   const select=cultural.querySelector('select')!;
   expect([...select.options].map(o=>o.value)).toEqual(historicalChapters(historicalPlan[day-1]).map(ch=>ch.id));
   expect(dialog.querySelectorAll('select')).toHaveLength(1);
   expect(cultural.textContent).toContain('Calendário bíblico, festas e colheitas');
   expect(dialog.querySelectorAll('h2')).toHaveLength(1);
   expect(dialog.textContent).toContain('Etapa '+day);
   expect(dialog.querySelector<HTMLDetailsElement>('details:last-of-type')?.open).toBe(false);
   await act(async()=>dialog.querySelector<HTMLButtonElement>('.historical-context-back')!.click());
   expect(dialog.open).toBe(false);expect(document.activeElement).toBe(trigger);
  }
 }finally{
  await act(async()=>root.unmount());host.remove();
  for(const key of ['showModal','close']) {
   if(descriptors[key])Object.defineProperty(HTMLDialogElement.prototype,key,descriptors[key]);
   else Reflect.deleteProperty(HTMLDialogElement.prototype,key);
  }
  vi.unstubAllGlobals();
 }
});
