import {useEffect,useRef,useState,type CSSProperties,type FormEvent} from 'react';
import {BookOpen,Users,Flag,Heart,Sun,Moon,Check,ChevronRight,ChevronLeft,Plus,Settings2,Leaf,CalendarDays,ShieldCheck,RotateCcw,X,ArrowUpRight,CheckCircle2,Church,UserRound,Clock3,GraduationCap,Flame} from 'lucide-react';
import {historicalChapters,historicalPlan} from '../domain/historical-plan';
import {historicalReadingFlow} from '../components/historical-reading-flow';
import {readOpenBibleVerses,OPEN_BIBLE_TITLE} from '../features/open-bible';
import {AnimatedFlame} from '../components/AnimatedFlame';
import {BiblicalCulturalContext} from '../components/BiblicalCulturalContext';
import {createPreviewState,createPreviewCohort,requestPreviewEntry,reviewPreviewEntry,confirmPreviewDay,recordPreviewIncident,leavePreviewCohort,endPreviewCohort,advancePreviewClock,lifeBalance,shiftDate,previewCohortTotals,mayContinuePreviewReading,previewEnrollmentState,demoReaderId,demoLeaderId,type PreviewRole,type PreviewState,type Cohort} from './cohort-preview';
import './dot-preview.css';

type Tab='journey'|'groups'|'guide';
const dates=(date:string)=>new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
const number=(value:number)=>value.toLocaleString('pt-BR');
const memberState={active:'Em leitura',completed:'Concluiu',eliminated:'Eliminado',left:'Saiu da turma',closed:'Encerrada pela liderança',scheduled:'Aguardando início'};
const cohortState={active:'Em andamento',scheduled:'Inscrições abertas',ended:'Encerrada'};
const navigation=[{id:'journey',label:'Jornada',Icon:BookOpen},{id:'groups',label:'Grupos',Icon:Users},{id:'guide',label:'Guia do líder',Icon:GraduationCap}] as const;

