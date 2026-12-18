import {StudyLibrary} from "./components/StudyLibrary";
import {DailyJourneyStudy} from "./components/FirstWeekStudies";
import {createNextGamePlan} from "./domain/game-plan-next";
import {AnimatedFlame} from "./components/AnimatedFlame";
import {CLOCK_RULES} from "./domain/journey-clock-next";
import './components/journey-viewport.css';
import {PanoramaScope} from "./components/panorama-scope";
import {videoKeyFromUrl} from "./domain/bibleproject-embeds";
import {MainNavigation,type NavigationTab} from "./components/MainNavigation";
import {HelpCenter} from "./components/HelpCenter";
import {SupportChat} from "./components/SupportChat";
import {useCallback,useEffect,useMemo,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,ChevronRight,HelpCircle,MessageCircle,Award,BookOpen,CalendarDays,CheckCircle2,Compass,Flame,LockKeyhole,BookMarked,LogIn,LogOut,Play,Target,Trophy,Crown,Users,UserRound,Video} from "lucide-react";
import {createGamePlan,GAME_DAYS,verifyGamePlan} from "./domain/game-plan";
import {categoryOfBook,getBibleProjectVideos,getBibleProjectVideoForChapter} from "./domain/studies";
import {CANON,totalChapters} from "./domain/canon";
import {supabase} from "./lib/supabase";
import type {VerifiedUser} from "./lib/verified-auth";
import {signOut,updateAccountPassword} from "./features/auth";
import {loadGameState,loadGameScorecard,beginGameChapter,confirmGameChapter,decideGameLife,saveGameProfile,startNewGameCycle,type LabGameState,type LabScorecard} from "./features/lab-game";
import {getGroupInvite,joinReadingGroup,listReadingGroups,type ReadingGroup} from "./features/groups";
import {BibleReader} from "./components/BibleReader";
import {BibleLibrary} from "./components/BibleLibrary";
import {GCLeague} from "./components/GCLeague";
import {Cup} from "./components/Cup";
import {CupChurch} from "./components/CupChurch";
import {GroupRankings} from "./components/GroupRankings";
import {GCProfile} from "./components/GCProfile";
import {InstallApp,NetworkStatus} from "./components/InstallApp";
import {BibleProjectPlayer} from "./components/BibleProjectPlayer";
import type {BibleProjectResource} from "./domain/bibleproject";
import {ClassicJourney} from "./components/ClassicJourney";
import {parseJourneyTime,useJourneyNow,useRefreshAtJourneyTime} from "./components/JourneyTimer";
import type {ReadingLifeOffer} from "./domain/journey-rescue";
import {ChallengeJourney} from "./components/ChallengeJourney";
import {JourneyV2Panel} from "./components/JourneyV2Panel";
import {syncJourneyV2,loadLatestJourneyV2,type JourneyV2State} from "./features/journey-v2";
import {ProfileSettings} from "./components/ProfileSettings";
import {DailyInAppPopup} from "./components/DailyInAppPopup";
import {AgentVoiceConsole} from "./components/AgentVoiceConsole";
import {earnedTalentMilestones} from "./domain/journey-rewards";
import {chooseJourneyVersion} from "./domain/journey-version";
import {PublicRanking} from "./components/PublicRanking";
type Tab="today"|NavigationTab;

