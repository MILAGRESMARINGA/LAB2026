// @vitest-environment jsdom
import {act,createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import App from '../src/App';
import {StudyLibrary} from '../src/components/StudyLibrary';
import {CHRISTIAN_FORMATION} from '../src/domain/christian-formation';

const setInput=(input:HTMLInputElement,value:string)=>act(()=>{
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value);
 input.dispatchEvent(new Event('input',{bubbles:true}));
 input.dispatchEvent(new Event('change',{bubbles:true}));
});

it('renders all 365 actual cards by traversing the production /calendario route in both modes and navigates all seven maps',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 localStorage.clear();
 window.history.replaceState(null,'','/calendario#mapa-exilio');
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>{root.render(createElement(App));});
  await vi.waitFor(()=>expect(host.querySelector('h1')?.textContent).toMatch(/Jornada Histórica/));
  const main=host.querySelector('main')!;
  const theme=main.dataset.theme;
  for(let t=0;t<2;t++){
   const mm=host.querySelector('select')!;
   const days=new Set<number>();const contexts=new Set<string>();
   for(const {value} of Array.from(mm.options)){
    await act(()=>{mm.value=value;mm.dispatchEvent(new Event('change',{bubbles:true}));});
    for(const li of Array.from(host.querySelectorAll<HTMLLIElement>('.annual-calendar-days > li'))){
     const details=li.querySelector('details')!;
     const summary=details.querySelector('summary')!;
     const day=Number(summary.textContent!.match(/Dia (\d+)$/)?.[1]);
     expect(days.has(day)).toBe(false);days.add(day);
     const card=details.querySelectorAll('.historical-guide-content > p');
     expect(card[2].textContent).toBe('Onde estamos?');
     expect(card[3].textContent!.trim().length).toBeGreaterThan(30);
     expect(card[5].textContent!.trim().length).toBeGreaterThan(30);
     expect(contexts.has(card[3].textContent!)).toBe(false);contexts.add(card[3].textContent!);
     if([1,119,277,365].includes(day)){await act(()=>summary.click());expect(details.open).toBe(true);}
     if(day===1)expect(li.querySelector('span')?.textContent).toBe('Gênesis 1 · Salmos 1 · João 1');
     if(day===119){expect(li.querySelector('time')?.dateTime).toBe('2027-04-29');expect(li.querySelector('span')?.textContent).toBe('Salmos 119');expect(card[4].textContent).toBe('Por que ler sozinho?');}
     if(day===365)expect(li.querySelector('span')?.textContent).toBe('Malaquias 4 · Apocalipse 21 · Apocalipse 22');
    }
   }
   expect(days.size).toBe(365);expect(contexts.size).toBe(365);
   await act(()=>host.querySelector<HTMLButtonElement>('header button')!.click());
   expect(main.dataset.theme===theme).toBe(t===1);
  }
  const maps=host.querySelectorAll<HTMLDetailsElement>('.annual-maps details');
  expect(maps.length).toBe(7);
  expect(host.querySelector<HTMLDetailsElement>('#mapa-exilio')?.open).toBe(true);
  for(const map of maps){
   if(!map.open)map.querySelector('summary')!.click();
   expect(map.open).toBe(true);
   expect(map.querySelector('svg[role=img] title')?.textContent?.trim()).toBeTruthy();
   expect(map.querySelector('svg[role=img] desc')?.textContent?.trim()).toBeTruthy();
   expect(map.querySelector('a')?.href?.startsWith('https://')).toBe(true);
  }
  await setInput(host.querySelector('input[type=date]')!,'2027-09-01');
  expect(host.querySelector('time')?.dateTime).toBe('2027-09-01');
  expect(host.querySelector('[role=status]')?.textContent).toContain('30 de agosto de 2028');
 }finally{await act(()=>root.unmount());host.remove();localStorage.clear();vi.unstubAllGlobals();}
});

it('opens StudyLibrary, clicks all 20 lessons in both visual theme states and tests next/back/close',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const proto=HTMLDialogElement.prototype;
 const oldModal=Object.getOwnPropertyDescriptor(proto,'showModal'),oldClose=Object.getOwnPropertyDescriptor(proto,'close');
 Object.defineProperty(proto,'showModal',{configurable:true,value:function(){this.open=true}});
 Object.defineProperty(proto,'close',{configurable:true,value:function(){this.open=false}});
 const press=async(text:string)=>{
  const b=Array.from(host.querySelectorAll('button')).find(el=>el.textContent?.trim()===text);
  expect(b,text).toBeTruthy();await act(()=>b!.click());
 };
 try{
  for(const theme of ['day','night']){
   document.documentElement.dataset.theme=theme;
   await act(()=>root.render(createElement(StudyLibrary,{key:theme,completedDays:7,v2Game:null,onVideo:()=>{},onReward:async()=>{}})));
   await press('Formação cristã');
   let visited=0;
   for(const track of CHRISTIAN_FORMATION){
    await press(track.title+track.lessons.length+' encontros');
    expect(host.textContent).not.toContain('Roteiro inicial de estudo');
    for(const lesson of track.lessons){
     await press(lesson.title+' · Abrir estudo');
     const dial=host.querySelector('dialog')!;
     expect(dial.open).toBe(true);
     expect(dial.getAttribute('aria-label')).toBe(lesson.title);
     expect(dial.querySelectorAll('h3')).toHaveLength(6);
     expect(dial.querySelector('blockquote')).not.toBeNull();
     expect(dial.querySelector('section:last-of-type ul')?.children.length).toBeGreaterThanOrEqual(2);
     await press('Voltar aos estudos');expect(host.querySelector('dialog')).toBeNull();visited++;
    }
    await press(track.lessons[0].title+' · Abrir estudo');await press('Próximo estudo');expect(host.querySelector('dialog')?.getAttribute('aria-label')).toBe(track.lessons[1].title);
    await press('Estudo anterior');expect(host.querySelector('dialog')?.getAttribute('aria-label')).toBe(track.lessons[0].title);
    await press('Voltar aos estudos');
   }
   expect(visited).toBe(20);
  }
 }finally{
  await act(()=>root.unmount());host.remove();
  for(const [key,descriptor] of [['showModal',oldModal],['close',oldClose]] as const){if(descriptor)Object.defineProperty(proto,key,descriptor);else Reflect.deleteProperty(proto,key);}
  vi.unstubAllGlobals();
 }
});
