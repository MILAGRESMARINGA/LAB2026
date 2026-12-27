// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {it,vi,expect} from 'vitest';
import {BiblicalContextPanel} from '../src/components/BiblicalContextPanel';

it('adds optional chapter-level cultural references inside the established context panel',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div');
 document.body.appendChild(host);
 const root=createRoot(host);
 try{
  await act(async()=>root.render(React.createElement(BiblicalContextPanel,{chapterId:'8:1'})));
  const panel=host.querySelector<HTMLDetailsElement>('.biblical-context-panel')!;
  expect(panel.open).toBe(false);
  const cultural=Array.from(panel.querySelectorAll<HTMLDetailsElement>('details')).find(item=>item.querySelector(':scope > summary')?.textContent==='Calendário bíblico, festas e colheitas')!;
  expect(cultural.open).toBe(false);
  panel.open=true;cultural.open=true;
  const related=cultural.querySelector('[aria-label="Contexto cultural deste capítulo"]');
  expect(related?.textContent).toContain('Colheita de cevada');
  expect(related?.textContent).not.toContain('Colheita de trigo');
  expect(related?.textContent).toContain('Rt 1.22');
  expect(cultural.querySelector('details')?.open).toBe(false);
  expect(panel.querySelector('[aria-label="Conversor de medidas bíblicas"]')).not.toBeNull();
  await act(async()=>root.render(React.createElement(BiblicalContextPanel,{chapterId:'12:22'})));
  const history=Array.from(panel.querySelectorAll<HTMLDetailsElement>('details')).find(item=>item.querySelector(':scope > summary')?.textContent==='Reis e profetas deste trecho')!;
  expect(history.open).toBe(false);
  expect(history.textContent).toContain('Hulda e a reforma de Josias');
  expect(history.textContent).toContain('Sofonias e Josias');
  expect(history.textContent).not.toContain('Jeroboão');
  await act(async()=>root.render(React.createElement(BiblicalContextPanel,{chapterId:'1:1'})));
  expect(panel.querySelector('[aria-label="Contexto cultural deste capítulo"]')).toBeNull();
  expect(Array.from(panel.querySelectorAll('summary')).some(item=>item.textContent==='Reis e profetas deste trecho')).toBe(false);
  expect(panel.textContent).toContain('Calendário bíblico, festas e colheitas');
 }finally{
  await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();
 }
});