export default function DotPreview(){
 const [state,setState]=useState<PreviewState>(createPreviewState);
 const [tab,setTab]=useState<Tab>(()=>new URLSearchParams(window.location.search).get('tab')==='guide'?'guide':'journey');
 const [role,setRole]=useState<PreviewRole>('leader');
 const [dark,setDark]=useState(false);
 const [selected,setSelected]=useState<string>();
 const [creating,setCreating]=useState(false);
 const [lab,setLab]=useState(false);
 const [notice,setNotice]=useState('');
 const [pageDay,setPageDay]=useState(13);
 const [reading,setReading]=useState<string>();
 const [font,setFont]=useState(28);
 const [settings,setSettings]=useState(false);
 const [title,setTitle]=useState('');
 const [start,setStart]=useState(state.date);
 const [createError,setCreateError]=useState('');
 const createDialog=useRef<HTMLDialogElement>(null);
 const readDialog=useRef<HTMLDialogElement>(null);
 const readerId=role==='leader'?demoLeaderId:demoReaderId;
 const person=state.people.find(p=>p.id===readerId)!;
 const active=state.cohorts.find(c=>c.members.some(m=>m.personId===readerId&&mayContinuePreviewReading(c,m)));
 const enrollment=active?.members.find(m=>m.personId===readerId&&mayContinuePreviewReading(active,m));
 const selectedCohort=state.cohorts.find(c=>c.id===selected);
 const stage=historicalPlan[pageDay-1];
 const flow=historicalReadingFlow(pageDay)!;
 const chapters=historicalChapters(stage);
 const lives=lifeBalance(person,state.date);

 useEffect(()=>{
  if(!creating)return;
  const element=createDialog.current;element?.showModal();
  return()=>element?.close();
 },[creating]);
 useEffect(()=>{
  if(!reading)return;
  const element=readDialog.current;element?.showModal();
  return()=>element?.close();
 },[reading]);
 function go(next:Tab){setTab(next);setSelected(undefined);setNotice('');window.scrollTo({top:0});}
 function act(work:(s:PreviewState)=>PreviewState,text:string){
  try{const next=work(state);setState(next);setNotice(text)}catch(error){setNotice(error instanceof Error?error.message:'Não foi possível concluir.')}
 }
 function changeRole(value:PreviewRole){setRole(value);setNotice('');}
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  try{const next=createPreviewCohort(state,role,title,start);setState(next);setSelected(next.cohorts[0].id);setCreating(false);setTitle('');setNotice('Turma criada na demonstração. As inscrições são voluntárias.');}
  catch(error){setCreateError(error instanceof Error?error.message:'Confira os campos.')}
 }
 function reset(){setState(createPreviewState());setSelected(undefined);setPageDay(13);setNotice('Demonstração reiniciada. Nenhuma conta real foi alterada.');}
 const newCohort=()=>{setTitle('');setStart(state.date);setCreateError('');setCreating(true);};
 return <div className={'dot-app'+(dark?' dot-dark':'')}>
  <aside className="dot-sidebar">
   <a className="dot-brand" href="/previa-dot"><span className="dot-brand-icon"><BookOpen size={22}/></span><span>LABGAME<small>Uma jornada na Palavra</small></span></a>
   <div className="dot-sidebar-label">SEU CAMINHO</div>
   <nav aria-label="Menu da prévia">{navigation.map(({id,label,Icon})=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>go(id)}><Icon size={20}/>{label}{id===tab&&<span className="dot-nav-marker"/>}</button>)}</nav>
   <section className="dot-sidebar-note"><Leaf size={23}/><strong>Um dia de cada vez.</strong><p>A constância começa com o próximo capítulo.</p></section>
   <div className="dot-sidebar-bottom"><span className="dot-beta">PRÉVIA DO PRODUTO</span><p>Dados de demonstração.<br/>Sem conexão com contas reais.</p></div>
  </aside>
  <div className="dot-main-wrap">
   <div className="dot-preview-ribbon"><span><ShieldCheck size={15}/> PRÉVIA INTERATIVA</span><p>Explore as melhorias do DOT. Seus dados reais estão preservados.</p><button onClick={()=>setLab(!lab)} aria-expanded={lab}>Testar cenários <Settings2 size={15}/></button></div>
   <header className="dot-topbar"><div className="dot-mobile-brand"><BookOpen size={21}/> LABGAME</div><p>{tab==='journey'?'Sua jornada de leitura':tab==='groups'?'Comunhão que permanece':'Apoio para a liderança'}</p>
    <div className="dot-topbar-controls"><button className="dot-icon-button" aria-label={dark?'Ativar modo Dia':'Ativar modo Noite'} onClick={()=>setDark(!dark)}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button><span className="dot-avatar">{role==='leader'?'AM':'CO'}</span><span className="dot-profile">{person.name}<small>{role==='leader'?'Líder de grupo':'Leitora'}</small></span></div>
   </header>
   {lab&&<section className="dot-lab" aria-label="Cenários da demonstração"><div><strong>Laboratório da prévia</strong><p>Tempo e pontuação abaixo são simulados, não uma homologação do servidor.</p></div>
    <label>Ver como<select value={role} onChange={e=>changeRole(e.target.value as PreviewRole)}><option value="leader">Ana · líder</option><option value="reader">Clara · participante</option></select></label>
    <label>Relógio de teste<input type="date" min={state.date} value={state.date} onChange={e=>{if(e.target.value)act(s=>advancePreviewClock(s,e.target.value),'Data de demonstração atualizada.')}}/></label>
    <button className="dot-secondary" onClick={reset}><RotateCcw size={15}/>Reiniciar teste</button>
   </section>}
   <main className="dot-content">
    <div className="dot-breadcrumb"><span>Meu perfil</span><ChevronRight size={12}/><span>Igreja Esperança <small>exemplo</small></span>{tab==='groups'&&<><ChevronRight size={12}/><span>Grupo Raízes</span></>}</div>
    {notice&&<div className="dot-notice" role="status"><CheckCircle2 size={19}/><span>{notice}</span><button aria-label="Dispensar aviso" onClick={()=>setNotice('')}><X size={17}/></button></div>}
    {tab==='journey'&&<>
     <div className="dot-heading"><div><p className="dot-eyebrow">A PALAVRA NO CENTRO</p><h1>Continue a sua jornada.</h1><p>Um encontro diário. Uma história que transforma.</p></div><span className="dot-date"><CalendarDays size={16}/>{dates(state.date)}<small>data simulada</small></span></div>
     <div className="dot-journey-grid"><div className="dot-journey-primary">
      <section className="dot-reading-card"><div className="dot-card-top"><span className="dot-label"><span/>JORNADA HISTÓRICA</span><span>Etapa {pageDay} de 365</span></div>
       <div className="dot-reading-hero"><span className="dot-book-art" aria-hidden="true"><BookOpen size={68} strokeWidth={1}/><Leaf size={35}/></span><p className="dot-eyebrow">{flow.block.title}</p><h2>{pageDay===1?'No princípio, uma nova história.':pageDay===119?'Uma pausa inteira na Palavra.':pageDay===365?'A esperança faz novas todas as coisas.':'Há uma história esperando por você.'}</h2><p>{flow.context}</p></div>
       <div className="dot-chapters" aria-label="Capítulos da etapa">{chapters.map(ch=><button key={ch.id} onClick={()=>setReading(ch.id)}><span className="dot-chapter-icon"><BookOpen size={19}/></span><span><strong>{ch.book} {ch.chapter}</strong><small>{ch.testament==='AT'?'Antigo Testamento':'Novo Testamento'}</small></span><ChevronRight size={18}/></button>)}</div>
       <button className="dot-primary dot-read-cta" onClick={()=>setReading(chapters[0].id)}><BookOpen size={19}/>Ler esta etapa</button>
       <small className="dot-reading-disclaimer">Leitura de demonstração · não registra XP na sua conta.</small>
      </section>
      <details className="dot-story"><summary><span><Leaf size={20}/>O fio da história</span><Plus size={18}/></summary><div><h3>Por que estas leituras estão juntas?</h3><p>{flow.connection}</p><p>{flow.relation}</p><p>{flow.block.bridge}</p></div></details>
      <section className="dot-trail-panel"><div className="dot-section-heading"><h2>Seu caminho na Palavra</h2><span>Plano completo: 1.189 capítulos</span></div><div className="dot-trail" aria-label="Navegar nas etapas de demonstração">{Array.from({length:7},(_,index)=>Math.min(365,Math.max(1,pageDay-3)+index)).filter((value,index,all)=>all.indexOf(value)===index).map(day=><button key={day} onClick={()=>setPageDay(day)} className={day===pageDay?'dot-stage-current':day<pageDay?'dot-stage-past':''} aria-label={'Ver etapa '+day} aria-pressed={day===pageDay}><span>{day<pageDay?<Check size={21}/>:day===pageDay?<BookOpen size={22}/>:<Flag size={19}/>}</span><small>Dia {day}</small></button>)}</div><label className="dot-day-picker">Explorar etapa<input type="range" min={1} max={365} value={pageDay} onChange={e=>setPageDay(Number(e.target.value))}/><output>{pageDay}/365</output></label><small className="dot-muted">Navegação livre nesta prévia; a Jornada real continua com etapas protegidas.</small></section>
     </div><aside className="dot-journey-secondary">
      <section className="dot-stats-card"><h2>Seu caminho, seu ritmo.</h2><div className="dot-consistency"><AnimatedFlame days={enrollment?.completedDays??0} lifeRatio={lives/3}/><div><strong>{enrollment?.completedDays??0} dias</strong><span>concluídos nesta turma</span></div></div><div className="dot-stat-row"><span><Heart size={17}/>Vidas individuais</span><b>{lives} de 3</b></div><div className="dot-life-icons" aria-label={lives+' vidas'}>{[1,2,3].map(n=><Heart key={n} size={21} fill={n<=lives?'currentColor':'none'} opacity={n<=lives?1:.24}/>)}</div><div className="dot-stat-row"><span>XP pessoal preservado</span><b>{number(person.personalXp)} XP</b></div><p>As vidas são da pessoa, não do grupo. Renovam a cada mês.</p></section>
      <section className="dot-community-card"><span className="dot-community-art"><Users size={26}/></span><p className="dot-eyebrow">LER JUNTO FAZ DIFERENÇA</p><h2>A jornada é sua.<br/>O apoio é de todos.</h2><p>Encontre sua turma no Grupo Raízes e caminhe em comunidade.</p><button onClick={()=>go('groups')}>Abrir meu grupo<ArrowUpRight size={17}/></button></section>
      <section className="dot-small-note"><ShieldCheck size={20}/><p>O plano histórico permanece com 365 etapas, sem repetir ou omitir capítulos.</p></section>
     </aside></div>
    </>}
    {tab==='groups'&&!selectedCohort&&<>
     <div className="dot-heading"><div><p className="dot-eyebrow">IGREJA → GRUPO → TURMAS</p><h1>Juntos, ano após ano.</h1><p>O grupo permanece. Cada turma escreve uma nova história.</p></div>{role==='leader'&&<button className="dot-primary" onClick={newCohort}><Plus size={18}/>Criar turma de leitura</button>}</div>
     <section className="dot-group-banner"><span className="dot-group-mark"><Users size={29}/></span><div><h2>Grupo Raízes</h2><p>Igreja Esperança · Grupo de igreja <span className="dot-example">exemplo</span></p></div><span className="dot-group-count">3 pessoas no grupo</span></section>
     <div className="dot-section-heading"><h2>Turmas de leitura</h2><span>{state.cohorts.length} {state.cohorts.length===1?'turma':'turmas'}</span></div>
     <div className="dot-cohort-grid">{state.cohorts.map(cohort=>{const totals=previewCohortTotals(cohort);return <button className="dot-cohort-card" key={cohort.id} onClick={()=>{setSelected(cohort.id);setNotice('')}}><div className="dot-card-top"><span className={'dot-status '+(cohort.status==='ended'?'dot-status-ended':'')}>{cohortState[cohort.status]}</span><ChevronRight size={18}/></div><h3>{cohort.title}</h3><p><CalendarDays size={16}/>Início em {dates(cohort.start)}</p><div className="dot-cohort-numbers"><span><b>{totals.people}</b>inscritos</span><span><b>{totals.active}</b>ativos</span><span><b>{number(totals.xp)}</b>XP coletivo</span></div><div className="dot-progress"><span style={{width:totals.progress+'%'}}/></div><small>{totals.progress.toLocaleString('pt-BR',{maximumFractionDigits:1})}% da jornada original · {totals.completed} concluintes</small>{cohort.requests.length>0&&role==='leader'&&<span className="dot-pending">{cohort.requests.length} pedido aguardando aprovação</span>}</button>})}</div>
     <details className="dot-story"><summary><span><Church size={20}/>Minha igreja e meu grupo</span><Plus size={18}/></summary><div><p>O cadastro da igreja é único e reutilizado por nome, estado, cidade e bairro. Novos grupos e turmas não criam outra igreja.</p><p>Quem cria uma turma não matricula os integrantes automaticamente. Cada pessoa solicita entrada e a liderança aprova.</p></div></details>
    </>}
    {tab==='groups'&&selectedCohort&&<CohortDetail cohort={selectedCohort} state={state} role={role} readerId={readerId} onBack={()=>setSelected(undefined)} act={act} onCreate={newCohort} onRole={changeRole}/>}
    {tab==='guide'&&<LeaderGuide onGroups={()=>go('groups')}/>}
    <footer className="dot-footer"><span><BookOpen size={15}/>LABGAME · Leitura Anual da Bíblia</span><span>Conceito funcional · dados fictícios · sem pontuação real</span></footer>
   </main>
   <nav className="dot-mobile-nav" aria-label="Navegação móvel">{navigation.map(({id,label,Icon})=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>go(id)}><Icon size={22}/><span>{label}</span></button>)}</nav>
  </div>
  {creating&&<dialog ref={createDialog} className="dot-dialog dot-create-dialog" onCancel={()=>setCreating(false)} aria-labelledby="dot-create-title"><form onSubmit={submit}><div className="dot-dialog-heading"><p className="dot-eyebrow">GRUPO RAÍZES</p><button type="button" className="dot-icon-button" aria-label="Fechar criação de turma" onClick={()=>setCreating(false)}><X size={21}/></button></div><h2 id="dot-create-title">Um novo ciclo de leitura.</h2><p>Crie uma turma com nome e data. As pessoas entram por vontade própria.</p><label>Nome da turma<input value={title} onChange={e=>setTitle(e.target.value)} autoFocus required minLength={2} maxLength={100} placeholder="Ex.: Caminhando na Palavra 2027"/></label><label>Data de início<input type="date" required min={state.date} value={start} onChange={e=>setStart(e.target.value)}/></label><p className="dot-form-note"><ShieldCheck size={17}/>O grupo e o histórico das outras turmas permanecem.</p>{createError&&<p role="alert" className="dot-error">{createError}</p>}<button className="dot-primary" type="submit">Criar turma na prévia</button></form></dialog>}
  {reading&&<dialog ref={readDialog} className="dot-dialog dot-reader-dialog" aria-labelledby="dot-reader-title" onCancel={()=>{setReading(undefined);setSettings(false)}}><div className="dot-reader-top"><button className="dot-secondary" onClick={()=>{setReading(undefined);setSettings(false)}}><ChevronLeft size={17}/>Voltar</button><span>Etapa {pageDay}</span><button className="dot-icon-button" aria-label="Ajustar fonte" aria-expanded={settings} onClick={()=>setSettings(!settings)}>Aa</button></div>{settings&&<div className="dot-font-settings"><button aria-label="Diminuir fonte" disabled={font<=26} onClick={()=>setFont(n=>n-2)}>−</button><span>{font} px</span><button aria-label="Aumentar fonte" disabled={font>=52} onClick={()=>setFont(n=>n+2)}>+</button></div>}<div className="dot-reader-body" style={{'--dot-reader-size':font+'px'} as CSSProperties}><PreviewChapter chapterId={reading}/><p className="dot-credits">{OPEN_BIBLE_TITLE}. Biblica, Inc. · CC BY-SA 4.0. Texto da edição já incluída no LABGAME. <a href="https://open.bible/" target="_blank" rel="noreferrer">Créditos da edição</a></p></div><div className="dot-reader-footer">{chapters.map(ch=><button key={ch.id} aria-pressed={reading===ch.id} onClick={()=>{setReading(ch.id);readDialog.current?.scrollTo({top:0})}}>{ch.book} {ch.chapter}</button>)}</div></dialog>}
 </div>;
}

