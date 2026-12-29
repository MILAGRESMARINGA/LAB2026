import {ChurchJourney} from "./components/ChurchJourney";
import {readingCommunity} from "./features/reading-community";
import {hasCupInvite} from "./features/cup";
import {StudyLibrary} from "./components/StudyLibrary";
import {DailyJourneyStudy} from "./components/FirstWeekStudies";
import {historicalPlan,historicalChapters} from "./domain/historical-plan";
import {createNextGamePlan} from "./domain/game-plan-next";
import {journeyFlameSignal} from "./domain/flame-presentation";
import {AnimatedFlame} from "./components/AnimatedFlame";
import {CLOCK_RULES} from "./domain/journey-clock-next";
import './components/journey-viewport.css';
import {PanoramaScope} from "./components/panorama-scope";
import {videoKeyFromUrl} from "./domain/bibleproject-embeds";
import {MainNavigation,type NavigationTab} from "./components/MainNavigation";
import {HelpCenter} from "./components/HelpCenter";
import {SupportChat} from "./components/SupportChat";
import {useCallback,useEffect,useMemo,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Award,BookOpen,CalendarDays,CheckCircle2,Compass,Flame,BookMarked,LogIn,Play,Target,Trophy,Crown,Users,UserRound,Video} from "lucide-react";
import {createGamePlan,GAME_DAYS,verifyGamePlan} from "./domain/game-plan";
import {categoryOfBook,getBibleProjectVideos,getBibleProjectVideoForChapter} from "./domain/studies";
import {CANON,totalChapters} from "./domain/canon";
import {supabase} from "./lib/supabase";
import type {VerifiedUser} from "./lib/verified-auth";
import {signOut,updateAccountPassword} from "./features/auth";
import {loadGameState,loadGameScorecard,beginGameChapter,confirmGameChapter,saveGameProfile,startNewGameCycle,type LabGameState,type LabScorecard} from "./features/lab-game";
import {BibleReader} from "./components/BibleReader";
import {BibleLibrary} from "./components/BibleLibrary";
import {ReaderPerformancePanel} from "./components/ReadingPerformance";
import {GroupReadingAlerts} from "./components/GroupReaders";
import {savedCohortTarget,saveCohortTarget,type CohortTarget} from "./features/cohort-invite-target";
import {ReadingRankings,ReadingGroups,ReadingInvite} from "./components/ReadingGroups";
import {InstallApp,NetworkStatus} from "./components/InstallApp";
import {BibleProjectPlayer} from "./components/BibleProjectPlayer";
import type {BibleProjectResource} from "./domain/bibleproject";
import {ClassicJourney} from "./components/ClassicJourney";
import {ChallengeJourney} from "./components/ChallengeJourney";
import {JourneyV2Panel} from "./components/JourneyV2Panel";
import {syncJourneyV2,loadLatestJourneyV2,historicalSoloEnabled,type JourneyV2State} from "./features/journey-v2";
import {ProfileSettings} from "./components/ProfileSettings";
import {DailyInAppPopup} from "./components/DailyInAppPopup";
import {ProfilePage} from "./components/ProfilePage";
import {earnedTalentMilestones} from "./domain/journey-rewards";
import {chooseJourneyVersion} from "./domain/journey-version";
import {PublicRanking} from "./components/PublicRanking";
type Tab="today"|NavigationTab;