const plan=createGamePlan();
const validPlan=verifyGamePlan(plan);
const v2FeatureEnabled=import.meta.env.VITE_LAB_V2_READY==="true";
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
 const videoScope=v2Enabled?v2Game?.run_id??"": "v1";
 const openVideo=(resource:BibleProjectResource,book:string)=>setActiveVideo({resource,book});
 const [lastConfirmed,setLastConfirmed]=useState<{book:string;chapter:number;day:number}|null>(null);
 const [profileName,setProfileName]=useState(""),[optIn,setOptIn]=useState(false);
 const [cupManagement,openCommunity]=useState<"create"|"church"|"groups"|null>(null);
 const [groupPage,groupTurn]=useState(0);
 const [groups,setGroups]=useState<ReadingGroup[]>([]);
 const [inviteCode,setInviteCode]=useState("");
 const [groupBusy,setGroupBusy]=useState(false),[groupMessage,setGroupMessage]=useState("");
 const [invites,setInvites]=useState<Record<string,string>>({});
 const [rankingGroup,setRankingGroup]=useState("");
 const [studyDay,setStudyDay]=useState<number|null>(null);
 const [studyProgressStatus,setStudyProgressStatus]=useState<"loading"|"ready"|"error">("loading");
 const [showStages,setShowStages]=useState(28);
 const refreshScorecard=useCallback(async()=>{try{setScorecard(await loadGameScorecard())}catch(e){setMessage(describeError(e))}},[]);
 const refreshGame=useCallback(async()=>{if(v2Enabled||journeyVariant==="loading")return;setLoading(true);try{const state=await loadGameState();setGame(state);setProfileName(state.display_name||"Leitor LAB");setOptIn(Boolean(state.leaderboard_opt_in));setMessage("")}catch(e){setMessage(describeError(e))}finally{setLoading(false)}},[v2Enabled,journeyVariant]);
 useEffect(()=>{
  if(!user||!v2FeatureEnabled||passwordRecoveryMode){setVariantDecision(null);return}
  let active=true;
  const userId=user.id;
  void Promise.all([
   supabase!.from("lab_game_runs").select("id").eq("user_id",userId).limit(1),
   supabase!.from("lab_v2_runs").select("id").eq("user_id",userId).limit(1)
  ]).then(([legacy,v2])=>{
   if(!active)return;
   setVariantDecision({userId,mode:chooseJourneyVersion({
    featureEnabled:v2FeatureEnabled,
    hasLegacyRun:Boolean(legacy.data?.length),
    hasV2Run:Boolean(v2.data?.length),
    lookupFailed:Boolean(legacy.error||v2.error)
   })});
  }).catch(()=>{if(active)setVariantDecision({userId,mode:"v1"})});
  return()=>{active=false};
 },[user?.id,passwordRecoveryMode]);
 useEffect(()=>{if(!user){setGame(null);setScorecard(null);setV2Game(null);setGroups([]);return}if(passwordRecoveryMode||journeyVariant==="loading")return;
  if(v2Enabled){
   let active=true;
   void Promise.resolve(supabase!.from("lab_game_stats").select("display_name,leaderboard_opt_in")
    .eq("user_id",user.id).maybeSingle()).then(({data})=>{
     if(active){setProfileName(data?.display_name??"Leitor LAB");setOptIn(Boolean(data?.leaderboard_opt_in))}}).catch(()=>undefined);
   return()=>{active=false};
  }
  void refreshGame();void refreshScorecard();
 },[user?.id,refreshGame,refreshScorecard,passwordRecoveryMode,journeyVariant]);
 useEffect(()=>{
  if(!user||passwordRecoveryMode||(tab!=="groups"&&tab!=="profile"))return;
  let active=true;
  void listReadingGroups().then(data=>{if(active){setGroups(data);groupTurn(0);setRankingGroup(prev=>data.some(g=>g.id===prev)?prev:data[0]?.id||"")}}).catch(e=>{if(active)setGroupMessage(describeError(e))});
  return()=>{active=false};
 },[tab,user?.id,passwordRecoveryMode]);
 useEffect(()=>{
  if(!v2Enabled||passwordRecoveryMode||!(tab==="studies"||tab==="profile"||tab==="groups"))return;
  let active=true;
  setStudyProgressStatus("loading");
  void loadLatestJourneyV2().then(next=>{
   if(active){setV2Game(next);setStudyProgressStatus("ready")}
  }).catch(()=>{if(active)setStudyProgressStatus("error")});
  return()=>{active=false};
 },[tab,v2Enabled,user.id,passwordRecoveryMode]);
 const legacyNow=useJourneyNow(game?.server_at);
 const legacyReaderDeadline=tab==="today"&&lessonOpen&&!v2Enabled&&!game?.rescue&&game?.status!=="failed"?parseJourneyTime(game?.day_ends_at):null;
 useRefreshAtJourneyTime(legacyReaderDeadline,legacyNow,refreshGame);
 useEffect(()=>{
  if(v2Enabled||journeyVariant==="loading"||passwordRecoveryMode||(tab!=="journey"&&tab!=="today"))return;
  const refreshWhenVisible=()=>{if(document.visibilityState==="visible"&&!busy)void refreshGame()};
  document.addEventListener("visibilitychange",refreshWhenVisible);
  return()=>document.removeEventListener("visibilitychange",refreshWhenVisible);
 },[v2Enabled,journeyVariant,passwordRecoveryMode,tab,busy,refreshGame]);

  const stage=game?plan[Math.max(0,Math.min(GAME_DAYS-1,game.day-1))]:plan[0];
 const completedIds=new Set(game?.checked??[]);
 const nextChapter=stage.chapters.find(ch=>!completedIds.has(ch.id));
 const nextVideo=nextChapter?getBibleProjectVideoForChapter(nextChapter.book,nextChapter.chapter):undefined;
 const bookJustFinished=lastConfirmed!==null&&CANON.some(([book,total])=>book===lastConfirmed.book&&total===lastConfirmed.chapter);
 const stageDone=Boolean(game)&&!nextChapter;
 const stageProgress=stage.chapters.length?Math.round(completedIds.size/stage.chapters.length*100):0;
 const activeDays=v2Enabled?(v2Game?.completed_stages??0):(game?.completed_days??0);
 const journeyFailed=(v2Enabled?v2Game?.status:game?.status)==="failed";
 const competitiveDays=journeyFailed?0:activeDays;
 const totalXP=journeyFailed?0:(v2Enabled?v2Game?.run_xp:game?.total_xp)??0;
 const bestDays=v2Enabled?(v2Game?.best_completed_stages??0):(game?.best_days??0);
 const talentMilestones=earnedTalentMilestones(competitiveDays);
 const rankLevel=competitiveDays>=365?"Guardião da Palavra":competitiveDays>=100?"Peregrino":competitiveDays>=30?"Constante":competitiveDays>=7?"Semeador":"Iniciante";
 const changePassword=async()=>{setBusy(true);setRecoveryNotice("");try{
  await updateAccountPassword(newPassword);
  setPasswordRecoveryMode(false);setNewPassword("");
  window.history.replaceState(null,"",window.location.pathname);
  setMessage("Sua senha foi atualizada.");
 }catch(e){setRecoveryNotice(describeError(e))}finally{setBusy(false)}};
 const confirm=async()=>{
  if(!nextChapter||!user||busy)return;
  setBusy(true);setMessage("");
  try{
   const chapter=nextChapter;
   const updated=await confirmGameChapter(chapter.id);
   setGame(updated);
   if(updated.checked.includes(chapter.id)||updated.completed_days>=stage.day){
    setLastConfirmed({book:chapter.book,chapter:chapter.chapter,day:stage.day});
    void refreshScorecard();
   }else{setLastConfirmed(null);setLessonOpen(false);setTab("journey")}
  }catch(e){setMessage(describeError(e));void refreshGame()}
  finally{setBusy(false)}
 };
 async function decideLegacyLife(offer:ReadingLifeOffer,useLife:boolean){
  if(!game||busy)return;
  setBusy(true);setMessage("");
  try{
   setGame(await decideGameLife(game.run_id,offer,useLife));
   setLessonOpen(false);setLastConfirmed(null);setTab("journey");
   void refreshScorecard();
  }finally{setBusy(false)}
 }
 const restartChallenge=async()=>{if(!user||busy)return;setBusy(true);setMessage("");try{const next=await startNewGameCycle();setGame(next);setLessonOpen(false);setLastConfirmed(null);void refreshScorecard()}catch(e){setMessage(describeError(e))}finally{setBusy(false)}};
  const refreshGroups=async()=>{const data=await listReadingGroups();setGroups(data);if(!rankingGroup&&data[0])setRankingGroup(data[0].id)};
 const joinGroup=async()=>{setGroupBusy(true);setGroupMessage("");try{await joinReadingGroup(inviteCode);setInviteCode("");await refreshGroups();setGroupMessage("Você entrou no grupo.")}catch(e){setGroupMessage(describeError(e))}finally{setGroupBusy(false)}};
 const leaveGroup=async(id:string)=>{if(!window.confirm("Sair deste grupo? Sua pontuação individual permanece; o grupo deixa de contar sua participação a partir da saída."))return;setGroupBusy(true);try{if(!supabase)throw Error("Supabase não configurado");const {data:{user},error:authError}=await supabase.auth.getUser();if(authError||!user)throw Error("Entre na sua conta.");const {error}=await supabase.from("reading_group_members").delete().eq("group_id",id).eq("user_id",user.id);if(error)throw error;await refreshGroups();setRankingGroup("");setGroupMessage("Você saiu do grupo. Sua pontuação individual foi preservada.")}catch(e){setGroupMessage(describeError(e))}finally{setGroupBusy(false)}};
 const viewInvite=async(groupId:string)=>{setGroupBusy(true);try{const token=await getGroupInvite(groupId);setInvites(prev=>({...prev,[groupId]:token}))}catch(e){setGroupMessage(describeError(e))}finally{setGroupBusy(false)}};

 const saveProfile=async()=>{setBusy(true);setMessage("");try{await saveGameProfile(profileName,optIn);if(!v2Enabled)await refreshGame();setMessage("Preferências atualizadas.")}catch(e){setMessage(describeError(e))}finally{setBusy(false)}};
 const logout=async()=>{
  if(busy)return;
  setBusy(true);setMessage("");
  try{
   await signOut();
   // Remove all account-specific UI state, including any previously revealed GC invite.
   setUser(null);setGame(null);setV2Game(null);setScorecard(null);setGroups([]);setInvites({});
   setRankingGroup("");setActiveVideo(null);setLessonOpen(false);setLastConfirmed(null);
   setProfileName("");setOptIn(false);setGroupMessage("");setPasswordRecoveryMode(false);
   setTab("profile");
   setMessage("Você saiu da conta neste dispositivo. Entre com outra conta quando quiser.");
  }catch(e){
   setMessage("Não foi possível sair da conta: "+describeError(e));
  }finally{setBusy(false)}
 };

 const goTab=(next:Tab)=>{setStudyDay(null);openCommunity(null);setMessage("");setLessonOpen(false);setLastConfirmed(null);setTab(next);window.scrollTo(0,0);if(next==="journey"&&user&&!v2Enabled)void refreshGame()};
 const studyPlanLength=v2Game?.plan_length??365;
 const studyPlan=useMemo(()=>v2Enabled?createNextGamePlan(studyPlanLength).stages:plan,[v2Enabled,studyPlanLength]);
 const openDailyStudy=(day:number)=>{goTab("studies");setStudyDay(day)};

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
  <header className="game-header"><div className="brandmark"><span className="brand-symbol"><Flame size={23}/></span><div><strong>LAB<span>GAME</span></strong><small>LEITURA ANUAL DA BÍBLIA</small></div></div><div className="header-status"><AnimatedFlame days={activeDays} showDays ended={v2Enabled&&v2Game?.status==="failed"} lifeRatio={v2Enabled&&v2Game&&v2Game.status!=="completed"?v2Game.remaining_lives_this_month/CLOCK_RULES.monthlyLives:1}/><span className="xp-counter" title="Pontos validados no servidor"><Award size={18}/>{totalXP} XP</span><span className="talents-counter" title="Marcos semanais da melhor sequência de leitura"><Trophy size={17}/>{talentMilestones} Talentos</span>{themeControl}</div></header>
  <NetworkStatus/>
  <DailyInAppPopup userId={user?.id??null}
   day={v2Enabled?(v2Game?.status==="active"?v2Game.stage:null):(game?.day??null)}
   today={v2Enabled?(v2Game?.run_id&&v2Game.stage?`${v2Game.run_id}:${v2Game.stage}`:null):(game?.today??null)}
   readingComplete={v2Enabled?Boolean(v2Game?.completed_at):Boolean(game?.finished||stageDone)}
   visibleOnJourney={tab==="journey"&&!lessonOpen&&!game?.rescue&&!v2Game?.rescue&&!journeyFailed}
   normalDeadlineAt={v2Enabled?(v2Game?.normal_deadline_at??null):null}
   graceDeadlineAt={v2Enabled?(v2Game?.grace_deadline_at??null):null}
   serverAt={v2Enabled?(v2Game?.server_at??null):null}
   onRead={()=>{if(v2Enabled){setTab("journey")}else{setTab("today");setLessonOpen(true);setLastConfirmed(null)}}}/>
  <PanoramaScope.Provider value={user&&videoScope?{userId:user.id,runId:v2Enabled?videoScope:null,completed:videoCredit.scope===videoScope?videoCredit.key:""}:null}>
  <main className="game-content">
   {tab==="today"&&user&&game&&lessonOpen&&!game.rescue&&!journeyFailed?<section className="lesson-screen game-panel"><div className="lesson-head"><button type="button" className="lesson-back" aria-label="Sair da leitura" onClick={()=>{setLessonOpen(false);setLastConfirmed(null);setTab("journey")}}><ArrowLeft size={23}/></button><div className="lesson-screen-progress"><div style={{width:String(stageProgress)+"%"}}/></div>{lastConfirmed&&<AnimatedFlame days={activeDays} readingProgress={stageProgress/100}/>}</div>{lastConfirmed?<div className="lesson-feedback"><div className="victory-icon"><CheckCircle2 size={47}/></div><span className="eyebrow">LEITURA REGISTRADA</span><h1>Excelente!</h1><p>Você confirmou {lastConfirmed.book} {lastConfirmed.chapter} e recebeu <strong>+10 XP</strong>.</p>{game?.finished&&scorecard?.cycle_awards?.filter(award=>award.run_id===game.run_id).map(award=><div className="lab-cycle-victory" role="status" key={award.run_id}><Crown size={30}/><div><strong>Coroa {award.cycle_number} conquistada!</strong><p>Bíblia completa · bônus confirmado de +{award.bonus_xp.toLocaleString("pt-BR")} XP</p></div></div>)}{bookJustFinished&&<div className="finished-book-panel"><h2>Livro concluído!</h2><p>Quer conhecer o panorama completo de {lastConfirmed.book}? Este recurso é opcional e não altera seu XP.</p><div className="finished-book-links">{getBibleProjectVideos(lastConfirmed.book).map(resource=><button type="button" key={resource.url} onClick={()=>openVideo(resource,lastConfirmed.book)}><Video size={17}/><span>{resource.title}</span><Video size={14}/></button>)}</div></div>}{game.completed_days>=lastConfirmed.day&&<button type="button" className="secondary-cta" onClick={()=>openDailyStudy(lastConfirmed.day)}>Pão Diário · Dia {lastConfirmed.day}</button>}<button type="button" className="primary-cta" onClick={()=>{setLastConfirmed(null);if(!nextChapter){setLessonOpen(false);setTab("journey")}}}>{nextChapter?"PRÓXIMO CAPÍTULO":"CONCLUIR ETAPA"} <ArrowRight size={18}/></button></div>:nextChapter?<div className="lesson-reading"><BibleReader journeyMode flameDays={activeDays} flameConfirmed={completedIds.size} flameChapterCount={stage.chapters.length} key={nextChapter.id} chapterId={nextChapter.id} onVideo={openVideo} onOpen={beginGameChapter} onConfirm={()=>void confirm()} busy={busy}/></div>:<div className="lesson-feedback"><Trophy size={50}/><h1>Dia conquistado!</h1><p>Seu próximo desafio será liberado amanhã.</p><button className="primary-cta" onClick={()=>{setLessonOpen(false);setTab("journey")}}>VOLTAR À JORNADA</button></div>}{message&&<p role="status" className="feedback-message">{message}</p>}</section>:(tab==="journey"||tab==="today")&&<div className="today-layout">
    {journeyVariant==="loading"?<section className="game-panel"><p role="status" className="muted">Verificando a versão da sua Jornada...</p></section>:v2Enabled?<JourneyV2Panel onStudyUnlocked={openDailyStudy} key={user.id+"-"+v2Epoch} userId={user.id} onVideo={openVideo} onState={handleV2State}/>:game?<ChallengeJourney onStageBoundary={refreshGame} onLifeDecision={decideLegacyLife} busy={busy} onStudyUnlocked={openDailyStudy} onVideo={openVideo} plan={plan} game={game} totalXP={totalXP} onUpgrade={v2FeatureEnabled?()=>setVariantDecision({userId:user.id,mode:"v2"}):undefined} onStart={()=>{setLastConfirmed(null);setTab("today");setLessonOpen(true)}} onRestart={()=>void restartChallenge()} onExploreBible={()=>goTab("bible")}/>:<section className="game-panel"><p className="muted" role="status">{loading?"Carregando seu desafio...":message||"Aguardando a sincronização da leitura."}</p></section>}{message&&game&&<p role="status" className="feedback-message">{message}</p>}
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
       initialDay={studyDay} includePublished={v2Enabled} onRead={()=>goTab("journey")}/>}
    <StudyLibrary key={v2Game?.run_id??"classic"} completedDays={activeDays} v2Game={v2Enabled?v2Game:null} onVideo={openVideo}
     onReward={async()=>{if(v2Game)setV2Game(await syncJourneyV2(v2Game.run_id))}}/>
   </section>}
   {tab==="ranking"&&<section className="game-panel ranking-panel" aria-label="Ranking">
    {simulation?<PublicRanking/>:journeyVariant==="loading"?<p role="status">Verificando jornada…</p>:
     <Cup openCommunity={false} key={journeyVariant} read={()=>goTab("journey")} classic={<GroupRankings key={journeyVariant} v2={v2Enabled} onGroups={()=>goTab("groups")} onProfile={()=>goTab("profile")}/>}/>}
   </section>}
   {tab==="groups"&&<section className="game-panel"><span className="eyebrow">COMUNIDADE E CONSTÂNCIA</span><h1>Grupos de <em>leitura.</em></h1><p className="muted">Participe de um grupo de leitura. Sua igreja pode chamá-lo de GC, célula ou pequeno grupo.</p><div className="cup cup-actions" aria-label="Igreja e grupos de leitura"><button className="cup-primary" type="button" aria-expanded={cupManagement==="create"} onClick={()=>openCommunity("create")}>Criar grupo</button><button type="button" aria-expanded={cupManagement==="church"} onClick={()=>openCommunity("church")}>Minha igreja</button><button type="button" aria-expanded={cupManagement==="groups"} onClick={()=>openCommunity("groups")}>Meus grupos e convites</button></div>{cupManagement&&<div className="cup"><CupChurch key={cupManagement} initialTab={cupManagement} onChange={()=>void refreshGroups().catch(e=>setGroupMessage(describeError(e)))}/></div>}<div className="group-forms"><form onSubmit={e=>{e.preventDefault();void joinGroup()}}><h3>Entrar por convite</h3><label htmlFor="gc-code">Código recebido</label><input id="gc-code" required value={inviteCode} onChange={e=>setInviteCode(e.target.value)} placeholder="Código do líder"/><button type="submit" disabled={groupBusy}>ENTRAR NO GRUPO</button></form></div>{groupMessage&&<p role="status" className="feedback-message">{groupMessage}</p>}<h2>Grupos em que participo</h2>{groups.length===0?<p className="muted">Você ainda não está em nenhum grupo.</p>:groups.slice(groupPage*3,groupPage*3+3).map(g=><div className="group-entry" key={g.id}><div><strong>{g.name}</strong><small>{g.owner_id===user.id?"Líder do grupo":"Participante"}</small></div><button type="button" className={rankingGroup===g.id?"gc-select-active":""} onClick={()=>setRankingGroup(g.id)}>PERFIL DO GRUPO</button>{g.owner_id===user.id&&<button type="button" disabled={groupBusy} onClick={()=>void viewInvite(g.id)}>CONVITE</button>}{g.owner_id!==user.id&&<button type="button" disabled={groupBusy} onClick={()=>void leaveGroup(g.id)}>SAIR DO GRUPO</button>}{invites[g.id]&&<div className="invite-token"><span>{invites[g.id]}</span><button type="button" onClick={()=>void navigator.clipboard?.writeText(invites[g.id])}>COPIAR</button></div>}</div>)}{groups.length>3&&<nav className="rank-pager" aria-label="Páginas dos meus grupos">
   <button className="secondary-cta" disabled={groupPage===0} onClick={()=>groupTurn(n=>n-1)}>Anterior</button>
   <span>{groupPage+1} de {Math.ceil(groups.length/3)}</span>
   <button className="secondary-cta" disabled={(groupPage+1)*3>=groups.length} onClick={()=>groupTurn(n=>n+1)}>Próxima</button>
  </nav>}{groups.length>0&&<GCProfile key={rankingGroup||groups[0].id} group={groups.find(g=>g.id===rankingGroup)??groups[0]} userId={user.id} personalXp={totalXP} v2={v2Enabled} onPersonalProfile={()=>goTab("profile")}/>}
<GCLeague userId={user.id} groups={groups} v2={v2Enabled} onGroupsChange={refreshGroups}/></section>}
   {tab==="profile"&&<section className="game-panel"><span className="eyebrow">PERFIL E CONQUISTAS</span><h1>Minha <em>jornada.</em></h1>
    <div className="profile-service-menu" role="group" aria-label="Ajuda e atendimento">
     <button type="button" onClick={()=>goTab("help")}>
      <HelpCircle size={24} aria-hidden="true"/>
      <span><strong>Ajuda</strong><small>Como jogar e regras da jornada</small></span>
      <ChevronRight size={20} aria-hidden="true"/>
     </button>
     <button type="button" onClick={()=>goTab("support")}>
      <MessageCircle size={24} aria-hidden="true"/>
      <span><strong>Suporte</strong><small>Envie sua pergunta e acompanhe a conversa</small></span>
      <ChevronRight size={20} aria-hidden="true"/>
     </button>
    </div>
    <p className="muted">{user.email}</p><div className="profile-rank"><Trophy size={34}/><div><span>SEU NÍVEL</span><strong>{rankLevel}</strong><small>Seu crescimento é medido em dias de leitura confirmados, não em valor espiritual.</small></div></div><div className="journey-stats"><div><Flame/><strong>{competitiveDays}</strong><span>Constância atual</span></div><div><Trophy/><strong>{bestDays}</strong><span>Recorde</span></div><div><Award/><strong>{totalXP}</strong><span>XP da tentativa</span></div></div>{!v2Enabled&&<section className="personal-scorecard" aria-label="Pontuação individual detalhada">
 <h2>Histórico de XP</h2>
 <div className="scorecard-breakdown">
  <div><BookOpen size={20}/><strong>{scorecard?.reading_xp??0}</strong><span>XP de leitura</span><small>{scorecard?.chapters_confirmed??0} capítulos × 10 XP</small></div>
  <div><Video size={20}/><strong>{scorecard?.video_xp??0}</strong><span>XP extra por vídeo</span><small>{scorecard?.panoramas_confirmed??0} panoramas × 5 XP</small></div>
  {scorecard?.cycle_bonus_xp!==undefined&&<div><Crown size={20}/><strong>{scorecard.cycle_bonus_xp.toLocaleString("pt-BR")}</strong><span>Bônus anuais</span><small>{scorecard.completed_cycles??0} ciclo(s) premiado(s)</small></div>}
  <div><Trophy size={20}/><strong>{(scorecard?.total_xp??0).toLocaleString("pt-BR")}</strong><span>XP histórico</span><small>Leitura + vídeos + bônus confirmados</small></div>
 </div>
 <p className="small-caption">Seu recorde é de {bestDays} dias. Os pontos arquivados ficam no histórico. A próxima tentativa começa com zero XP competitivo.</p>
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
 {v2Enabled&&<section className="personal-scorecard" aria-label="Pontuação da tentativa V2">
  <span className="eyebrow">PONTUAÇÃO ATUAL · V2</span>
  <h2>{totalXP} XP nesta sequência</h2>
  <p className="muted">Históricos antigos são recordes a superar; não entram na pontuação da tentativa atual.</p>
  <p className="muted">{v2Game?.completed_bibles_historical??0} Bíblia(s) completa(s) registrada(s).</p>
 </section>}
 {journeyVariant==="v1"&&game&&<details className="profile-classic">
  <summary>Trilha clássica e conquistas</summary>
  <ClassicJourney plan={plan} game={game} totalXP={totalXP}
   onStart={()=>{setLastConfirmed(null);setTab("today");setLessonOpen(true)}}
   onRestart={()=>void restartChallenge()} onExploreBible={()=>goTab("bible")}/>
 </details>}
 <h2>Histórico de conquistas</h2><div className="milestone-list">{[1,7,30,100,180,365].map(goal=><div className={"milestone "+(bestDays>=goal?"earned":"")} key={goal}><Award size={19}/><span>{goal===365?"Bíblia completa":goal+" dias seguidos"}</span><strong>{bestDays>=goal?"CONQUISTADO":"BLOQUEADO"}</strong></div>)}</div><form className="profile-form" onSubmit={e=>{e.preventDefault();void saveProfile()}}><h2>Identidade no GC</h2><label htmlFor="display-name">Nome exibido</label><input id="display-name" value={profileName} minLength={2} maxLength={60} required onChange={e=>setProfileName(e.target.value)}/><label className="toggle-rank"><input type="checkbox" checked={optIn} onChange={e=>setOptIn(e.target.checked)}/> Quero aparecer nos rankings privados dos meus GCs.</label><button className="secondary-cta" disabled={busy} type="submit">SALVAR PERFIL</button></form><section className="account-security"><h2><LockKeyhole size={21}/> Segurança da conta</h2><p className="muted">Encerre sua sessão neste dispositivo. Seus dados e pontos serão preservados.</p><button className="logout-cta" type="button" disabled={busy} onClick={()=>void logout()}><LogOut size={18}/> {busy?"SAINDO...":"SAIR DA CONTA"}</button></section>
{import.meta.env.VITE_AGENT_CONSOLE_ENABLED==="true"&&user.agentAdmin&&<AgentVoiceConsole/>}<ProfileSettings accountEmail={user.email} onReset={async()=>{setVideoCredit({key:"",scope:""});if(v2Enabled){setV2Game(null);setV2Epoch(n=>n+1)}else{await refreshGame();await refreshScorecard()}setLessonOpen(false);setLastConfirmed(null);setTab("journey")}} onDeleted={()=>{setUser(null);setGame(null);setV2Game(null);setScorecard(null);setGroups([]);setInvites({});setLessonOpen(false);setTab("profile");setMessage("Conta excluída. Você pode criar uma nova conta quando quiser.")}}/>{message&&<p role="status" className="feedback-message">{message}</p>}<InstallApp/></section>}
  </main></PanoramaScope.Provider>
  <MainNavigation activeTab={tab==="today"?"journey":tab} onNavigate={goTab}/>
  {activeVideo&&<BibleProjectPlayer key={activeVideo.resource.url} resource={activeVideo.resource} book={activeVideo.book} signedIn={Boolean(user)} runId={v2Enabled?v2Game?.status==="active"?v2Game.run_id:null:null} onClose={()=>setActiveVideo(null)} onRecorded={()=>setVideoCredit({scope:videoScope,key:videoKeyFromUrl(activeVideo.resource.url)})} onBonus={()=>{
    if(v2Enabled){if(v2Game)void syncJourneyV2(v2Game.run_id).then(next=>setV2Game(next)).catch(e=>setMessage(describeError(e)))}
    else {void refreshGame();void refreshScorecard()}
   }}/>}
  <footer className="game-footer">LABGAME · {CANON.length} livros · {totalChapters.toLocaleString("pt-BR")} capítulos · {validPlan?"Plano íntegro":"Erro no plano"} · <a href="/leitura">Leitura bíblica</a> · <a href="/sobre">Sobre</a></footer>
 </div>;
}

