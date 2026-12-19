// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {describe,it,expect,vi} from 'vitest';
import {BiblicalWorldMap} from '../src/components/BiblicalWorldMap';
import {createNextGamePlan} from '../src/domain/game-plan-next';
import {StudyReadingScreen} from '../src/components/StudyReadingScreen';
vi.mock('../src/components/JourneyScene3D',()=>({JourneyScene3D:()=>React.createElement('div',{'data-testid':'scene3d-mock'})}));
describe('Jornada explorável e tela de estudo',()=>{
 it('abre a leitura com um toque, mostra só sete etapas e bloqueia o futuro',async()=>{
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(){this.setAttribute('open','')}});
  Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(){this.removeAttribute('open')}});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host),read=vi.fn();
  try{
   await act(async()=>root.render(React.createElement(BiblicalWorldMap,{stage:1,completedStages:0,chapters:[],plan:createNextGamePlan(365).stages,onRead:read,initialView:'episode'})));
   expect(host.querySelectorAll('button[data-week-day]')).toHaveLength(7);
   expect(host.querySelector('.journey-map-detail')).toBeNull();
   const current=host.querySelector('button[aria-label^="Etapa 1,"]')!;
   await act(async()=>(current as HTMLButtonElement).click());
   expect(host.querySelector('dialog[open]')).toBeNull();
   expect(read).toHaveBeenCalledOnce();
   await act(async()=>host.querySelector('button[aria-label^="Etapa 2,"]')!.dispatchEvent(new MouseEvent('click',{bubbles:true})));
   expect(read).toHaveBeenCalledOnce();expect(host.querySelector('button[data-week-day="2"]')?.getAttribute('aria-disabled')).toBe('true');
   expect(host.textContent).not.toContain('Ver jornada inteira');
   expect(host.querySelectorAll('button[data-week-day]')).toHaveLength(7);

   const reread=vi.fn();
   await act(async()=>root.render(React.createElement(BiblicalWorldMap,{stage:2,completedStages:2,chapters:[],plan:createNextGamePlan(365).stages,onRead:read,onReread:reread,readingAvailable:false})));
   const completed=host.querySelector<HTMLButtonElement>('button[data-week-day="1"]')!;
   expect(completed.getAttribute('aria-disabled')).toBe('false');
   await act(async()=>completed.click());
   expect(reread.mock.calls).toEqual([[1]]);
   expect(read).toHaveBeenCalledOnce();
   expect(host.querySelector('button[data-week-day="3"]')?.getAttribute('aria-disabled')).toBe('true');
  }finally{await act(async()=>root.unmount());host.remove()}
 });
 it('monta o conteúdo somente ao abrir e fecha pelo cancelamento nativo',async()=>{
  const show=vi.fn(function(this:HTMLDialogElement){this.setAttribute('open','')});
  const close=vi.fn(function(this:HTMLDialogElement){this.removeAttribute('open')});
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:show});Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:close});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host),cancel=vi.fn();
  try{
   const draw=(open:boolean)=>React.createElement(StudyReadingScreen,{title:'Estudo',open,onClose:cancel,children:'Conteúdo individual'});
   await act(async()=>root.render(draw(false)));expect(host.textContent).toBe('');
   await act(async()=>root.render(draw(true)));expect(show).toHaveBeenCalledOnce();expect(host.textContent).toContain('Conteúdo individual');
   await act(async()=>host.querySelector('dialog')!.dispatchEvent(new Event('cancel',{cancelable:true})));expect(cancel).toHaveBeenCalledOnce();
  }finally{await act(async()=>root.unmount());host.remove()}
 });
});
