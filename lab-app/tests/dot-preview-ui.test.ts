// @vitest-environment jsdom
import {act,createElement} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import DotPreview from '../src/preview/DotPreview';
vi.mock('../src/features/open-bible',()=>({OPEN_BIBLE_TITLE:'Biblica® Open Nova Bíblia Viva 2007',readOpenBibleVerses:async()=>[{number:1,text:'Texto de teste do capítulo.'}]}));
let host:HTMLDivElement,root:Root;
beforeEach(()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
 HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
 host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks()});
const click=async(text:string)=>{const button=[...host.querySelectorAll('button')].find(b=>b.textContent?.trim()===text);expect(button,text).toBeDefined();await act(async()=>button!.click())};
it('inicia na Jornada e abre o capítulo com ajuste de leitura, sem usar Auth',async()=>{
 await act(async()=>root.render(createElement(DotPreview)));
 expect(host.textContent).toContain('PRÉVIA INTERATIVA');expect(host.textContent).toContain('Etapa 13 de 365');
 await click('Ler esta etapa');expect(host.querySelector('dialog[open]')?.textContent).toContain('Texto de teste');
 const context=host.querySelector<HTMLDetailsElement>('.dot-reader-cultural')!;
 expect(context.open).toBe(false);
 expect(context.textContent).toContain('Calendário bíblico, festas e colheitas');
 expect(context.textContent).toContain('As sete festas anuais de Levítico 23');
 expect(context.textContent).toContain('Adar I e Adar II');
 await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Ajustar fonte"]')!.click());
 expect(host.textContent).toContain('28 px');await click('+');expect(host.textContent).toContain('30 px');
});
it('distingue líder e participante e aprova um pedido sem zerar o saldo pessoal',async()=>{
 await act(async()=>root.render(createElement(DotPreview)));
 await click('Grupos');
 await act(async()=>host.querySelector<HTMLButtonElement>('.dot-cohort-card')!.click());
 await click('Participante');await click('Solicitar entrada na turma');
 expect(host.textContent).toContain('Aguardando aprovação');
 await click('Líder');await click('Aprovar');await click('Participante');
 expect(host.textContent).toContain('0 etapas concluídas · 0 XP nesta turma');
 expect(host.textContent).toContain('XP pessoal: 680');
 await click('Simular conclusão do Dia 1');expect(host.textContent).toContain('XP pessoal: 710');
});
it('oculta criação de turma para participante e muda de tema',async()=>{
 await act(async()=>root.render(createElement(DotPreview)));
 await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Ativar modo Noite"]')!.click());
 expect(host.querySelector('.dot-dark')).not.toBeNull();await click('Testar cenários');
 const select=host.querySelector<HTMLSelectElement>('.dot-lab select')!;
 await act(async()=>{select.value='reader';select.dispatchEvent(new Event('change',{bubbles:true}))});
 await click('Grupos');expect(host.textContent).not.toContain('Criar turma de leitura');
});

it('mostra zero ativos e distingue encerramento de eliminação na turma arquivada',async()=>{
 await act(async()=>root.render(createElement(DotPreview)));
 await click('Grupos');
 await act(async()=>host.querySelector<HTMLButtonElement>('.dot-cohort-card')!.click());
 await click('Encerrar esta turma');await click('Confirmar encerramento');
 expect(host.querySelector('.dot-summary-grid')?.textContent).toContain('Leitores ativos0');
 expect(host.querySelector('.dot-person-row')?.textContent).toContain('Encerrada pela liderança');
 expect(host.textContent).not.toContain('Simular conclusão do Dia');
});
