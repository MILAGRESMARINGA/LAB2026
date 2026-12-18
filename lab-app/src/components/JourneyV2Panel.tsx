import {useCallback,useEffect,useMemo,useState} from "react";
import {BookOpen,CheckCircle2,Crown,Flame,RotateCcw,ShieldCheck,Trophy} from "lucide-react";
import {createNextGamePlan} from "../domain/game-plan-next";
import {JourneyRescue} from "./JourneyRescue";
import {JourneyHome} from "./JourneyHome";
import {JourneyTimer,parseJourneyTime,useJourneyNow,useRefreshAtJourneyTime,type JourneyTiming} from "./JourneyTimer";
import type {BibleProjectResource} from "../domain/bibleproject";
import {CHAPTERS} from "../domain/canon";
import {brazilianLeapDayStartAvailable} from "../domain/journey-plan-eligibility";
import {BibleReader} from "./BibleReader";
import {
 activateJourneyV2,beginJourneyV2Chapter,confirmJourneyV2Chapter,decideJourneyV2Life,getJourneyV2Chapters,
 getJourneyV2Checks,loadLatestJourneyV2,startJourneyV2,
 type JourneyV2Chapter,type JourneyV2State,type JourneyV2Length
} from "../features/journey-v2";

type Props={onStudyUnlocked?:(day:number)=>void;userId:string;onVideo?:(resource:BibleProjectResource,book:string)=>void;onState?:(state:JourneyV2State|null)=>void};
const chapterName=(id:string)=>{
 const c=CHAPTERS.find(c=>c.id===id);
 return c?c.book+" "+c.chapter:id;
};
export function JourneyV2Panel({userId,onState,onVideo,onStudyUnlocked}:Props){
 const [readerOpened,setReaderOpened]=useState(false);
 const [game,setGame]=useState<JourneyV2State|null>(null);
 const [chapters,setChapters]=useState<JourneyV2Chapter[]>([]);
 const [checked,setChecked]=useState<string[]>([]);
 const [selected,setSelected]=useState<string|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[accept,setAccept]=useState(false);
 const [startPlanLength,setStartPlanLength]=useState<JourneyV2Length>(365);
 const serverNow=useJourneyNow(game?.server_at);
 const update=useCallback((next:JourneyV2State|null)=>{
  setGame(next);onState?.(next);
 },[onState]);
 const refresh=useCallback(async()=>{
  setError("");
  try{
   const next=await loadLatestJourneyV2();
   update(next);
   if(next&&next.stage!==null){
    const [stageChapters,confirmed]=await Promise.all([
     getJourneyV2Chapters(next.plan_length,next.stage),
     getJourneyV2Checks(next.run_id,next.stage)
    ]);
    setChapters(stageChapters);setChecked(confirmed);
    setSelected(prev=>stageChapters.some(c=>c.chapter_id===prev&&!confirmed.includes(c.chapter_id))
     ?prev:stageChapters.find(c=>!confirmed.includes(c.chapter_id))?.chapter_id??null);
   }else{setChapters([]);setChecked([]);setSelected(null)}
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível consultar a Jornada V2.")}
  finally{setLoading(false)}
 },[update]);
 useEffect(()=>{setGame(null);setChapters([]);setChecked([]);setAccept(false);setLoading(true);void refresh()},[userId,refresh]);
 useEffect(()=>{
  if(!game||game.status!=="active")return;
  const visible=()=>{if(document.visibilityState==='visible')void refresh()};
  document.addEventListener('visibilitychange',visible);
  const timer=window.setInterval(visible,30000);
  return()=>{document.removeEventListener('visibilitychange',visible);window.clearInterval(timer)};
 },[game?.run_id,game?.status,refresh]);
 const checkedSet=useMemo(()=>new Set(checked),[checked]);
 const currentTotal=chapters.length;
 const confirmedCount=chapters.filter(c=>checkedSet.has(c.chapter_id)).length;
 const stageFinished=game?.completed_at!==null&&game?.completed_at!==undefined;
 const now=serverNow??Date.now();
 const canChooseLeapPlan=brazilianLeapDayStartAvailable(new Date(now));
 const selectedPlan:JourneyV2Length=canChooseLeapPlan?startPlanLength:365;
 const overviewPlan=useMemo(()=>createNextGamePlan(game?.plan_length??selectedPlan).stages,[game?.plan_length,selectedPlan]);
 const eligible=parseJourneyTime(game?.next_eligible_at);
 const canNext=Boolean(game?.status==="active"&&stageFinished&&eligible!==null&&now>=eligible&&
  (game.stage??0)<(game.plan_length??0));
 const newStage=game?.status==="active"&&game.stage===null;
 const mapStage=canNext?(game?.stage??0)+1:game?.stage??1;
 const todayChapters=overviewPlan[mapStage-1]?.chapters??[];
 const normal=parseJourneyTime(game?.normal_deadline_at);
 const grace=parseJourneyTime(game?.grace_deadline_at);
 const activeReading=game?.status==="active"&&!stageFinished&&!newStage;
 const offer=game?.rescue;
 const expired=Boolean(offer||(activeReading&&grace!==null&&now>=grace));
 useRefreshAtJourneyTime(activeReading?grace:stageFinished?eligible:null,serverNow,refresh);
 let timing:JourneyTiming|null=null;
 if(game?.status==="active"&&serverNow!==null){
  if(stageFinished&&eligible!==null&&now<eligible)timing={kind:"wait",remainingMs:eligible-now};
  else if(activeReading&&normal!==null&&now<normal)timing={kind:"reading",remainingMs:normal-now};
  else if(activeReading&&grace!==null&&now<grace)timing={kind:"grace",remainingMs:grace-now};
 }
 useEffect(()=>{if(stageFinished||expired||game?.status==="failed")setReaderOpened(false)},[stageFinished,expired,game?.status]);
 const process=async(fn:()=>Promise<JourneyV2State>)=>{
  setBusy(true);setError("");
  try{update(await fn());await refresh()}
  catch(e){setError(e instanceof Error?e.message:"Não foi possível confirmar no servidor.")}
  finally{setBusy(false)}
 };
 const begin=()=>{if(!accept||busy)return;void process(()=>startJourneyV2(selectedPlan))};
 const next=()=>{
  if(!game||busy)return;
  void process(()=>activateJourneyV2(game.run_id,(game.stage??0)+1));
 };
 const read=()=>{
  if(!game||!selected||busy||expired)return;
  void process(()=>confirmJourneyV2Chapter(game.run_id,game.stage??0,selected));
 };
 const beginSelectedChapter=useCallback((chapterId:string)=>{
  if(!game||game.stage===null)throw Error("Etapa não está ativa.");
  return beginJourneyV2Chapter(game.run_id,game.stage,chapterId);
 },[game?.run_id,game?.stage]);
 if(loading)return <section className="game-panel" aria-live="polite"><p className="muted">Carregando Jornada V2 protegida...</p></section>;
 return <section className={`game-panel journey-v2 journey-viewport${readerOpened?' is-reading':''}`} aria-label="Jornada Bíblica V2">
  {!readerOpened&&game&&<div className="journey-mini-status" aria-label="Estado da jornada"><span aria-label={`${confirmedCount} de ${todayChapters.length} capítulos confirmados`}>📖 {confirmedCount}/{todayChapters.length}</span><span aria-label={`${game.remaining_lives_this_month} vidas`}>♥ {game.remaining_lives_this_month}</span>{stageFinished&&<span>✓ {canNext?'Liberada':'Concluída'}</span>}</div>}
  {offer&&game?.status==="active"&&<JourneyRescue key={offer.expired_at} offer={offer} busy={busy} onDecide={async(current,useLife)=>{
   update(await decideJourneyV2Life(game.run_id,current,useLife));await refresh();
  }}/>}
  {!readerOpened&&<><JourneyHome timedRules onStudyUnlocked={onStudyUnlocked} onVideo={onVideo} stage={mapStage} completedStages={game?.completed_stages??0} chapters={chapters} plan={overviewPlan} onRead={()=>{setReaderOpened(true);if(newStage)void process(()=>activateJourneyV2(game!.run_id,1));else if(canNext)next()}} readingAvailable={!game||(game.status==="active"&&(!stageFinished||canNext)&&!expired)} timing={timing} completedMessage={game?.status==="failed"?"Tentativa encerrada. Inicie uma nova jornada.":game?.status==="completed"?"Você concluiu a Bíblia!":canNext?"Próxima etapa liberada.":expired?"Tempo expirado. Você pode usar uma vida para continuar.":"Etapa concluída."}/>
</>}
  {readerOpened&&<button className="secondary-cta" onClick={()=>setReaderOpened(false)}>← Voltar à jornada</button>}
  {readerOpened&&timing&&<JourneyTimer timing={timing}/>}
  {readerOpened&&expired&&<p role="status">O prazo terminou. Estamos consultando sua jornada.</p>}
  {error&&<p role="alert" className="feedback-message">{error}</p>}
  {canChooseLeapPlan&&(!game||game.status!=="active")&&
   <fieldset className="v2-consent" aria-label="Escolher a duração do plano">
    <legend>Plano disponível no início do ano bissexto</legend>
    <label><input type="radio" name="plan-length" checked={selectedPlan===365}
      onChange={()=>setStartPlanLength(365)}/> Jornada livre — 365 etapas</label>
    <label><input type="radio" name="plan-length" checked={selectedPlan===366}
      onChange={()=>setStartPlanLength(366)}/> Calendário bissexto — 366 etapas</label>
    <small>A opção de 366 etapas só pode ser iniciada em 1º de janeiro de um ano bissexto. O servidor valida essa data.</small>
   </fieldset>}
  {readerOpened&&!game&&<div id="journey-current-reading" className="v2-start" aria-label="Iniciar Jornada V2">
   <h2><BookOpen size={23}/> Começar em Gênesis</h2>
   <p>O plano contém {selectedPlan} etapas e os 1.189 capítulos da Bíblia. A primeira etapa só começa quando você clicar em ativar.</p>
   <p className="muted">Se você possui uma tentativa anterior em andamento, ela será encerrada e arquivada. Seu recorde e suas conquistas permanecem no histórico, sem transferir XP à nova sequência.</p>
   <label className="v2-consent"><input type="checkbox" checked={accept} onChange={e=>setAccept(e.target.checked)}/> Entendo que a Jornada V2 começa em zero XP e substitui minha tentativa em andamento.</label>
   <button className="primary-cta" disabled={!accept||busy} type="button" onClick={begin}>COMEÇAR NOVA JORNADA</button>
  </div>}
  {game?.status==="failed"&&<div id="journey-current-reading" className="v2-start" role="status">
   <h2>Essa tentativa terminou.</h2>
   <p>Você pode recomeçar em Gênesis, com zero pontos. Seu recorde e suas conquistas ficam no histórico.</p>
   <button type="button" className="primary-cta" disabled={busy} onClick={()=>void process(()=>startJourneyV2(selectedPlan))}><RotateCcw size={18}/> RECOMEÇAR EM GÊNESIS 1</button>
  </div>}
  {game?.status==="completed"&&<div id="journey-current-reading" className="v2-start" role="status">
   <h2><Crown size={27}/> Bíblia completa!</h2>
   <p>Você concluiu todas as etapas e leu os 1.189 capítulos. O próximo ciclo começará com zero XP, sem apagar esta conquista.</p>
   {game.cycle_award&&<p><strong>Coroa {game.cycle_award.cycle_number}</strong> · bônus +{game.cycle_award.bonus_xp.toLocaleString("pt-BR")} XP{game.cycle_award.perfect_constancy?" · Constância perfeita":""}</p>}
   <button type="button" className="primary-cta" disabled={busy} onClick={()=>void process(()=>startJourneyV2(selectedPlan))}><RotateCcw size={18}/> INICIAR PRÓXIMA BÍBLIA</button>
  </div>}
  {readerOpened&&game?.status==="active"&&<div className="v2-current" id="journey-current-reading">
   {newStage?<div className="v2-start">
    <h2>Etapa 1 pronta</h2>
    <p>Seu prazo de 24 horas começará quando você ativar a etapa. Não será possível pular capítulos.</p>
    <button className="primary-cta" type="button" disabled={busy} onClick={()=>void process(()=>activateJourneyV2(game.run_id,1))}>ATIVAR LEITURA DE HOJE</button>
   </div>:<>

    <div className="v2-progress" role="progressbar" aria-label="Capítulos confirmados" aria-valuemin={0} aria-valuemax={currentTotal||4} aria-valuenow={confirmedCount}>
     <div style={{width:(currentTotal?confirmedCount/currentTotal*100:0)+"%"}}/>
    </div>
    <details className="journey-chapter-menu"><summary>Capítulos · {confirmedCount}/{currentTotal}</summary><div className="v2-chapters" aria-label="Capítulos obrigatórios desta etapa">
     {chapters.map(ch=><button key={ch.chapter_id} type="button"
      className={checkedSet.has(ch.chapter_id)?"v2-read":selected===ch.chapter_id?"v2-selected":""}
      disabled={busy||checkedSet.has(ch.chapter_id)}
      onClick={()=>setSelected(ch.chapter_id)}>
      {checkedSet.has(ch.chapter_id)?<CheckCircle2 size={18}/>:<BookOpen size={18}/>}
      {chapterName(ch.chapter_id)}
     </button>)}
    </div></details>
    {!stageFinished&&!expired&&selected&&!checkedSet.has(selected)&&
     <div className="v2-reading" key={selected}>
      <BibleReader journeyMode flameDays={game.completed_stages} flameConfirmed={confirmedCount} flameChapterCount={currentTotal} chapterId={selected} onVideo={onVideo} onOpen={beginSelectedChapter} busy={busy} onConfirm={read}/>
     </div>}
    {stageFinished&&<div className="v2-start" role="status">
     <h3><CheckCircle2 size={23}/> Etapa completa!</h3>
     <p>Os capítulos foram confirmados. Vídeos e estudos são opcionais e não bloqueiam sua próxima etapa.</p>
     {canNext?<button type="button" className="primary-cta" disabled={busy} onClick={next}>INICIAR PRÓXIMA ETAPA</button>:
      !timing&&<p className="muted">A próxima etapa será liberada no horário previsto pela Jornada.</p>}
    </div>}
   </>}
  </div>}
 </section>;
}
