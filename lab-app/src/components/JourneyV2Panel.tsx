import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,BookOpen,CheckCircle2,Crown,Flame,Heart,RotateCcw,ShieldCheck,Trophy} from "lucide-react";
import {NativeHistoricalContext} from "./NativeHistoricalContext";
import {historicalPlan,historicalChapters} from "../domain/historical-plan";
import {createNextGamePlan} from "../domain/game-plan-next";
import {CLOCK_RULES} from "../domain/journey-clock-next";
import {JourneyHome} from "./JourneyHome";
import {JourneyTimer,parseJourneyTime,useJourneyNow,useRefreshAtJourneyTime,type JourneyTiming} from "./JourneyTimer";
import type {BibleProjectResource} from "../domain/bibleproject";
import {CHAPTERS} from "../domain/canon";
import {brazilianLeapDayStartAvailable} from "../domain/journey-plan-eligibility";
import {BibleReader} from "./BibleReader";
import "./journey-confirmation.css";
import {
 activateJourneyV2,beginJourneyV2Chapter,confirmJourneyV2Chapter,getJourneyV2Chapters,
 getJourneyV2Checks,loadLatestJourneyV2,startJourneyV2,historicalSoloEnabled,
 type JourneyV2Chapter,type JourneyV2State,type JourneyV2Length
} from "../features/journey-v2";

