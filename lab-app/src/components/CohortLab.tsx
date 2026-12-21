import {useEffect,useState} from "react";
import {ArrowLeft,BookOpen,CalendarDays,CheckCircle2,Clock3,FlaskConical,Heart,PlayCircle,Trophy,Users} from "lucide-react";
import {useAppearance} from "./Appearance";
import {activeLabCohort,advanceLab,confirmLabChapter,createLabGroup,DAY,HOUR,joinLabGroup,labGroups,labReaders,seedCohortLab,startLabSolo,type ReaderId} from "../domain/cohort-lab";
import {contextsForStage,historicalPlan,historicalChapters} from "../domain/historical-plan";
import {readingCohortSummary,readingMemberProgress} from "../domain/reading-cohorts";
import {getBibleProjectVideoForChapter} from "../domain/bibleproject";
import {OPEN_BIBLE_TITLE,readOpenBibleVerses} from "../features/open-bible";
import edition from "../data/onbv.json";
import "./cohort-lab.css";

const zone="America/Sao_Paulo";
const fmt=new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium",timeStyle:"short",timeZone:zone});
const yearFmt=new Intl.DateTimeFormat("pt-BR",{year:"numeric",timeZone:zone});
const percentFmt=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1});
const labels={open:"Aberta",active:"Em andamento",completed:"Finalizada",ended_early:"Encerrada antes do fim"} as const;
const memberLabels={active:"Em leitura",completed:"Concluiu",eliminated:"Eliminado desta turma"} as const;
type Tab="reading"|"group"|"ranking";