function CohortDetail({cohort,state,role,readerId,onBack,act,onCreate,onRole}:{cohort:Cohort;state:PreviewState;role:PreviewRole;readerId:string;onBack:()=>void;act:(work:(s:PreviewState)=>PreviewState,text:string)=>void;onCreate:()=>void;onRole:(role:PreviewRole)=>void}){
 const totals=previewCohortTotals(cohort);
 const member=cohort.members.find(m=>m.personId===readerId);
 const requested=cohort.requests.includes(readerId);
 const [confirmEnd,setConfirmEnd]=useState(false);
 const [confirmLeave,setConfirmLeave]=useState(false);
 useEffect(()=>{setConfirmEnd(false);setConfirmLeave(false)},[cohort.id,role]);
 return <><button className="dot-back" onClick={onBack}><ChevronLeft size={17}/>Turmas do grupo</button><div className="dot-heading"><div><p className="dot-eyebrow">GRUPO RAÍZES · TURMA DE LEITURA</p><h1>{cohort.title}</h1><p><span className="dot-status">{cohortState[cohort.status]}</span><span className="dot-start"> Início {dates(cohort.start)}</span></p></div><div className="dot-role-switch" role="group" aria-label="Perspectiva da demonstração"><button aria-pressed={role==='leader'} onClick={()=>onRole('leader')}>Líder</button><button aria-pressed={role==='reader'} onClick={()=>onRole('reader')}>Participante</button></div></div>
  <div className="dot-summary-grid"><div><Users/><span>Participantes inscritos<b>{totals.people}</b></span></div><div><Leaf/><span>Leitores ativos<b>{totals.active}</b></span></div><div><Flag/><span>XP coletivo elegível<b>{number(totals.xp)}</b></span></div></div>
  {member&&<section className="dot-my-enrollment"><div><strong>Sua inscrição · {memberState[previewEnrollmentState(cohort,member)]}</strong><p>{member.completedDays} etapas concluídas · {number(member.xp)} XP nesta turma</p><p>XP pessoal: <strong>{number(state.people.find(p=>p.id===readerId)!.personalXp)}</strong> · Vidas individuais: <strong>{lifeBalance(state.people.find(p=>p.id===readerId)!,state.date)}/3</strong></p>{member.late&&<small>Entrada tardia: conta no seu progresso, sem alterar o agregado da turma original.</small>}</div>{mayContinuePreviewReading(cohort,member)&&<button className="dot-primary" onClick={()=>act(s=>confirmPreviewDay(s,cohort.id,readerId),'Leitura simulada confirmada; o mesmo evento não pode gerar crédito duas vezes.')}>Simular conclusão do Dia {member.completedDays+1}</button>}</section>}
  {role==='reader'&&!member&&cohort.status!=='ended'&&<section className="dot-join-card"><div><h2>Seu primeiro dia começa aqui.</h2><p>Você entra no Dia 1 e com 0 XP nesta turma. Seu XP pessoal continua preservado.</p></div><button className="dot-primary" disabled={requested} onClick={()=>act(s=>requestPreviewEntry(s,cohort.id,readerId),'Pedido enviado. Troque para Líder para aprovar a inscrição.')}>{requested?'Aguardando aprovação':'Solicitar entrada na turma'}</button></section>}
  {role==='leader'&&cohort.requests.length>0&&<section className="dot-panel"><div className="dot-section-heading"><h2>Pedidos para esta turma</h2><span>{cohort.requests.length} pendente</span></div>{cohort.requests.map(id=><div key={id} className="dot-request"><span className="dot-avatar">CO</span><div><strong>{state.people.find(p=>p.id===id)?.name}</strong><small>Solicitou participar desta turma</small></div><button className="dot-primary" onClick={()=>act(s=>reviewPreviewEntry(s,role,cohort.id,id,true),'Inscrição aprovada. A leitora começa no Dia 1 com 0 XP na turma.')}>Aprovar</button><button className="dot-secondary" onClick={()=>act(s=>reviewPreviewEntry(s,role,cohort.id,id,false),'Pedido recusado. Nenhuma matrícula foi criada.')}>Recusar</button></div>)}</section>}
  <section className="dot-panel"><div className="dot-section-heading"><h2>Acompanhamento da turma</h2><span>{totals.late} ingresso tardio</span></div>{cohort.members.length===0?<div className="dot-empty"><Users size={30}/><h3>A turma está pronta para receber pessoas.</h3><p>Na perspectiva de participante, solicite entrada. Depois volte como líder para aprovar.</p><button className="dot-secondary" onClick={()=>onRole('reader')}>Ver como participante</button></div>:<div className="dot-people-table"><div className="dot-table-head"><span>Participante</span><span>Progresso</span><span>XP da turma</span><span>Vidas</span></div>{cohort.members.map(m=>{const p=state.people.find(p=>p.id===m.personId)!;return <div className="dot-person-row" key={m.personId}><div className="dot-person-name"><span className="dot-avatar">{p.name.split(' ').map(n=>n[0]).join('')}</span><span><strong>{p.name}</strong><small>{m.late?'Entrada tardia · ':''}{memberState[previewEnrollmentState(cohort,m)]}</small></span></div><div className="dot-person-progress"><span>{m.completedDays}/365 dias</span><div className="dot-progress"><span style={{width:m.completedDays/365*100+'%'}}/></div></div><div className="dot-person-xp">{number(m.xp)} <small>XP</small></div><span className="dot-person-lives"><Heart size={14}/>{lifeBalance(p,state.date)}/3</span></div>})}</div>}</section>
  {cohort.status==='ended'&&member?.late&&mayContinuePreviewReading(cohort,member)&&<p className="dot-muted">A competição original terminou. Você pode continuar sua leitura sem alterar o resultado coletivo já encerrado.</p>}
  <details className="dot-story"><summary><span><ShieldCheck size={19}/>Regras claras, sem surpresas</span><Plus size={18}/></summary><div><p>As vidas pertencem ao leitor. A quarta falta no mesmo mês encerra sua inscrição e reinicia a leitura individual, preservando o XP e o grupo.</p><p>Quem sai ou é eliminado não volta para esta mesma turma. Pode solicitar entrada em uma nova turma.</p><p>O último leitor pode continuar. O grupo e a igreja permanecem depois do encerramento da turma.</p><p>Esta prévia confirma dias e incidentes de forma acelerada. Prazos de 24h + 6h, reconciliação e créditos dependem do servidor de homologação.</p></div></details>
  <details className="dot-story dot-scenario-controls"><summary><span><Settings2 size={19}/>Testar vidas, saída e encerramento</span><Plus size={18}/></summary><div><p>Ações de demonstração para revisar as regras; não são botões disponíveis ao líder no produto real.</p>{member&&mayContinuePreviewReading(cohort,member)&&<div className="dot-inline-actions"><button className="dot-secondary" onClick={()=>act(s=>recordPreviewIncident(s,cohort.id,readerId,'demo-incident-'+s.serial),'Falta simulada. O XP e o vínculo com o grupo continuam preservados.')}>Simular falta</button><button className="dot-secondary" onClick={()=>act(s=>advancePreviewClock(s,shiftDate(s.date,1)),'Relógio de demonstração avançou um dia.')}>Avançar um dia</button><button className="dot-secondary" onClick={()=>act(s=>advancePreviewClock(s,'2027-02-01'),'Relógio alterado; confira as vidas do novo mês.') } disabled={state.date>='2027-02-01'}>Testar renovação em fevereiro</button><button className="dot-secondary" onClick={()=>setConfirmLeave(true)}>Sair desta turma</button></div>}{confirmLeave&&member?.status==='active'&&<div className="dot-confirm"><p>Sair definitivamente desta turma? Seu XP, vidas e vínculo com o grupo permanecem.</p><button className="dot-secondary" onClick={()=>act(s=>leavePreviewCohort(s,cohort.id,readerId),'Saída registrada. A matrícula anterior permanece no histórico.')}>Confirmar saída</button><button className="dot-back" onClick={()=>setConfirmLeave(false)}>Cancelar</button></div>}{role==='leader'&&cohort.status!=='ended'&&<button className="dot-back" onClick={()=>setConfirmEnd(true)}>Encerrar esta turma</button>}{confirmEnd&&cohort.status!=='ended'&&<div className="dot-confirm"><p>Encerrar as inscrições e a leitura desta turma? O grupo permanece e o histórico é preservado.</p><button className="dot-secondary" onClick={()=>act(s=>endPreviewCohort(s,role,cohort.id),'Turma encerrada. O grupo e o histórico foram preservados.')}>Confirmar encerramento</button><button className="dot-back" onClick={()=>setConfirmEnd(false)}>Cancelar</button></div>}{role==='leader'&&<button className="dot-secondary" onClick={onCreate}><Plus size={16}/>Criar outra turma</button>}</div></details>
 </>;
}