type Props={onStudyUnlocked?:(day:number)=>void;userId:string;onVideo?:(resource:BibleProjectResource,book:string)=>void;onState?:(state:JourneyV2State|null)=>void};
type ReadingReceipt={runId:string;day:number;chapterId:string;xp:number;stageComplete:boolean;bibleComplete:boolean};
const chapterName=(id:string)=>{
 const c=CHAPTERS.find(c=>c.id===id);
 return c?c.book+" "+c.chapter:id;
};
export function JourneyV2Panel({userId,onState,onVideo,onStudyUnlocked}:Props){
 const [readerOpened,setReaderOpened]=useState(false);
 const [receipt,setReceipt]=useState<ReadingReceipt|null>(null);
 const receiptTitle=useRef<HTMLHeadingElement>(null);
 const submittingReading=useRef(false);
 const restarting=useRef(false);
 useEffect(()=>{if(receipt)receiptTitle.current?.focus({preventScroll:true})},[receipt]);
 const [game,setGame]=useState<JourneyV2State|null>(null);
 const [chapters,setChapters]=useState<JourneyV2Chapter[]>([]);
 const [checked,setChecked]=useState<string[]>([]);
 const [checkedScope,setCheckedScope]=useState<string|null>(null);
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
     getJourneyV2Chapters(next.plan_length,next.stage,next.run_id),
     getJourneyV2Checks(next.run_id,next.stage)
    ]);
    setChapters(stageChapters);setChecked(confirmed);setCheckedScope(next.run_id+":"+next.stage);
    setSelected(prev=>next.plan_key!=="historica-2027-v1"&&stageChapters.some(c=>c.chapter_id===prev&&!confirmed.includes(c.chapter_id))
     ?prev:stageChapters.find(c=>!confirmed.includes(c.chapter_id))?.chapter_id??null);
   }else{setChapters([]);setChecked([]);setCheckedScope(null);setSelected(null)}
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível consultar a Jornada V2.")}
  finally{setLoading(false)}
 },[update]);
 useEffect(()=>{setGame(null);setChapters([]);setChecked([]);setCheckedScope(null);setAccept(false);setReceipt(null);setLoading(true);void refresh()},[userId,refresh]);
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
 const canChooseLeapPlan=!historicalSoloEnabled&&brazilianLeapDayStartAvailable(new Date(now));
 const selectedPlan:JourneyV2Length=canChooseLeapPlan?startPlanLength:365;
 const historic=game?.plan_key==="historica-2027-v1"||!game&&historicalSoloEnabled;
 const overviewPlan=useMemo(()=>historic?historicalPlan.map(d=>({day:d.day,old:d.old,psalms:d.poetry,newTestament:d.newTestament,chapters:historicalChapters(d)})):createNextGamePlan(game?.plan_length??selectedPlan).stages,[game?.plan_length,selectedPlan,historic]);
 const eligible=parseJourneyTime(game?.next_eligible_at);
 const canNext=Boolean(game?.status==="active"&&stageFinished&&eligible!==null&&now>=eligible&&
  (game.stage??0)<(game.plan_length??0));
 const newStage=game?.status==="active"&&game.stage===null;
 const mapStage=canNext?(game?.stage??0)+1:game?.stage??1;
 const todayChapters=overviewPlan[mapStage-1]?.chapters??[];
 const todayChecked=game?(canNext||newStage?[]:checkedScope===game.run_id+":"+mapStage?checked:undefined):[];
 const todayConfirmed=todayChecked===undefined?undefined:todayChapters.filter(ch=>todayChecked.includes(ch.id)).length;
 const lives=game?.remaining_lives_this_month;
 const validLives=typeof lives==="number"&&Number.isInteger(lives)&&lives>=0&&lives<=CLOCK_RULES.monthlyLives;
 const normal=parseJourneyTime(game?.normal_deadline_at);
 const grace=parseJourneyTime(game?.grace_deadline_at);
 const activeReading=game?.status==="active"&&!stageFinished&&!newStage;
 const rescue=parseJourneyTime(game?.rescue_deadline_at);
 const deadline=rescue??grace;
 const expired=Boolean(activeReading&&deadline!==null&&now>deadline);
 useRefreshAtJourneyTime(activeReading?deadline:null,serverNow,refresh);
 let timing:JourneyTiming|null=null;
 if(game?.status==="active"&&serverNow!==null){
  if(stageFinished&&eligible!==null&&now<eligible)timing={kind:"wait",remainingMs:eligible-now};
  else if(activeReading&&normal!==null&&now<normal)timing={kind:"reading",remainingMs:normal-now};
  else if(activeReading&&grace!==null&&now<grace)timing={kind:"grace",remainingMs:grace-now};
  else if(activeReading&&rescue!==null&&now<rescue)timing={kind:"rescue",remainingMs:rescue-now};
 }
 useEffect(()=>{if(stageFinished&&!receipt)setReaderOpened(false)},[stageFinished,receipt]);
 const process=async(fn:()=>Promise<JourneyV2State>)=>{
  setBusy(true);setError("");
  try{update(await fn());await refresh()}
  catch(e){setError(e instanceof Error?e.message:"Não foi possível confirmar no servidor.")}
  finally{setBusy(false)}
 };
 const restart=()=>{
  if(!game||game.status==="active"||busy||restarting.current)return;
  restarting.current=true;
  void process(async()=>{const next=await startJourneyV2(selectedPlan);setReaderOpened(false);return next}).finally(()=>{restarting.current=false});
 };
 const failedRestart=game?.status==="failed"?{label:"Recomeçar em Gênesis 1",onClick:restart,disabled:busy,detail:"Seu XP acumulado, recorde e conquistas continuam no Perfil."}:undefined;
 const begin=()=>{if(!accept||busy)return;void process(()=>startJourneyV2(selectedPlan,true))};
 const next=()=>{
  if(!game||busy)return;
  void process(()=>activateJourneyV2(game.run_id,(game.stage??0)+1));
 };
 const read=()=>{
  if(!game||game.stage===null||!selected||busy||expired||submittingReading.current)return;
  const attempt=game, day=game.stage, chapterId=selected;
  submittingReading.current=true;
  void process(async()=>{
   try{
    const confirmed=await confirmJourneyV2Chapter(attempt.run_id,day,chapterId);
    if(confirmed.run_id===attempt.run_id&&confirmed.stage===day&&confirmed.checked?.includes(chapterId)){
     const xpBefore=attempt.reading_xp, xpAfter=confirmed.reading_xp;
     const xp=typeof xpBefore==="number"&&typeof xpAfter==="number"&&confirmed.checked.length===confirmedCount+1
      ?Math.max(0,Math.min(10,xpAfter-xpBefore)):0;
     setChecked(confirmed.checked);
     const pending=chapters.find(ch=>!confirmed.checked!.includes(ch.chapter_id));
     setSelected(pending?.chapter_id??null);
     setReceipt({runId:confirmed.run_id,day,chapterId,xp,stageComplete:Boolean(confirmed.completed_at),bibleComplete:confirmed.status==="completed"});
    }
    return confirmed;
   }finally{submittingReading.current=false;}
  });
 };
 const beginSelectedChapter=useCallback((chapterId:string)=>{
  if(!game||game.stage===null)throw Error("Etapa não está ativa.");
  return beginJourneyV2Chapter(game.run_id,game.stage,chapterId);
 },[game?.run_id,game?.stage]);
 if(receipt&&game?.run_id===receipt.runId&&game.stage===receipt.day){
  const finish=receipt.stageComplete||receipt.bibleComplete||expired||game.status!=="active";
  const dismiss=(returnToJourney=false)=>{
   if(finish||returnToJourney)setReaderOpened(false);
   setReceipt(null);
  };
  return <section className="game-panel journey-v2 journey-viewport journey-confirmation" aria-labelledby="journey-confirmation-title">
   <div className="journey-reading-bar">
    <button type="button" className="secondary-cta journey-reading-back" onClick={()=>dismiss(true)}><ArrowLeft size={18} aria-hidden="true"/> Voltar à jornada</button>
    {timing&&<JourneyTimer timing={timing} compact/>}
   </div>
   <div className="lesson-feedback journey-confirmation-content">
    <div className="victory-icon" aria-hidden="true"><CheckCircle2 size={47}/></div>
    <span className="eyebrow">LEITURA REGISTRADA</span>
    <h1 id="journey-confirmation-title" tabIndex={-1} ref={receiptTitle}>Excelente!</h1>
    <p>Você confirmou <strong>{chapterName(receipt.chapterId)}</strong>.{receipt.xp>0&&<> <strong>+{receipt.xp} XP</strong>.</>}</p>
    {receipt.bibleComplete?<p><Crown size={20} aria-hidden="true"/> <strong>Bíblia completa!</strong></p>:
     receipt.stageComplete?<p><strong>Etapa {receipt.day} concluída.</strong></p>:null}
    <button type="button" className="primary-cta" disabled={busy} onClick={()=>dismiss()}>
     {receipt.bibleComplete?"VER CONQUISTA":receipt.stageComplete?"CONCLUIR ETAPA":finish?"ENCERRAR LEITURA":"PRÓXIMO CAPÍTULO"} <ArrowRight size={18} aria-hidden="true"/>
    </button>
   </div>
  </section>;
 }
 if(loading)return <section className="game-panel" aria-live="polite"><p className="muted">Carregando Jornada V2 protegida...</p></section>;
 return <section className={`game-panel journey-v2 journey-viewport${readerOpened?' is-reading':''}`} aria-label={historic?"Jornada Histórica da Bíblia":"Jornada Bíblica V2"}>
  {!readerOpened&&game&&<div className="journey-mini-status" aria-label="Estado da jornada">
   <span aria-label={todayConfirmed===undefined?"Consultando capítulos":`${todayConfirmed} de ${todayChapters.length} capítulos confirmados`}><BookOpen size={16} aria-hidden="true"/> {todayConfirmed??"—"}/{todayChapters.length}</span>
   <span className="journey-life-status" aria-label={validLives?`${lives} de ${CLOCK_RULES.monthlyLives} vidas disponíveis no mês`:"Saldo de vidas indisponível"}>
    {validLives&&<span className="journey-life-icons" aria-hidden="true">{Array.from({length:CLOCK_RULES.monthlyLives},(_,i)=><Heart key={i} size={14} fill={i<lives?"currentColor":"none"} className={i<lives?"life-available":"life-used"}/>)}</span>}
    {validLives?`${lives}/${CLOCK_RULES.monthlyLives}`:"—"} vidas
   </span>
   {game.status==="failed"?<span>Tentativa encerrada</span>:game.status==="completed"?<span>Bíblia completa</span>:stageFinished&&<span>{canNext?"Liberada":"Concluída"}</span>}
  </div>}
  {canChooseLeapPlan&&(!game||game.status!=="active")&&
   <fieldset className="v2-consent" aria-label="Escolher a duração do plano">
    <legend>Plano disponível no início do ano bissexto</legend>
    <label><input type="radio" name="plan-length" checked={selectedPlan===365}
      onChange={()=>setStartPlanLength(365)}/> Jornada livre — 365 etapas</label>
    <label><input type="radio" name="plan-length" checked={selectedPlan===366}
      onChange={()=>setStartPlanLength(366)}/> Calendário bissexto — 366 etapas</label>
    <small>A opção de 366 etapas só pode ser iniciada em 1º de janeiro de um ano bissexto. O servidor valida essa data.</small>
   </fieldset>}
  {!readerOpened&&error&&<p role="alert" className="feedback-message">{error}</p>}
  {!readerOpened&&<><JourneyHome confirmedChapterIds={todayChecked} terminalAction={failedRestart} contextAction={historic||historicalSoloEnabled?<NativeHistoricalContext key={mapStage} day={historic?mapStage:undefined}/>:undefined} timedRules onStudyUnlocked={onStudyUnlocked} onVideo={onVideo} stage={mapStage} completedStages={game?.completed_stages??0} chapters={chapters} plan={overviewPlan} onRead={()=>{setReaderOpened(true);if(newStage)void process(()=>activateJourneyV2(game!.run_id,1));else if(canNext)next()}} readingAvailable={!game||(game.status==="active"&&(!stageFinished||canNext)&&!expired)} timing={timing} completedMessage={game?.status==="failed"?"Tentativa encerrada. Inicie uma nova jornada.":game?.status==="completed"?"Você concluiu a Bíblia!":canNext?"Próxima etapa liberada.":expired?"O prazo terminou. Estamos consultando sua jornada.":"Etapa concluída."}/>
</>}
  {readerOpened&&<div className="journey-reading-bar">
   <button type="button" className="secondary-cta journey-reading-back" aria-label="Voltar à jornada" onClick={()=>setReaderOpened(false)}><ArrowLeft size={18} aria-hidden="true"/> <span>Voltar à jornada</span></button>
   {timing&&<JourneyTimer timing={timing} compact/>}
  </div>}
  {readerOpened&&expired&&<p role="status">O prazo terminou. Estamos consultando sua jornada.</p>}
  {readerOpened&&error&&<p role="alert" className="feedback-message">{error}</p>}
  {readerOpened&&!game&&<div id="journey-current-reading" className="v2-start" aria-label="Iniciar Jornada V2">
   <h2><BookOpen size={23}/> {historicalSoloEnabled?"Começar a Jornada Histórica":"Começar em Gênesis"}</h2>
   <p>O plano contém {selectedPlan} etapas e os 1.189 capítulos da Bíblia. A primeira etapa só começa quando você clicar em ativar.</p>
   <p className="muted">Se você possui uma tentativa anterior em andamento, ela será encerrada e arquivada. Seu recorde e suas conquistas permanecem no histórico, sem transferir XP à nova sequência.</p>
   <label className="v2-consent"><input type="checkbox" checked={accept} onChange={e=>setAccept(e.target.checked)}/> Entendo que esta tentativa começa no Dia 1. Se houver uma tentativa anterior, ela fica arquivada com seu XP e histórico.</label>
   <button className="primary-cta" disabled={!accept||busy} type="button" onClick={begin}>COMEÇAR NOVA JORNADA</button>
  </div>}
  {readerOpened&&game?.status==="failed"&&<div id="journey-current-reading" className="v2-start" role="status">
   <h2>Essa tentativa terminou.</h2>
   <p>O relógio e as vidas se esgotaram. O seu recorde continua guardado como uma marca a superar.</p>
   <button type="button" className="primary-cta" disabled={busy} onClick={restart}><RotateCcw size={18}/> RECOMEÇAR EM GÊNESIS 1</button>
  </div>}
  {game?.status==="completed"&&<div id="journey-current-reading" className="v2-start" role="status">
   <h2><Crown size={27}/> Bíblia completa!</h2>
   <p>Você concluiu todas as etapas e leu os 1.189 capítulos. O próximo ciclo começará no Dia 1. Seu XP acumulado e sua conquista continuam no Perfil.</p>
   {game.cycle_award&&<p><strong>Coroa {game.cycle_award.cycle_number}</strong> · bônus +{game.cycle_award.bonus_xp.toLocaleString("pt-BR")} XP{game.cycle_award.perfect_constancy?" · Constância perfeita":""}</p>}
   <button type="button" className="primary-cta" disabled={busy} onClick={restart}><RotateCcw size={18}/> INICIAR PRÓXIMA BÍBLIA</button>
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
      disabled={busy||checkedSet.has(ch.chapter_id)||(historic&&ch.chapter_id!==chapters.find(c=>!checkedSet.has(c.chapter_id))?.chapter_id)}
      onClick={()=>setSelected(ch.chapter_id)}>
      {checkedSet.has(ch.chapter_id)?<CheckCircle2 size={18}/>:<BookOpen size={18}/>}
      {chapterName(ch.chapter_id)}
     </button>)}
    </div></details>
    {!stageFinished&&!expired&&selected&&!checkedSet.has(selected)&&
     <div className="v2-reading" key={selected}>
      <BibleReader journeyMode chapterId={selected} onVideo={onVideo} onOpen={beginSelectedChapter} busy={busy} onConfirm={read}/>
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
