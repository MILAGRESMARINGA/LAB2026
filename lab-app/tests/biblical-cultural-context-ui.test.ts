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

it('compacts the original tools, preserves the book outline, and only turns released references into controls',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div');document.body.appendChild(host);
 const root=createRoot(host);const open=vi.fn();
 try{
  await act(async()=>root.render(React.createElement(BiblicalContextPanel,{chapterId:'8:1',compact:true,includeBookSummary:true,navigation:{canOpen:reference=>['8:1','8:2'].includes(reference.chapterId),open}})));
  const panel=host.querySelector<HTMLDetailsElement>('.biblical-context-panel--compact')!;
  expect(panel.open).toBe(false);panel.open=true;
  const nested=Array.from(panel.querySelectorAll<HTMLDetailsElement>('details'));
  expect(nested.every(item=>!item.open)).toBe(true);
  expect(panel.textContent).toContain('Esboço por capítulos: 1: perda; 2: encontro; 3: pedido de resgate; 4: restauração');
  const cultural=nested.find(item=>item.querySelector(':scope > summary')?.textContent==='Calendário bíblico, festas e colheitas')!;
  cultural.open=true;
  const related=cultural.querySelector('[aria-label="Contexto cultural deste capítulo"]')!;
  expect(related.textContent).toContain('Êx 9.31–32');
  expect(related.querySelector('[aria-label="Ler Êx 9.31–32"]')).toBeNull();
  const link=related.querySelector<HTMLButtonElement>('[aria-label="Ler Rt 2.23"]')!;
  await act(async()=>link.click());
  expect(open).toHaveBeenCalledWith({chapterId:'8:2',citation:'Rt 2.23'});expect(panel.open).toBe(false);
  await act(async()=>root.render(React.createElement(BiblicalContextPanel,{chapterId:'31:1',compact:true,includeBookSummary:true})));
  expect(panel.textContent).toContain('Esboço por versículos: 1–21: juízo de Edom e restauração');
  expect(panel.querySelector('.biblical-reference-button')).toBeNull();
 }finally{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals()}
});