function PreviewChapter({chapterId}:{chapterId:string}){
 const [verses,setVerses]=useState<{number:number;text:string}[]>();
 const [error,setError]=useState('');
 const [retry,setRetry]=useState(0);
 const [bookNumber,chapterNumber]=chapterId.split(':').map(Number);
 const chapter=historicalPlan.flatMap(historicalChapters).find(ch=>ch.id===chapterId)!;
 useEffect(()=>{let current=true;setVerses(undefined);setError('');void readOpenBibleVerses(bookNumber-1,chapterNumber).then(data=>{if(current)setVerses(data)}).catch(()=>{if(current)setError('Não foi possível carregar este capítulo.')});return()=>{current=false}},[bookNumber,chapterNumber,retry]);
 return <><p className="dot-eyebrow">LEITURA BÍBLICA · ONBV</p><h2 id="dot-reader-title">{chapter.book} {chapter.chapter}</h2><details className="dot-reader-cultural"><summary>Contexto histórico e cultural</summary><BiblicalCulturalContext chapterId={chapterId}/></details>{!verses&&!error&&<p role="status">Carregando capítulo…</p>}{error&&<p role="alert">{error}<button className="dot-secondary" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button></p>}{verses?.map(verse=><p className="dot-verse" key={verse.number}><sup>{verse.number}</sup>{verse.text}</p>)}</>;
}