const plan=createGamePlan();
const validPlan=verifyGamePlan(plan);
const v2FeatureEnabled=historicalSoloEnabled||import.meta.env.VITE_LAB_V2_READY==="true";
const describeError=(e:unknown)=>e instanceof Error?e.message:"Não foi possível concluir a operação.";
type AppContentProps={
 tab:Tab;
 simulation:boolean;
 setTab:(tab:Tab)=>void;
 user:VerifiedUser;
 setUser:(user:VerifiedUser|null)=>void;
 theme:"day"|"night";
 themeControl:ReactNode;
 passwordRecoveryMode:boolean;
 setPasswordRecoveryMode:(active:boolean)=>void;
};
export default function SignedInApp({tab,simulation,setTab,user,setUser,theme,themeControl,passwordRecoveryMode,setPasswordRecoveryMode}:AppContentProps){
 const [accountXP,setAccountXP]=useState<{userId:string;value:number}>();
 const [variantDecision,setVariantDecision]=useState<{userId:string;mode:"v1"|"v2"}|null>(null);
 const journeyVariant: "loading"|"v1"|"v2" = !v2FeatureEnabled?"v1":user&&variantDecision?.userId===user.id?variantDecision.mode:"loading";
 const v2Enabled=v2FeatureEnabled&&journeyVariant==="v2";
 const [game,setGame]=useState<LabGameState|null>(null);
 const [scorecard,setScorecard]=useState<LabScorecard|null>(null);
 const [v2Game,setV2Game]=useState<JourneyV2State|null>(null);
 const [v2Epoch,setV2Epoch]=useState(0);
 const handleV2State=useCallback((next:JourneyV2State|null)=>setV2Game(next),[]);
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [newPassword,setNewPassword]=useState("");
 const [recoveryNotice,setRecoveryNotice]=useState("");
 const [lessonOpen,setLessonOpen]=useState(false);
 const [activeVideo,setActiveVideo]=useState<{resource:BibleProjectResource;book:string}|null>(null);
 const [videoCredit,setVideoCredit]=useState({key:"",scope:""});
 // undefined = legacy V1, null = no scoring until the authoritative run is active.
 const videoRunId=journeyVariant==="loading"?null:v2Enabled?(v2Game?.status==="active"?v2Game.run_id:null):undefined;
 const videoScope=videoRunId===null?"":videoRunId??"v1";
 const openVideo=(resource:BibleProjectResource,book:string)=>setActiveVideo({resource,book});
 const [lastConfirmed,setLastConfirmed]=useState<{book:string;chapter:number}|null>(null);
 const [showPerformance,setShowPerformance]=useState(false);
 const [profileName,setProfileName]=useState(""),[optIn,setOptIn]=useState(false);
 const [displayName,setDisplayName]=useState("Leitor LAB");
 const [communityRevision,refreshCommunity]=useState(0);
 const [joinedGroup,setJoinedGroup]=useState(false);
 const [studyDay,setStudyDay]=useState<number|null>(null);
 const [studyProgressStatus,setStudyProgressStatus]=useState<"loading"|"ready"|"error">("loading");
 const [showStages,setShowStages]=useState(28);
 const refreshScorecard=useCallback(async()=>{try{setScorecard(await loadGameScorecard())}catch(e){setMessage(describeError(e))}},[]);
 const refreshGame=useCallback(async()=>{if(v2Enabled||journeyVariant==="loading")return;setLoading(true);try{const state=await loadGameState();setGame(state);setProfileName(state.display_name||"Leitor LAB");setDisplayName(state.display_name||"Leitor LAB");setOptIn(Boolean(state.leaderboard_opt_in));setMessage("")}catch(e){setMessage(describeError(e))}finally{setLoading(false)}},[v2Enabled,journeyVariant]);
 useEffect(()=>{
  if(!user||!v2FeatureEnabled||passwordRecoveryMode){setVariantDecision(null);return}
  let active=true;
  const userId=user.id;
  void Promise.all([
   supabase!.from("lab_game_runs").select("id").eq("user_id",userId).limit(1),
   supabase!.from("lab_v2_runs").select("id").eq("user_id",userId).limit(1),
   historicalSoloEnabled?supabase!.rpc("lab_historical_solo_available"):Promise.resolve({data:false,error:null})
  ]).then(([legacy,v2,historical])=>{
   if(!active)return;
   setVariantDecision({userId,mode:chooseJourneyVersion({
    featureEnabled:historical.data===true||import.meta.env.VITE_LAB_V2_READY==="true"||Boolean(v2.data?.length),
    hasLegacyRun:historical.data!==true&&Boolean(legacy.data?.length),
    hasV2Run:Boolean(v2.data?.length),
    lookupFailed:Boolean(legacy.error||v2.error)
   })});
  }).catch(()=>{if(active)setVariantDecision({userId,mode:"v1"})});
  return()=>{active=false};
 },[user?.id,passwordRecoveryMode]);
 useEffect(()=>{if(!user){setGame(null);setScorecard(null);setV2Game(null);return}if(passwordRecoveryMode||journeyVariant==="loading")return;
  if(v2Enabled){
   let active=true;
   void Promise.resolve(supabase!.from("lab_game_stats").select("display_name,leaderboard_opt_in")
    .eq("user_id",user.id).maybeSingle()).then(({data})=>{
     if(active){setProfileName(data?.display_name??"Leitor LAB");setDisplayName(data?.display_name??"Leitor LAB");setOptIn(Boolean(data?.leaderboard_opt_in))}}).catch(()=>undefined);
   return()=>{active=false};
  }
  void refreshGame();void refreshScorecard();
 },[user?.id,refreshGame,refreshScorecard,passwordRecoveryMode,journeyVariant]);
 useEffect(()=>{
  if(!v2Enabled||passwordRecoveryMode||(tab!=="studies"&&tab!=="profile"&&tab!=="bible"))return;
  let active=true;
  const loadingForStudies=tab==="studies";
  if(loadingForStudies)setStudyProgressStatus("loading");
  void loadLatestJourneyV2().then(next=>{
   if(active){
    setV2Game(next);
    if(loadingForStudies)setStudyProgressStatus("ready");
   }
  }).catch(()=>{if(active&&loadingForStudies)setStudyProgressStatus("error")});
  return()=>{active=false};
 },[tab,v2Enabled,user.id,passwordRecoveryMode]);
  const stage=game?plan[Math.max(0,Math.min(GAME_DAYS-1,game.day-1))]:plan[0];
 const completedIds=new Set(game?.checked??[]);
 const nextChapter=stage.chapters.find(ch=>!completedIds.has(ch.id));
 const nextVideo=nextChapter?getBibleProjectVideoForChapter(nextChapter.book,nextChapter.chapter):undefined;
 const bookJustFinished=lastConfirmed!==null&&CANON.some(([book,total])=>book===lastConfirmed.book&&total===lastConfirmed.chapter);
 const stageDone=Boolean(game)&&!nextChapter;
 const stageProgress=stage.chapters.length?Math.round(completedIds.size/stage.chapters.length*100):0;
 const activeDays=v2Enabled?(v2Game?.completed_stages??0):(game?.completed_days??0);
 const flame=journeyFlameSignal({
  days:activeDays,monthlyLives:CLOCK_RULES.monthlyLives,
  completed:v2Enabled?v2Game?.status==="completed":game?.finished,
  failed:v2Enabled&&v2Game?.status==="failed",
  lives:v2Enabled?v2Game?.remaining_lives_this_month:undefined,
  studies:v2Enabled?v2Game?.studies_this_run:undefined,
  stageCompleted:v2Enabled?Boolean(v2Game?.completed_at):stageDone,
  serverAt:v2Enabled?v2Game?.server_at:game?.server_at,
  deadlineAt:v2Enabled?v2Game?.normal_deadline_at:game?.day_ends_at
 });
 const runXP=v2Enabled?(v2Game?.run_xp??0):(scorecard?.total_xp??game?.total_xp??0);
 const totalXP=!simulation&&accountXP?.userId===user.id?accountXP.value:runXP;
 useEffect(()=>{
  if(!supabase||simulation||passwordRecoveryMode)return;
  const client=supabase;
  let live=true,request=0;
  const refresh=async()=>{
   const ticket=++request;
   try{
    let result=await client.rpc("lab_my_account_xp");
    // Older deployments do not expose the canonical endpoint yet. Do not
    // mask authorization or network failures with a different calculation.
    if(result.error&&["PGRST202","42883"].includes(result.error.code)){
     result=await client.rpc("lab_my_journey_xp");
    }
    const value=result.data?.total_xp;
    if(live&&ticket===request&&!result.error&&Number.isSafeInteger(value)&&value>=0){
     setAccountXP({userId:user.id,value});
    }
   }catch{/* Keep the last valid balance during transient network failures. */}
  };
  void refresh();
  window.addEventListener("focus",refresh);
  window.addEventListener("labgame:account-xp-changed",refresh);
  return()=>{live=false;window.removeEventListener("focus",refresh);window.removeEventListener("labgame:account-xp-changed",refresh)};
 },[user.id,runXP,tab,simulation,passwordRecoveryMode,scorecard,v2Game]);
 const bestDays=v2Enabled?(v2Game?.best_completed_stages??0):(game?.best_days??0);
 const talentMilestones=earnedTalentMilestones(bestDays);
 const rankLevel=bestDays>=365?"Guardião da Palavra":bestDays>=100?"Peregrino":bestDays>=30?"Constante":bestDays>=7?"Semeador":"Iniciante";
 const changePassword=async()=>{setBusy(true);setRecoveryNotice("");try{
  await updateAccountPassword(newPassword);
  setPasswordRecoveryMode(false);setNewPassword("");
  window.history.replaceState(null,"",window.location.pathname);
  setMessage("Sua senha foi atualizada.");
 }catch(e){setRecoveryNotice(describeError(e))}finally{setBusy(false)}};
 const confirm=async()=>{if(!nextChapter||!user||busy)return;setBusy(true);setMessage("");try{const chapter=nextChapter;const updated=await confirmGameChapter(chapter.id);setGame(updated);setLastConfirmed({book:chapter.book,chapter:chapter.chapter});void refreshScorecard()}catch(e){setMessage(describeError(e));void refreshGame()}finally{setBusy(false)}};
 const restartChallenge=async()=>{if(!user||busy)return;setBusy(true);setMessage("");try{const next=await startNewGameCycle();setGame(next);setLessonOpen(false);setLastConfirmed(null);void refreshScorecard()}catch(e){setMessage(describeError(e))}finally{setBusy(false)}};
 const leaveGroup=async(id:string)=>{
  if(!supabase)throw Error("Conecte-se para abrir seus grupos.");
  const {data,error}=await supabase.from("reading_group_members").delete().eq("group_id",id).eq("user_id",user.id).select("group_id");
  if(error)throw error;
  if(!data?.length)throw Error("Não foi possível sair deste grupo. Atualize a página e tente novamente.");
 };

 const saveProfile=async()=>{setBusy(true);setMessage("");try{await saveGameProfile(profileName,optIn);setDisplayName(profileName.trim());if(!v2Enabled)await refreshGame();setMessage("Preferências atualizadas.")}catch(e){setMessage(describeError(e))}finally{setBusy(false)}};
 const logout=async()=>{
  if(busy)return;
  setBusy(true);setMessage("");
  try{
   await signOut();
   // Remove all account-specific UI state, including any previously revealed GC invite.
   setUser(null);setGame(null);setV2Game(null);setScorecard(null);
   setActiveVideo(null);setLessonOpen(false);setLastConfirmed(null);
   setProfileName("");setDisplayName("Leitor LAB");setOptIn(false);setPasswordRecoveryMode(false);
   setTab("profile");
   setMessage("Você saiu da conta neste dispositivo. Entre com outra conta quando quiser.");
  }catch(e){
   setMessage("Não foi possível sair da conta: "+describeError(e));
  }finally{setBusy(false)}
 };

 const goTab=(next:Tab)=>{setShowPerformance(false);setStudyDay(null);setMessage("");setLessonOpen(false);setLastConfirmed(null);setTab(next);window.scrollTo(0,0);if(next==="journey"&&user&&!v2Enabled)void refreshGame()};
 const studyPlanLength=v2Game?.plan_length??365;
 const historicalStudy=v2Game?.plan_key==="historica-2027-v1"||!v2Game&&historicalSoloEnabled;
 const studyPlan=useMemo(()=>v2Enabled?(historicalStudy?historicalPlan.map(d=>({day:d.day,old:d.old,psalms:d.poetry,newTestament:d.newTestament,chapters:historicalChapters(d)})):createNextGamePlan(studyPlanLength).stages):plan,[v2Enabled,studyPlanLength,historicalStudy]);
 const openDailyStudy=(day:number)=>{goTab("studies");setStudyDay(day)};

 const [openingGroup,setOpeningGroup]=useState<string>();
 const [cohortTargetState,setCohortTarget]=useState(()=>({userId:user.id,target:savedCohortTarget(user.id)}));
 const cohortTarget=cohortTargetState.userId===user.id?cohortTargetState.target:undefined;
 useEffect(()=>{setCohortTarget({userId:user.id,target:savedCohortTarget(user.id)})},[user.id]);
 const changeCohortTarget=(target?:CohortTarget)=>{saveCohortTarget(user.id,target);setCohortTarget({userId:user.id,target})};
 const [intro,setIntro]=useState<"ask"|"church">();
 const finishChurchIntro=(next:Tab)=>{
  setIntro(undefined);goTab(next);
  void readingCommunity("registry_dismiss_intro").catch(()=>undefined);
 };
 useEffect(()=>{let live=true;setIntro(undefined);
  const linked=hasCupInvite();
  void readingCommunity<boolean>("registry_intro").then(async show=>{
   if(!live||!show)return;
   if(linked)await readingCommunity("registry_dismiss_intro");else setIntro("ask");
  }).catch(()=>undefined);return()=>{live=false};
 },[user.id]);
 if(!passwordRecoveryMode&&intro)return <div data-theme={theme} className="game-app"><main className="game-content">
 {intro==="ask"?<section className="cup community-card"><h1>Você frequenta ou é membro de uma igreja?</h1><div className="community-actions">
 <button className="cup-primary" onClick={()=>setIntro("church")}>Sim</button>
 <button type="button" onClick={()=>finishChurchIntro("journey")}>Continuar sem vincular</button></div></section>
 :<ChurchJourney initialName={displayName==="Leitor LAB"?"":displayName} onChanged={()=>refreshCommunity(n=>n+1)}
   onClose={()=>setIntro("ask")} onSkip={()=>finishChurchIntro("journey")} onSupport={()=>finishChurchIntro("support")}/> }</main></div>;
 if(passwordRecoveryMode&&user)return <div className="password-recovery-mask">
   <form className="password-recovery-modal" aria-label="Criar nova senha" onSubmit={e=>{e.preventDefault();void changePassword()}}>
    <span className="eyebrow">SEGURANÇA DA CONTA</span>
    <h2>Crie uma nova senha</h2>
    <p>Seu link de recuperação foi reconhecido. Defina uma nova senha para continuar sua jornada.</p>
    <label htmlFor="lab-new-password">Nova senha (mínimo de 8 caracteres)</label>
    <input id="lab-new-password" type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/>
    <button type="submit" className="primary-cta" disabled={busy||newPassword.length<8}>ATUALIZAR SENHA</button>
    {recoveryNotice&&<p role="alert" className="feedback-message">{recoveryNotice}</p>}
   </form>
  </div>;
 return <div data-theme={theme} className={`game-app${user&&(tab==="journey"||tab==="today")?" is-journey-screen":""}`}>
  <header className="game-header"><div className="brandmark"><span className="brand-symbol"><Flame size={23}/></span><div><strong>LAB<span>GAME</span></strong><small>LEITURA ANUAL DA BÍBLIA</small></div></div><div className="header-status"><div className="journey-header-metrics">{(tab==="journey"||tab==="today")&&!lessonOpen&&<AnimatedFlame days={activeDays} lifeRatio={flame.warmth} note={flame.note}/>}<span className="xp-counter" title="Pontos validados no servidor"><Award size={18}/>{totalXP.toLocaleString("pt-BR")} XP</span><span className="talents-counter" title="Marcos semanais da melhor sequência de leitura"><Trophy size={17}/>{talentMilestones} Talentos</span></div>{themeControl}</div></header>
  <NetworkStatus/>
  <DailyInAppPopup userId={user?.id??null}
   day={v2Enabled?(v2Game?.status==="active"?v2Game.stage:null):(game?.day??null)}
   today={v2Enabled?(v2Game?.run_id&&v2Game.stage?`${v2Game.run_id}:${v2Game.stage}`:null):(game?.today??null)}
   readingComplete={v2Enabled?Boolean(v2Game?.completed_at):Boolean(game?.finished||stageDone)}
   visibleOnJourney={tab==="journey"&&!lessonOpen}
   normalDeadlineAt={v2Enabled?(v2Game?.normal_deadline_at??null):null}
   graceDeadlineAt={v2Enabled?(v2Game?.grace_deadline_at??null):null}
   serverAt={v2Enabled?(v2Game?.server_at??null):null}
   onRead={()=>{if(v2Enabled){setTab("journey")}else{setTab("today");setLessonOpen(true);setLastConfirmed(null)}}}/>
  <PanoramaScope.Provider value={user&&videoScope?{userId:user.id,runId:videoRunId??null,completed:videoCredit.scope===videoScope?videoCredit.key:""}:null}>
  <main className="game-content">
   {user&&<GroupReadingAlerts userId={user.id} onRead={()=>goTab("journey")}/>}
   <ReadingInvite key={user.id} onTarget={target=>{changeCohortTarget(target);goTab("groups")}} onJoin={()=>{setJoinedGroup(true);refreshCommunity(n=>n+1);goTab("groups")}}/>
   {tab==="today"&&user&&game&&lessonOpen?<section className="lesson-screen game-panel"><div className="lesson-head"><button type="button" className="lesson-back" aria-label="Sair da leitura" onClick={()=>{setLessonOpen(false);setLastConfirmed(null);setTab("journey")}}><ArrowLeft size={23}/></button><div className="lesson-screen-progress"><div style={{width:String(stageProgress)+"%"}}/></div></div>{lastConfirmed?<div className="lesson-feedback"><div className="victory-icon"><CheckCircle2 size={47}/></div><span className="eyebrow">LEITURA REGISTRADA</span><h1>Excelente!</h1><p>Você confirmou {lastConfirmed.book} {lastConfirmed.chapter} e recebeu <strong>+10 XP</strong>.</p>{game?.finished&&scorecard?.cycle_awards?.filter(award=>award.run_id===game.run_id).map(award=><div className="lab-cycle-victory" role="status" key={award.run_id}><Crown size={30}/><div><strong>Coroa {award.cycle_number} conquistada!</strong><p>Bíblia completa · bônus confirmado de +{award.bonus_xp.toLocaleString("pt-BR")} XP</p></div></div>)}{bookJustFinished&&<div className="finished-book-panel"><h2>Livro concluído!</h2><p>Quer conhecer o panorama completo de {lastConfirmed.book}? Este recurso é opcional e não altera seu XP.</p><div className="finished-book-links">{getBibleProjectVideos(lastConfirmed.book).map(resource=><button type="button" key={resource.url} onClick={()=>openVideo(resource,lastConfirmed.book)}><Video size={17}/><span>{resource.title}</span><Video size={14}/></button>)}</div></div>}{game.completed_days>=stage.day&&<button type="button" className="secondary-cta" onClick={()=>openDailyStudy(stage.day)}>Pão Diário · Dia {stage.day}</button>}<button type="button" className="primary-cta" onClick={()=>{setLastConfirmed(null);if(!nextChapter){setLessonOpen(false);setTab("journey")}}}>{nextChapter?"PRÓXIMO CAPÍTULO":"CONCLUIR ETAPA"} <ArrowRight size={18}/></button></div>:nextChapter?<div className="lesson-reading"><BibleReader journeyMode key={nextChapter.id} chapterId={nextChapter.id} onVideo={openVideo} onOpen={beginGameChapter} onConfirm={()=>void confirm()} busy={busy}/></div>:<div className="lesson-feedback"><Trophy size={50}/><h1>Dia conquistado!</h1><p>Seu próximo desafio será liberado amanhã.</p><button className="primary-cta" onClick={()=>{setLessonOpen(false);setTab("journey")}}>VOLTAR À JORNADA</button></div>}{message&&<p role="status" className="feedback-message">{message}</p>}</section>:(tab==="journey"||tab==="today")&&<div className="today-layout">
    {journeyVariant==="loading"?<section className="game-panel"><p role="status" className="muted">Verificando a versão da sua Jornada...</p></section>:v2Enabled?<JourneyV2Panel onStudyUnlocked={openDailyStudy} key={user.id+"-"+v2Epoch} userId={user.id} onVideo={openVideo} onState={handleV2State}/>:game?<ChallengeJourney onStageBoundary={refreshGame} onStudyUnlocked={openDailyStudy} onVideo={openVideo} plan={plan} game={game} totalXP={totalXP} onUpgrade={v2FeatureEnabled?()=>setVariantDecision({userId:user.id,mode:"v2"}):undefined} onStart={()=>{setLastConfirmed(null);setTab("today");setLessonOpen(true)}} onRestart={()=>void restartChallenge()} onExploreBible={()=>goTab("bible")}/>:<section className="game-panel"><p className="muted" role="status">{loading?"Carregando seu desafio...":message||"Aguardando a sincronização da leitura."}</p></section>}{message&&game&&<p role="status" className="feedback-message">{message}</p>}
   </div>}
   {(tab==="help"||tab==="support")&&<>
    <div className="profile-section-toolbar">
     <button type="button" onClick={()=>goTab("profile")}><ArrowLeft size={20} aria-hidden="true"/> Perfil</button>
    </div>
    {tab==="help"?<HelpCenter mode={v2Enabled?"v2":"legacy"} onNavigate={goTab} onUpgrade={user&&v2FeatureEnabled&&!v2Enabled?()=>{setVariantDecision({userId:user.id,mode:"v2"});goTab("journey")}:undefined}/>:<section className="game-panel" aria-labelledby="profile-support-title">
     <h1 id="profile-support-title">Suporte</h1>
     <SupportChat userId={user.id}/>
    </section>}
   </>}
   {tab==="bible"&&<BibleLibrary key={user?.id??"public"} signedIn={Boolean(user)} onVideo={openVideo}/>}
   {tab==="studies"&&<section className="game-panel daily-studies-panel">
    <header><h1>Estudos</h1></header>
    {journeyVariant==="loading"||(v2Enabled&&!v2Game&&studyProgressStatus==="loading")||(!v2Enabled&&loading&&!game)
     ?<p role="status">Consultando seu progresso…</p>
     :v2Enabled&&!v2Game&&studyProgressStatus==="error"?<p role="alert">Não foi possível consultar as leituras confirmadas. Volte à Jornada e tente novamente.</p>
     :<DailyJourneyStudy key={(v2Enabled?v2Game?.run_id:game?.run_id)+"-"+studyDay} plan={studyPlan} completedDays={activeDays}
       initialDay={studyDay} includePublished={v2Enabled} historical={historicalStudy} onRead={()=>goTab("journey")}
       studyRunId={v2Enabled&&v2Game?.status==="active"?v2Game.run_id:undefined}
       onStudyAward={()=>{if(v2Game)void syncJourneyV2(v2Game.run_id).then(setV2Game).catch(e=>setMessage(describeError(e)))}}/>}
    <StudyLibrary key={v2Game?.run_id??"classic"} completedDays={activeDays} v2Game={v2Enabled&&!historicalStudy?v2Game:null} onVideo={openVideo}
     onReward={async()=>{if(v2Game)setV2Game(await syncJourneyV2(v2Game.run_id))}}/>
   </section>}
   {tab==="ranking"&&<section className="game-panel ranking-panel" aria-label="Ranking">
    {simulation?<PublicRanking/>:<ReadingRankings key={communityRevision} onGroups={()=>goTab("groups")}/>}
   </section>}
   {tab==="groups"&&<section className="group-tab-content">
    <ReadingGroups cohortTarget={cohortTarget} onTargetHandled={()=>changeCohortTarget()} openingGroup={openingGroup} onOpened={()=>setOpeningGroup(undefined)} revision={communityRevision} joined={joinedGroup} onChanged={()=>refreshCommunity(n=>n+1)}
     onRead={()=>goTab("journey")} onLeave={leaveGroup}/>
   </section>}
   {tab==="profile"&&showPerformance&&<section className="game-panel"><ReaderPerformancePanel onBack={()=>setShowPerformance(false)}/></section>}
   {tab==="profile"&&!showPerformance&&<ProfilePage
    displayName={displayName} email={user.email} level={rankLevel} activeDays={activeDays} bestDays={bestDays} totalXP={totalXP}
    onPerformance={()=>setShowPerformance(true)}
    scoreDetails={v2Enabled?<section className="personal-scorecard" aria-label="Pontuação da tentativa">
     <h3>{v2Game?.run_xp??0} XP nesta sequência</h3>
     {v2Game&&<div className="scorecard-breakdown">
      <div><Video size={20}/><strong>{v2Game.video_xp??0}</strong><span>XP de panoramas</span></div>
      <div><BookMarked size={20}/><strong>{v2Game.study_xp??0}</strong><span>XP de estudos</span><small>{v2Game.studies_this_run??0} estudos confirmados nesta tentativa</small></div>
     </div>}
     <p className="muted">Uma nova tentativa começa no Dia 1. O XP acumulado e as conquistas anteriores ficam no Perfil.</p>
    </section>:<section className="personal-scorecard" aria-label="Pontuação individual detalhada">
 <div className="scorecard-breakdown">
  <div><BookOpen size={20}/><strong>{scorecard?.reading_xp??0}</strong><span>XP de leitura</span><small>{scorecard?.chapters_confirmed??0} capítulos × 10 XP</small></div>
  <div><Video size={20}/><strong>{scorecard?.video_xp??0}</strong><span>XP extra por vídeo</span><small>{scorecard?.panoramas_confirmed??0} panoramas × 5 XP</small></div>
  {scorecard?.cycle_bonus_xp!==undefined&&<div><Crown size={20}/><strong>{scorecard.cycle_bonus_xp.toLocaleString("pt-BR")}</strong><span>Bônus anuais</span><small>{scorecard.completed_cycles??0} ciclo(s) premiado(s)</small></div>}
  <div><Trophy size={20}/><strong>{totalXP.toLocaleString("pt-BR")}</strong><span>XP acumulado</span><small>Leitura + vídeos + bônus confirmados</small></div>
 </div>
 <p className="small-caption">Seu recorde é de {bestDays} dias consecutivos. Uma falha reinicia a tentativa, mas mantém o recorde e o XP acumulado. Os vídeos não substituem os capítulos da leitura.</p>
 {scorecard&&!scorecard.balanced&&<p role="alert" className="feedback-message">A pontuação registrada diverge do histórico. O total acima foi recalculado a partir das atividades confirmadas.</p>}
  {scorecard?.cycle_awards&&scorecard.cycle_awards.length>0&&<div className="lab-cycle-awards" aria-label="Histórico de coroas de leitura anual">
   <h3><Crown size={21}/> Minhas coroas da jornada</h3>
   <p className="muted">Cada coroa confirma uma leitura integral do cânon protestante, registrada pelo servidor.</p>
   <div className="lab-cycle-awards-list">{scorecard.cycle_awards.map(award=><div className="lab-cycle-award" key={award.run_id}>
    <span className="lab-cycle-award-icon"><Crown size={22}/></span>
    <div><strong>Coroa {award.cycle_number} · Bíblia completa</strong><small>{new Date(award.awarded_at).toLocaleDateString("pt-BR")}</small></div>
    <b>+{award.bonus_xp.toLocaleString("pt-BR")} XP</b>
   </div>)}</div>
  </div>}
 </section>}
    classicJourney={journeyVariant==="v1"&&game?<ClassicJourney plan={plan} game={game} totalXP={totalXP}
     onStart={()=>{setLastConfirmed(null);setTab("today");setLessonOpen(true)}}
     onRestart={()=>void restartChallenge()} onExploreBible={()=>goTab("bible")}/>
     :v2Enabled?<p className="muted">{v2Game?.completed_bibles_historical??0} leitura(s) integral(is) da Bíblia no histórico.</p>
     :<p className="muted">Carregando a trilha…</p>}
    account={<>
     <ProfileSettings accountEmail={user.email} onEmailChanged={email=>setUser({...user,email})}
      identity={<form className="profile-form" onSubmit={e=>{e.preventDefault();void saveProfile()}}>
       <h2>Identidade no GC</h2>
       <label htmlFor="display-name">Nome exibido</label>
       <input id="display-name" value={profileName} minLength={2} maxLength={60} required
        onChange={e=>setProfileName(e.target.value)} autoComplete="nickname"/>
       <label className="toggle-rank"><input type="checkbox" checked={optIn} onChange={e=>setOptIn(e.target.checked)}/>
        Quero aparecer nos rankings privados dos meus GCs.
       </label>
       <button className="secondary-cta" disabled={busy} type="submit">Salvar</button>
       {message&&<p role="status" className="feedback-message">{message}</p>}
      </form>}
      signOutPending={busy} onSignOut={()=>void logout()} onHelp={()=>goTab("help")} onSupport={()=>goTab("support")}
      onReset={async()=>{
       setVideoCredit({key:"",scope:""});
       if(v2Enabled){setV2Game(null);setV2Epoch(n=>n+1)}else{await refreshGame();await refreshScorecard()}
       setLessonOpen(false);setLastConfirmed(null);setTab("journey");
      }}
      onDeleted={()=>{
       setUser(null);setGame(null);setV2Game(null);setScorecard(null);setLessonOpen(false);setTab("profile");
       setMessage("Conta excluída. Você pode criar uma nova conta quando quiser.");
      }}/>
     <InstallApp/>
    </>}/>}
  </main></PanoramaScope.Provider>
  <MainNavigation activeTab={tab==="today"?"journey":tab} onNavigate={goTab}/>
  {activeVideo&&<BibleProjectPlayer key={activeVideo.resource.url} resource={activeVideo.resource} book={activeVideo.book} signedIn={Boolean(user)} runId={videoRunId} onClose={()=>setActiveVideo(null)} onRecorded={()=>setVideoCredit({scope:videoScope,key:videoKeyFromUrl(activeVideo.resource.url)})} onBonus={total=>{
    if(v2Enabled){if(v2Game)void syncJourneyV2(v2Game.run_id).then(next=>setV2Game(next)).catch(e=>setMessage(describeError(e)))}
    else {setGame(prev=>prev?{...prev,total_xp:total}:prev);void refreshScorecard()}
   }}/>}
  <footer className="game-footer">LABGAME · {CANON.length} livros · {totalChapters.toLocaleString("pt-BR")} capítulos · {validPlan?"Plano íntegro":"Erro no plano"} · <a href="/leitura">Leitura bíblica</a> · <a href="/calendario">Calendário 2027</a> · <a href="/sobre">Sobre</a></footer>
 </div>;
}