export default function CohortLab(){
 const appearance=useAppearance();
 const [state,setState]=useState(()=>seedCohortLab());
 const [reader,setReader]=useState<ReaderId>("lia");
 const [gc,setGc]=useState<string>("caminho");
 const [name,setName]=useState("");
 const [tab,setTab]=useState<Tab>("reading");
 const [opened,setOpened]=useState<string|null>(null);
 const [text,setText]=useState<{id:string;lines?:Awaited<ReturnType<typeof readOpenBibleVerses>>;error?:true}>({id:""});
 const [retry,setRetry]=useState(0);
 const group=activeLabCohort(state,reader);
 const completedGroup=[...state.groups].reverse().find(item=>item.members.some(person=>person.readerId===reader&&person.status==="completed"));
 const scoringGroup=group??(!state.solo[reader]?completedGroup:undefined);
 const attempt=scoringGroup??state.solo[reader];
 const member=attempt?.members.find(value=>value.readerId===reader);
 const progress=member?readingMemberProgress(member,state.now):null;
 const chapter=progress?.chapter;
 const stage=progress?historicalPlan[progress.day-1]:undefined;
 const roster=state.groups.filter(item=>item.gcId===gc);
 const openedChapter=opened===chapter?.id&&!progress?.waiting?chapter:undefined;
 const currentReader=labReaders.find(value=>value.id===reader)!;

 useEffect(()=>{
  if(!openedChapter)return;
  let cancelled=false;
  const {id,chapter}=openedChapter;
  setText({id});
  void readOpenBibleVerses(Number(id.split(":")[0])-1,chapter).then(lines=>{
   if(!cancelled)setText(lines.length?{id,lines}:{id,error:true});
  },()=>{if(!cancelled)setText({id,error:true})});
  return()=>{cancelled=true};
 },[openedChapter,retry]);

 function advance(to:number){
  setOpened(null);
  setState(previous=>advanceLab(previous,to));
 }
 function scenario(value:"late"|"final"|"empty"){
  setOpened(null);
  setState(seedCohortLab(value));
  setReader(value==="final"?"caio":"lia");
  setGc("caminho");
  setTab("reading");
 }
 function confirmOpened(){
  if(!openedChapter||text.id!==openedChapter.id||!text.lines?.length)return;
  setState(previous=>confirmLabChapter(previous,reader,openedChapter.id));
  setOpened(null);
 }
 const years=[...new Set(roster.map(item=>yearFmt.format(item.openedAt)))].sort().reverse();
 const gcScores=labReaders.map(person=>({name:person.name,score:roster.reduce((sum,turma)=>sum+turma.members.filter(entry=>entry.readerId===person.id&&entry.status!=="eliminated").reduce((score,entry)=>score+entry.cohortXp,0),0)})).filter(person=>person.score>0).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,"pt-BR"));
 const personalHistory=[...state.groups,...state.archivedSolo,...(state.solo[reader]?[state.solo[reader]!]:[])].flatMap(item=>
  item.members.filter(person=>person.readerId===reader).map(person=>({item,person})));


 return <main className="cohort-lab" data-theme={appearance.theme}>
  <header className="lab-top"><a href="/"><ArrowLeft size={18}/> LABGAME</a>{appearance.control}</header>
  <section className="lab-intro">
   <span className="lab-tag"><FlaskConical size={16}/> Laboratório · dados fictícios</span>
   <h1>Jornada Histórica 2027</h1>
   <p>Cada leitor começa pelo Dia 1. O GC continua; as turmas e suas tentativas ficam no histórico.</p>
   <a className="lab-link" href="/calendario"><CalendarDays size={17}/> Consultar o cronograma dos 365 dias</a>
  </section>
  <section className="lab-card lab-controls" aria-label="Controles de simulação">
   <div className="lab-fields"><label>Jogador de teste<select value={reader} onChange={event=>{setReader(event.target.value as ReaderId);setOpened(null)}}>
    {labReaders.map(player=><option key={player.id} value={player.id}>{player.name}</option>)}
   </select></label><div><strong>Relógio simulado</strong><time dateTime={new Date(state.now).toISOString()}>{fmt.format(state.now)}</time></div></div>
   <details><summary>Controles para testar datas e cenários</summary>
    <p>As ações abaixo não registram leituras em contas reais. Trocar o cenário reinicia apenas a simulação.</p>
    <div className="lab-actions">
     <button type="button" onClick={()=>advance(state.now+DAY)}>Avançar 24h</button>
     <button type="button" onClick={()=>advance(state.now+6*HOUR)}>Avançar 6h</button>
     <button type="button" onClick={()=>advance(state.now+1)}>Avançar 1 ms</button>
     {progress?.waiting&&<button type="button" onClick={()=>advance(progress.unlockAt)}>Ir até a liberação</button>}
    </div>
    <div className="lab-actions">
     <button type="button" onClick={()=>scenario("late")}>Cenário: entrada após 30 dias</button>
     <button type="button" onClick={()=>scenario("final")}>Cenário: última etapa</button>
     <button type="button" onClick={()=>scenario("empty")}>Cenário: turma nova</button>
    </div>
   </details>
  </section>
  <nav aria-label="Laboratório" className="lab-tabs">
   <button type="button" aria-pressed={tab==="reading"} onClick={()=>setTab("reading")}><BookOpen size={18}/> Leitura</button>
   <button type="button" aria-pressed={tab==="group"} onClick={()=>setTab("group")}><Users size={18}/> Grupos</button>
   <button type="button" aria-pressed={tab==="ranking"} onClick={()=>setTab("ranking")}><Trophy size={18}/> Ranking</button>
  </nav>
  <p role="status" className="lab-status">{state.notice}</p>

  {tab==="reading"&&<section className="lab-card" aria-labelledby="cohort-lab-reading-title">
   <p className="lab-overline">{scoringGroup?scoringGroup.title:"Leitura individual"} · {currentReader.name}</p>
   <h2 id="cohort-lab-reading-title">{progress?.status==="completed"?"Bíblia concluída":progress?"Dia "+progress.day+" de 365":"Comece pelo Dia 1"}</h2>
   <div className="lab-metrics">
    <span><strong>{state.personal[reader]}</strong> XP pessoal</span>
    {scoringGroup&&progress&&<span><strong>{progress.activeCohortXp}</strong> XP na turma</span>}
    {progress&&progress.status==="active"&&<span><Heart size={16}/><strong>{progress.livesRemaining}/3</strong> vidas no mês</span>}
   </div>
   {!progress&&<div className="lab-actions">
    <button className="lab-primary" type="button" onClick={()=>setState(previous=>startLabSolo(previous,reader))}>Começar sozinho</button>
    <button type="button" onClick={()=>setTab("group")}>Ver turmas</button>
   </div>}
   {progress?.status==="completed"&&<p>{progress.completedChapters} capítulos confirmados. {member?.completionBonus?("Bônus demonstrativo desta turma: +"+member.completionBonus+" XP; fora do ranking pessoal."):"A leitura individual aparece no seu histórico."}</p>}
   {scoringGroup&&progress?.status==="completed"&&<button type="button" onClick={()=>setState(previous=>startLabSolo(previous,reader))}>Começar uma nova leitura individual</button>}
   {!!progress&&progress.status==="active"&&stage&&<>
    <p className="lab-progress"><strong>{progress.completedStages}/365 etapas concluídas</strong><progress max={365} value={progress.completedStages}/></p>
    <ul className="lab-chapters">{historicalChapters(stage).map(item=><li key={item.id}>
     {member?.confirmedChapterIds.includes(item.id)&&<CheckCircle2 size={16} aria-label="Confirmado"/>} {item.book} {item.chapter}
    </li>)}</ul>
    {contextsForStage(stage).map(context=><details className="lab-context" key={context.chapterId}><summary>{context.label}</summary>
     {"visual" in context&&context.visual&&<ol>{context.visual.map(item=><li key={item}>{item}</li>)}</ol>}<p>{context.body}</p></details>)}
    {progress.waiting?<p className="lab-reminder"><Clock3 size={17}/> Abre em {fmt.format(progress.unlockAt)}. Não é possível antecipar.</p>:<>
     <p className="lab-reminder"><Clock3 size={17}/> {progress.phase==="rescue"&&progress.rescueUntil!==null?"Resgate até "+fmt.format(progress.rescueUntil):progress.phase==="grace"?"Na carência até "+fmt.format(progress.graceAt):"Prazo normal até "+fmt.format(progress.normalAt)}.</p>
     {progress.incidentPeriod&&progress.phase==="rescue"&&<p>O resgate dessa etapa usa o saldo de {progress.incidentPeriod}, mesmo que o mês tenha virado.</p>}
     {progress.livesRemaining===0&&<p className="lab-warning">Você está sem vidas no mês. A próxima falta pode encerrar sua participação nesta turma.</p>}
     {chapter&&!openedChapter&&<button className="lab-primary" type="button" onClick={()=>setOpened(chapter.id)}>Abrir {chapter.book} {chapter.chapter}</button>}
    </>}
   </>}
   {openedChapter&&<article className="lab-reader" aria-label="Capítulo em leitura">
    <div className="lab-reader-head"><div><h3>{openedChapter.book} {openedChapter.chapter}</h3><p>{OPEN_BIBLE_TITLE}</p></div><button type="button" onClick={()=>setOpened(null)}>Fechar</button></div>
    {text.id===openedChapter.id&&text.error?<><p role="alert">Não foi possível carregar o capítulo.</p><button type="button" onClick={()=>setRetry(value=>value+1)}>Tentar de novo</button></>:text.id!==openedChapter.id||!text.lines?<p role="status">Carregando o texto…</p>:<>
     <div className="lab-verses">{text.lines.map((verse,index)=><p key={verse.number+"-"+index}><sup>{verse.number}</sup> {verse.text}</p>)}</div>
     <div className="lab-actions">
      <button type="button" className="lab-primary" onClick={confirmOpened}>Confirmar capítulo</button>
      {(()=>{const video=getBibleProjectVideoForChapter(openedChapter.book,openedChapter.chapter);return video?<a className="lab-link" href={video.url} target="_blank" rel="noreferrer"><PlayCircle size={17}/> Panorama opcional</a>:null})()}
     </div>
     <small>Texto © Biblica, Inc. <a href={edition.licenseUrl}>Licença da edição</a> · <a href="/sobre">Créditos da tradução</a>. O vídeo não confirma leitura nem gera XP neste laboratório.</small>
    </>}
   </article>}
  </section>}

  {tab==="group"&&<section className="lab-card" aria-labelledby="cohort-lab-group-title">
   <h2 id="cohort-lab-group-title">Grupos e turmas de leitura</h2>
   <label>Grupo (GC)<select value={gc} onChange={event=>setGc(event.target.value)}>{labGroups.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
   <p className="lab-overline">{labGroups.find(item=>item.id===gc)?.type} · {roster.length} turma(s)</p>
   <p>Cada turma é uma rodada do GC. Novos leitores começam no Dia 1; quem foi eliminado não pode voltar à mesma turma.</p>
   <form className="lab-create" onSubmit={event=>{event.preventDefault();if(!name.trim())return;setState(previous=>createLabGroup(previous,gc,name));setName("")}}>
    <label>Nome da nova turma<input required maxLength={70} value={name} onChange={event=>setName(event.target.value)} placeholder="Ex.: Turma de julho"/></label>
    <button type="submit">Abrir nova turma</button>
   </form>
   <div className="lab-turmas">{roster.map(cohort=>{
    const summary=readingCohortSummary(cohort);
    const own=cohort.members.find(person=>person.readerId===reader);
    return <article key={cohort.id} className="lab-turma">
     <header><h3>{cohort.title}</h3><span>{labels[cohort.status]}</span></header>
     <p>{summary.entrants} inscritos · {summary.active} em leitura · {summary.completed} concluíram · {summary.eliminated} eliminados</p>
     <p>{percentFmt.format(summary.completionPercentage)}% de conclusão · melhor avanço: {summary.topCompletedStages}/365 etapas</p>
     {own&&<p><strong>{memberLabels[own.status]}</strong> · {own.status==="eliminated"?own.cohortXp+" XP no histórico (0 no placar ativo)":own.cohortXp+" XP na turma"}</p>}
     {cohort.status!=="completed"&&cohort.status!=="ended_early"&&!own&&<button type="button" onClick={()=>setState(previous=>joinLabGroup(previous,cohort.id,reader))}>Entrar no Dia 1</button>}
     {own?.status==="eliminated"&&<button type="button" onClick={()=>setState(previous=>joinLabGroup(previous,cohort.id,reader))}>Testar reentrada</button>}
     {own?.status==="active"&&<button type="button" onClick={()=>setTab("reading")}>Ir para minha leitura nesta turma</button>}
     <details><summary>Histórico da liderança (simulado)</summary>
      {cohort.members.length?<ul>{cohort.members.map(player=><li key={player.readerId}>{labReaders.find(person=>person.id===player.readerId)?.name}: {memberLabels[player.status]} · {player.completedStages}/365 etapas · {player.completedChapters} capítulos · {player.cohortXp} XP na turma</li>)}</ul>:<p>Nenhuma inscrição ainda.</p>}
     </details>
    </article>;
   })}</div>
   <h3>Placar do GC</h3>
   <p>XP registrado nas turmas desta comunidade, sem importar o saldo pessoal. As tentativas eliminadas ficam apenas no histórico.</p>
   {gcScores.length?<ol className="lab-score">{gcScores.map(person=><li key={person.name}>{person.name}<strong>{person.score.toLocaleString("pt-BR")} XP de turma</strong></li>)}</ol>:<p>Nenhum XP de turma neste GC.</p>}
   <details className="lab-context"><summary>Meu desempenho individual</summary>
    <p>{currentReader.name} · {state.personal[reader].toLocaleString("pt-BR")} XP pessoal acumulado</p>
    {personalHistory.length?<ul>{personalHistory.map(({item,person},i)=><li key={item.id+"-"+i}>{item.title} · {person.completedStages}/365 etapas · {person.completedChapters} capítulos · {person.status==="completed"?"Concluiu":person.status==="eliminated"?"Tentativa encerrada":"Iniciada"}</li>)}</ul>:<p>Nenhuma tentativa registrada ainda.</p>}
   </details>
   <h3>Histórico do GC por ano de abertura</h3>
   {years.length?<ul className="lab-years">{years.map(year=>{
    const rows=roster.filter(item=>yearFmt.format(item.openedAt)===year);
    const summaries=rows.map(readingCohortSummary);
    const total=(key:"entrants"|"completed"|"eliminated"|"active")=>summaries.reduce((sum,row)=>sum+row[key],0);
    const unique=new Set(rows.flatMap(item=>item.members.map(person=>person.readerId))).size;
    return <li key={year}><strong>{year}</strong> · {rows.length} turmas · {unique} leitores · {total("entrants")} tentativas · {total("completed")} conclusões · {total("eliminated")} não concluídas por eliminação · {total("active")} em andamento · {percentFmt.format(total("entrants")?100*total("completed")/total("entrants"):0)}% de conclusão</li>;
   })}</ul>:<p>Nenhum ciclo registrado.</p>}
  </section>}

  {tab==="ranking"&&<section className="lab-card" aria-labelledby="cohort-lab-rank-title">
   <h2 id="cohort-lab-rank-title">Ranking Global simulado</h2>
   <p>Apenas XP pessoal. O bônus de terminar em turma nunca entra aqui. Esta tela não altera o Ranking Global da Copa em produção.</p>
   <ol className="lab-score">{[...labReaders].sort((a,b)=>state.personal[b.id]-state.personal[a.id]||a.name.localeCompare(b.name,"pt-BR")).map(person=><li key={person.id}>{person.name}{person.id===reader?" (você)":""}<strong>{state.personal[person.id]} XP</strong></li>)}</ol>
  </section>}

  <section className="lab-card lab-rules"><h2>Regras da leitura</h2>
   <ul><li>24 horas por etapa, mais 6 horas de carência com XP reduzido.</li><li>Três vidas mensais. Cada vida dá mais 24 horas para a etapa pendente. Na quarta falta sem reposição, a tentativa termina; não há reentrada naquela turma.</li><li>Depois da eliminação, a jornada individual volta ao Dia 1, sem apagar XP pessoal ou histórico.</li><li>O relógio desconta vidas pelo mês em que a carência original terminou, no horário de Maringá.</li><li>Uma única pessoa ainda pode concluir sua própria leitura na turma. Uma nova turma não apaga a anterior.</li></ul>
  </section>
 </main>;
}