function LeaderGuide({onGroups}:{onGroups:()=>void}){
 const steps=[['O grupo é a sua comunidade','Igreja, GC e turma são coisas diferentes. A igreja e o grupo são reutilizados; cada turma tem seu início, seus inscritos e seu histórico.'],['Crie uma turma com data de início','Dê um nome ao ciclo de leitura. A turma abre para inscrições; criar não matricula ninguém automaticamente.'],['Receba e aprove as inscrições','O integrante solicita participação naquela turma. A aprovação do grupo não vale como consentimento para todas as turmas.'],['Acompanhe sem apagar a história','Veja progresso, constância e XP da turma separados do XP pessoal. Um ingresso tardio começa no Dia 1, sem importar pontos antigos.'],['Respeite as vidas individuais','Três vidas por mês, sem acumular. A quarta falta encerra aquela inscrição; a conta, o grupo e as conquistas pessoais permanecem.'],['Encerre um ciclo, comece outro','Guarde os resultados e os participantes de cada ano. Sair ou ser eliminado é definitivo para aquela turma, não para o grupo.']];
 return <><div className="dot-heading"><div><p className="dot-eyebrow">GUIA PRÁTICO DA LIDERANÇA</p><h1>Menos dúvidas.<br/>Mais tempo na Palavra.</h1><p>Um caminho simples para cuidar de quem lê com você.</p></div><span className="dot-guide-mark"><GraduationCap size={38}/></span></div><div className="dot-guide-list">{steps.map(([title,body],index)=><article className="dot-guide-item" key={title}><span>{index+1}</span><div><h2>{title}</h2><p>{body}</p></div></article>)}</div><section className="dot-join-card"><div><h2>Veja como funciona.</h2><p>Crie uma turma de demonstração e alterne entre líder e participante.</p></div><button className="dot-primary" onClick={onGroups}>Explorar turmas</button></section><section className="dot-panel"><h2>O que esta entrega comprova</h2><p>Fluxos visuais, plano histórico reutilizado, leitura ampliada e regras simuladas com dados fictícios. Não comprova créditos reais, conciliação de faltas, push, duelos ou autorização de produção.</p><p>Autenticação, Perfil e os dados das igrejas e dos grupos reais não são acessados nesta prévia.</p></section></>;
}
