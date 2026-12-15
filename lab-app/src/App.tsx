import './components/journey-viewport.css';
import {PanoramaScope} from "./components/panorama-scope";
import {videoKeyFromUrl} from "./domain/bibleproject-embeds";
import {MainNavigation,navigationTabFromSearch,type NavigationTab} from "./components/MainNavigation";
import {HelpCenter} from "./components/HelpCenter";
import {SupportChat} from "./components/SupportChat";
import {TypologyReferenceIndex} from "./components/TypologyReferenceIndex";
import {lazy,Suspense,useCallback,useEffect,useMemo,useState} from "react";
import {ArrowLeft,ArrowRight,ChevronRight,HelpCircle,MessageCircle,Award,BookOpen,CalendarDays,Check,CheckCircle2,Compass,Flame,Library,LockKeyhole,BookMarked,LogIn,LogOut,Play,ExternalLink,Sparkles,Target,Trophy,Crown,Users,UserRound,Video} from "lucide-react";
import {createGamePlan,GAME_DAYS,verifyGamePlan} from "./domain/game-plan";
import {categoryOfBook,STUDY_BLOCKS,BIBLEPROJECT_PLAYLISTS,BIBLEPROJECT_OFFICIAL_COLLECTIONS,getBibleProjectVideos,getBibleProjectVideoForChapter} from "./domain/studies";
import {CANON,OLD_TESTAMENT,NEW_TESTAMENT,totalChapters} from "./domain/canon";
import {supabase} from "./lib/supabase";
import {watchVerifiedAuth,type VerifiedUser} from "./lib/verified-auth";
import {signOut,updateAccountPassword} from "./features/auth";
import {AccountAccess} from "./components/AccountAccess";
import {AuthFlow} from "./components/AuthFlow";
import {authRouteFromPath} from "./lib/auth-urls";
import {loadGameState,loadGameScorecard,beginGameChapter,confirmGameChapter,saveGameProfile,startNewGameCycle,type LabGameState,type LabScorecard} from "./features/lab-game";
import {getGroupInvite,joinReadingGroup,listReadingGroups,type ReadingGroup} from "./features/groups";
import {BibleReader} from "./components/BibleReader";
import {BibleLibrary} from "./components/BibleLibrary";
import {GCLeague} from "./components/GCLeague";
import {useAppearance} from "./components/Appearance";
import {Cup} from "./components/Cup";
import {CupChurch} from "./components/CupChurch";
import {hasCupInvite} from "./features/cup";
import {GroupRankings} from "./components/GroupRankings";
import {GCProfile} from "./components/GCProfile";
import {InstallApp,NetworkStatus} from "./components/InstallApp";
import {BibleProjectPlayer} from "./components/BibleProjectPlayer";
import type {BibleProjectResource} from "./domain/bibleproject";
import {readOnboardingProgress,saveOnboardingProgress} from "./domain/onboarding";
import {ClassicJourney} from "./components/ClassicJourney";
import {ChallengeJourney} from "./components/ChallengeJourney";
import {JourneyV2Panel} from "./components/JourneyV2Panel";
import {LaunchHome} from "./components/LaunchHome";
import {StudyReadingScreen} from "./components/StudyReadingScreen";
import {CreationAndWordStudy} from "./components/CreationAndWordStudy";
import {StudyReadingSelection} from "./components/StudyReadingSelection";
import {StudyLayerRoadmap} from "./components/StudyLayerRoadmap";
import {activeStudyLayer} from "./domain/study-layers";
import {syncJourneyV2,getV2StudyRewards,confirmV2Study,type JourneyV2State} from "./features/journey-v2";
import {FormationLibrary} from "./components/FormationLibrary";
import {ProfileSettings} from "./components/ProfileSettings";
import {DailyInAppPopup} from "./components/DailyInAppPopup";
import {AgentVoiceConsole} from "./components/AgentVoiceConsole";
import {earnedTalentMilestones} from "./domain/journey-rewards";
import {chooseJourneyVersion} from "./domain/journey-version";
const RankingSimulation=lazy(()=>import("./components/RankingDemo").then(({RankingDemo})=>({default:RankingDemo})));
type Tab="today"|NavigationTab;

const plan=createGamePlan();
const validPlan=verifyGamePlan(plan);
const v2FeatureEnabled=import.meta.env.VITE_LAB_V2_READY==="true";
const describeError=(e:unknown)=>e instanceof Error?e.message:"Não foi possível concluir a operação.";
export default function App(){
 const authRoute=typeof window==="undefined"?"none":authRouteFromPath(window.location.pathname);
 if(authRoute!=="none")return <AuthFlow route={authRoute}/>;
 return <SessionApp/>;
}
function SessionApp(){
 const authQuery=typeof window==="undefined"?null:new URLSearchParams(window.location.search).get("auth");
 const [tab,setTab]=useState<Tab>(()=>hasCupInvite()?"ranking":authQuery?"profile":navigationTabFromSearch(typeof window==="undefined"?"":window.location.search));
 const [user,setUser]=useState<VerifiedUser|null>(null);
 const [authLoading,setAuthLoading]=useState(Boolean(supabase));
 const [passwordRecoveryMode,setPasswordRecoveryMode]=useState(false);
 useEffect(()=>{
  if(!supabase)return;
  return watchVerifiedAuth(supabase.auth,{
   pending:candidateId=>{
    setAuthLoading(true);
    setUser(previous=>previous?.id===candidateId?previous:null);
   },
   verified:next=>{setUser(next);setAuthLoading(false)},
   recovery:setPasswordRecoveryMode
  });
 },[]);
 // A new account gets a new component tree. In-flight updates from an old
 // account cannot populate the new account's progress, invites or profile.
 return <AppContent key={user?.id??"guest"} {...{authQuery,tab,setTab,user,setUser,authLoading,passwordRecoveryMode,setPasswordRecoveryMode}}/>;
}
type AppContentProps={
 authQuery:string|null;
 tab:Tab;
 setTab:(tab:Tab)=>void;
 user:VerifiedUser|null;
 setUser:(user:VerifiedUser|null)=>void;
 authLoading:boolean;
 passwordRecoveryMode:boolean;
 setPasswordRecoveryMode:(active:boolean)=>void;
};
function AppContent({authQuery,tab,setTab,user,setUser,authLoading,passwordRecoveryMode,setPasswordRecoveryMode}:AppContentProps){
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
 const [introStep,setIntroStep]=useState(()=>readOnboardingProgress().step),[preferredMode,setPreferredMode]=useState<"individual"|"grupo">(()=>readOnboardingProgress().mode);
 const [viewAuth,setViewAuth]=useState(()=>readOnboardingProgress().viewAuth);
 const [newPassword,setNewPassword]=useState("");
 const [recoveryNotice,setRecoveryNotice]=useState("");
 const [lessonOpen,setLessonOpen]=useState(false);
 const [activeVideo,setActiveVideo]=useState<{resource:BibleProjectResource;book:string}|null>(null);
 const [videoCredit,setVideoCredit]=useState({key:"",scope:""});
 const videoScope=v2Enabled?v2Game?.run_id??"": "v1";
 const openVideo=(resource:BibleProjectResource,book:string)=>setActiveVideo({resource,book});
 const [lastConfirmed,setLastConfirmed]=useState<{book:string;chapter:number}|null>(null);
 const [profileName,setProfileName]=useState(""),[optIn,setOptIn]=useState(false);
 const [cupManagement,openCommunity]=useState<"create"|"church"|"groups"|null>(null);
 const [groupPage,groupTurn]=useState(0);
 const [groups,setGroups]=useState<ReadingGroup[]>([]);
 const [inviteCode,setInviteCode]=useState("");
 const [groupBusy,setGroupBusy]=useState(false),[groupMessage,setGroupMessage]=useState("");
 const [invites,setInvites]=useState<Record<string,string>>({});
 const [rankingGroup,setRankingGroup]=useState("");
 const [selectedStudy,setSelectedStudy]=useState(STUDY_BLOCKS[0].id);
 const [studyOpened,setStudyOpened]=useState(false);
 const [studyAcknowledged,setStudyAcknowledged]=useState(false);
 const [studyRewarded,setStudyRewarded]=useState<string[]>([]);
 const [selectedBook,setSelectedBook]=useState<string>("Gênesis");
 const [showStages,setShowStages]=useState(28);
 useEffect(()=>{saveOnboardingProgress({step:introStep,mode:preferredMode,viewAuth})},[introStep,preferredMode,viewAuth]);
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
  if(!v2Enabled||!v2Game||passwordRecoveryMode||tab!=="studies")return;
  let active=true;
  void getV2StudyRewards(v2Game.run_id).then(keys=>{if(active)setStudyRewarded(keys)})
   .catch(e=>{if(active)setMessage(describeError(e))});
  return()=>{active=false};
 },[tab,v2Game?.run_id,user?.id,passwordRecoveryMode]);
  const stage=game?plan[Math.max(0,Math.min(GAME_DAYS-1,game.day-1))]:plan[0];
 const completedIds=new Set(game?.checked??[]);
 const nextChapter=stage.chapters.find(ch=>!completedIds.has(ch.id));
 const nextVideo=nextChapter?getBibleProjectVideoForChapter(nextChapter.book,nextChapter.chapter):undefined;
 const selectedBookVideos=getBibleProjectVideos(selectedBook);
 const bookJustFinished=lastConfirmed!==null&&CANON.some(([book,total])=>book===lastConfirmed.book&&total===lastConfirmed.chapter);
 const stageDone=Boolean(game)&&!nextChapter;
 const stageProgress=stage.chapters.length?Math.round(completedIds.size/stage.chapters.length*100):0;
 const activeDays=v2Enabled?(v2Game?.completed_stages??0):(game?.completed_days??0);
 const totalXP=v2Enabled?(v2Game?.run_xp??0):(scorecard?.total_xp??game?.total_xp??0);
 const bestDays=v2Enabled?(v2Game?.best_completed_stages??0):(game?.best_days??0);
 const talentMilestones=earnedTalentMilestones(bestDays);
 const rankLevel=bestDays>=365?"Guardião da Palavra":bestDays>=100?"Peregrino":bestDays>=30?"Constante":bestDays>=7?"Semeador":"Iniciante";
 const flameLevel=v2Enabled&&v2Game?.status==="failed"?"ember":activeDays>=30?"intense":activeDays>=7?"steady":activeDays>0?"growing":"quiet";
 const changePassword=async()=>{setBusy(true);setRecoveryNotice("");try{
  await updateAccountPassword(newPassword);
  setPasswordRecoveryMode(false);setNewPassword("");
  window.history.replaceState(null,"",window.location.pathname);
  setMessage("Sua senha foi atualizada.");
 }catch(e){setRecoveryNotice(describeError(e))}finally{setBusy(false)}};
 const confirm=async()=>{if(!nextChapter||!user||busy)return;setBusy(true);setMessage("");try{const chapter=nextChapter;const updated=await confirmGameChapter(chapter.id);setGame(updated);setLastConfirmed({book:chapter.book,chapter:chapter.chapter});void refreshScorecard()}catch(e){setMessage(describeError(e));void refreshGame()}finally{setBusy(false)}};
 const restartChallenge=async()=>{if(!user||busy)return;setBusy(true);setMessage("");try{const next=await startNewGameCycle();setGame(next);setLessonOpen(false);setLastConfirmed(null);void refreshScorecard()}catch(e){setMessage(describeError(e))}finally{setBusy(false)}};
 const finishStudyV2=async()=>{
  if(!v2Game||!studyAcknowledged||busy||v2Game.status!=="active")return;
  setBusy(true);setMessage("");
  try{
   const answer=await confirmV2Study(v2Game.run_id,selectedStudy,true);
   setStudyRewarded(prev=>prev.includes(selectedStudy)?prev:[...prev,selectedStudy]);
   setV2Game(await syncJourneyV2(v2Game.run_id));
   setStudyAcknowledged(false);
   setMessage(answer.awarded?"Estudo concluído: +15 XP nesta tentativa.":"Estudo já premiado nesta tentativa.");
  }catch(e){setMessage(describeError(e))}finally{setBusy(false)}
 };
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

 const selectedBlock=useMemo(()=>STUDY_BLOCKS.find(b=>b.id===selectedStudy)??STUDY_BLOCKS[0],[selectedStudy]);
 const studyLayer=activeStudyLayer(activeDays);
 const appearance=useAppearance();
 const goTab=(next:Tab)=>{openCommunity(null);setMessage("");setLessonOpen(false);setLastConfirmed(null);setTab(next);window.scrollTo(0,0);if(next==="journey"&&user&&!v2Enabled)void refreshGame()};
 if(authLoading)return <main className="game-content"><section className="game-panel"><p role="status">Validando sua sessão...</p></section></main>;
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
 return <div data-theme={appearance.theme} className={`game-app${user&&(tab==="journey"||tab==="today")?" is-journey-screen":""}`}>
  <header className="game-header"><div className="brandmark"><span className="brand-symbol"><Flame size={23}/></span><div><strong>LAB<span>GAME</span></strong><small>LEITURA ANUAL DA BÍBLIA</small></div></div><div className="header-status"><span className={"flame-indicator "+flameLevel} title="Sequência atual de leitura"><Flame size={20}/>{activeDays}</span><span className="xp-counter" title="Pontos validados no servidor"><Award size={18}/>{totalXP} XP</span><span className="talents-counter" title="Marcos semanais da melhor sequência de leitura"><Trophy size={17}/>{talentMilestones} Talentos</span>{appearance.control}</div></header>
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
  <PanoramaScope.Provider value={user&&videoScope?{userId:user.id,runId:v2Enabled?videoScope:null,completed:videoCredit.scope===videoScope?videoCredit.key:""}:null}>
  <main className="game-content">
   {tab==="today"&&user&&game&&lessonOpen?<section className="lesson-screen game-panel"><div className="lesson-head"><button type="button" className="lesson-back" aria-label="Sair da leitura" onClick={()=>{setLessonOpen(false);setLastConfirmed(null);setTab("journey")}}><ArrowLeft size={23}/></button><div className="lesson-screen-progress"><div style={{width:String(stageProgress)+"%"}}/></div><span className="flame-indicator"><Flame size={19}/>{activeDays}</span></div>{lastConfirmed?<div className="lesson-feedback"><div className="victory-icon"><CheckCircle2 size={47}/></div><span className="eyebrow">LEITURA REGISTRADA</span><h1>Excelente!</h1><p>Você confirmou {lastConfirmed.book} {lastConfirmed.chapter} e recebeu <strong>+10 XP</strong>.</p>{game?.finished&&scorecard?.cycle_awards?.filter(award=>award.run_id===game.run_id).map(award=><div className="lab-cycle-victory" role="status" key={award.run_id}><Crown size={30}/><div><strong>Coroa {award.cycle_number} conquistada!</strong><p>Bíblia completa · bônus confirmado de +{award.bonus_xp.toLocaleString("pt-BR")} XP</p></div></div>)}{bookJustFinished&&<div className="finished-book-panel"><h2>Livro concluído!</h2><p>Quer conhecer o panorama completo de {lastConfirmed.book}? Este recurso é opcional e não altera seu XP.</p><div className="finished-book-links">{getBibleProjectVideos(lastConfirmed.book).map(resource=><button type="button" key={resource.url} onClick={()=>openVideo(resource,lastConfirmed.book)}><Video size={17}/><span>{resource.title}</span><Video size={14}/></button>)}</div></div>}<button type="button" className="primary-cta" onClick={()=>{setLastConfirmed(null);if(!nextChapter){setLessonOpen(false);setTab("journey")}}}>{nextChapter?"PRÓXIMO CAPÍTULO":"CONCLUIR ETAPA"} <ArrowRight size={18}/></button></div>:nextChapter?<div className="lesson-reading"><BibleReader journeyMode key={nextChapter.id} chapterId={nextChapter.id} onVideo={openVideo} onOpen={beginGameChapter} onConfirm={()=>void confirm()} busy={busy}/></div>:<div className="lesson-feedback"><Trophy size={50}/><h1>Dia conquistado!</h1><p>Seu próximo desafio será liberado amanhã.</p><button className="primary-cta" onClick={()=>{setLessonOpen(false);setTab("journey")}}>VOLTAR À JORNADA</button></div>}{message&&<p role="status" className="feedback-message">{message}</p>}</section>:(tab==="journey"||tab==="today")&&<div className="today-layout">
    {authLoading?<section className="game-panel"><p className="muted" role="status">Restaurando sua sessão...</p></section>:!user?<section className={"onboarding game-panel"+(introStep===3&&!viewAuth?" onboarding-journey":"")}>
      {!viewAuth?<><div className="lab-intro-progress"><span>Etapa {introStep+1} de 4</span><div className="intro-progress" role="progressbar" aria-label="Progresso da apresentação" aria-valuemin={0} aria-valuemax={4} aria-valuenow={introStep+1}><div style={{width:String((introStep+1)*25)+"%"}}/></div></div><div className="onboarding-visual"><div className="lab-emblem"><Flame size={61}/></div><span className="eyebrow">SUA JORNADA COMEÇA AQUI</span></div>
       {introStep===0&&<LaunchHome onStart={()=>setIntroStep(1)} onExploreBible={()=>goTab("bible")}/>} 
       {introStep===1&&<><h1>Acenda a sua <em>constância.</em></h1><p>Abra a leitura do dia, leia os capítulos e confirme um por um. A trilha mostra qual etapa está disponível.</p><div className="feature-row"><Flame/><span>Chama de constância</span><Trophy/><span>Recorde pessoal</span></div></>}
       {introStep===2&&<><h1>Como você quer <em>começar?</em></h1><p>Você poderá participar de grupos depois, mesmo começando individualmente.</p><div className="onboarding-choices"><button type="button" aria-pressed={preferredMode==="individual"} className={preferredMode==="individual"?"chosen":""} onClick={()=>setPreferredMode("individual")}><UserRound aria-hidden="true"/> Minha jornada individual {preferredMode==="individual"&&<Check aria-hidden="true"/>}</button><button type="button" aria-pressed={preferredMode==="grupo"} className={preferredMode==="grupo"?"chosen":""} onClick={()=>setPreferredMode("grupo")}><Users aria-hidden="true"/> Com meu grupo de crescimento {preferredMode==="grupo"&&<Check aria-hidden="true"/>}</button></div></>}
       {introStep===3&&<ChallengeJourney onStudy={()=>goTab("studies")} onVideo={openVideo} plan={plan} game={null} totalXP={0} preview onStart={()=>setViewAuth(true)} onExploreBible={()=>goTab("bible")}/>}
       {introStep>0&&<div className="intro-actions"><button type="button" className="subtle-button" onClick={()=>setIntroStep(n=>n-1)}><ArrowLeft size={16}/> Voltar</button>{introStep<3&&<button type="button" className="primary-cta lab-intro-next" onClick={()=>setIntroStep(n=>n+1)}>{introStep===2?"Ver minha jornada":"Continuar"} <ArrowRight size={19} aria-hidden="true"/></button>}</div>}
      </>:<>
       <AccountAccess initialMode="signup" preferredMode={preferredMode} title="Sua jornada começa aqui" onLogin={()=>{setViewAuth(false);if(preferredMode==="grupo")setTab("groups")}}/>
       <button type="button" className="subtle-button" onClick={()=>setViewAuth(false)}><ArrowLeft size={17}/> Voltar à apresentação</button>
      </>}
       {message&&<p role="status" className="feedback-message">{message}</p>}
     </section>:<>{journeyVariant==="loading"?<section className="game-panel"><p role="status" className="muted">Verificando a versão da sua Jornada...</p></section>:v2Enabled?<JourneyV2Panel onStudy={()=>goTab("studies")} key={user.id+"-"+v2Epoch} userId={user.id} onVideo={openVideo} onState={handleV2State}/>:game?<ChallengeJourney onStageBoundary={refreshGame} onStudy={()=>goTab("studies")} onVideo={openVideo} plan={plan} game={game} totalXP={totalXP} onUpgrade={v2FeatureEnabled?()=>setVariantDecision({userId:user.id,mode:"v2"}):undefined} onStart={()=>{setLastConfirmed(null);setTab("today");setLessonOpen(true)}} onRestart={()=>void restartChallenge()} onExploreBible={()=>goTab("bible")}/>:<section className="game-panel"><p className="muted" role="status">{loading?"Carregando seu desafio...":message||"Aguardando a sincronização da leitura."}</p></section>}{message&&game&&<p role="status" className="feedback-message">{message}</p>}
</>}
   </div>}
   {(tab==="help"||tab==="support")&&<>
    <div className="profile-section-toolbar">
     <button type="button" onClick={()=>goTab("profile")}><ArrowLeft size={20} aria-hidden="true"/> Perfil</button>
    </div>
    {tab==="help"?<HelpCenter mode={user?(v2Enabled?"v2":"legacy"):"overview"} onNavigate={goTab} onUpgrade={user&&v2FeatureEnabled&&!v2Enabled?()=>{setVariantDecision({userId:user.id,mode:"v2"});goTab("journey")}:undefined}/>:<section className="game-panel" aria-labelledby="profile-support-title">
     <h1 id="profile-support-title">Suporte</h1>
     {authLoading?<p role="status">Restaurando sua sessão...</p>:user?<SupportChat userId={user.id}/>:<AccountAccess initialMode="login" title="Entre para conversar com o suporte"/>}
    </section>}
   </>}
   {tab==="bible"&&<BibleLibrary key={user?.id??"public"} signedIn={Boolean(user)} onVideo={openVideo}/>}
   {tab==="studies"&&<section className="game-panel official-study-panel"><header className="official-demo-header"><span className="lab-icon-face" aria-hidden="true"><Library size={28}/></span><h1>Estudos</h1></header><StudyReadingSelection key={`${user?.id??"guest"}:${v2Game?.run_id??"classic"}`} signedIn={Boolean(user)} includeV2={v2Enabled} runId={v2Game?.run_id??null} planLength={v2Game?.plan_length??null} layer={studyLayer}/><details><summary>Meu caminho de estudos</summary><StudyLayerRoadmap completedDays={activeDays} selectedLayer={studyLayer}/></details><details><summary>Biblioteca de temas</summary><div className="study-grid">{STUDY_BLOCKS.map(b=><button key={b.id} className={"study-tile "+(selectedStudy===b.id?"selected":"")} onClick={()=>{setSelectedStudy(b.id);setStudyOpened(true);setStudyAcknowledged(false)}}><span className="lab-icon-face" aria-hidden="true"><Library size={22}/></span><strong>{b.title}</strong><small>{b.type==="conexão"?"Conexão bíblica":"Tema de estudo separado"}</small></button>)}</div><StudyReadingScreen title={selectedBlock.title} open={studyOpened} onClose={()=>setStudyOpened(false)}><article className="study-detail"><span className="eyebrow">APROFUNDAMENTO · {selectedBlock.type==="conexão"?"CHAVE CONECTADA":"LEITURAS SEPARADAS"}</span><h2>{selectedBlock.title}</h2><p>{selectedBlock.intro}</p><h3>Leia e compare</h3><div className="reference-list">{selectedBlock.references.map(ref=><span key={ref}><BookOpen size={15}/>{ref}</span>)}</div>{selectedBlock.id==="criacao"?<CreationAndWordStudy/>:<>
<div className={"study-connection-rule "+selectedBlock.type}><strong>{selectedBlock.type==="conexão"?"Conexão textual/canônica":"Exegese independente"}</strong><p>{selectedBlock.type==="conexão"?"As referências são estudadas em seus próprios contextos e unificadas somente quando a relação bíblica é demonstrável.":"As referências permanecem separadas, sem forçar uma harmonização ou um tema único."}</p></div><p className="small-caption">Roteiro inicial; conteúdo gerado e publicado passa pelos limites do servidor, cache e revisão editorial.</p>
 </>}{v2Enabled&&<div className="v2-study-check" aria-label="Pontuação opcional do estudo">
  <h3>Conclusão de estudo · +15 XP</h3>
  {!v2Game||v2Game.status!=="active"?<p className="muted">Ative uma Jornada V2 para registrar este estudo na tentativa atual.</p>:
   studyRewarded.includes(selectedStudy)?<div className="study-reward-feedback" role="status"><Sparkles size={22}/><div><strong>Selo de estudo confirmado · +15 XP</strong><span>Este estudo já foi registrado nesta tentativa. A recompensa é idempotente e não será duplicada.</span></div></div>:<>
    <label className="v2-consent"><input type="checkbox" checked={studyAcknowledged} onChange={e=>setStudyAcknowledged(e.target.checked)}/> Examinei as referências indicadas e concluí a reflexão sobre este estudo.</label>
    <button type="button" className="secondary-cta" disabled={busy||!studyAcknowledged} onClick={()=>void finishStudyV2()}>CONFIRMAR ESTUDO · +15 XP</button>
   </>}
 </div>}</article></StudyReadingScreen></details><TypologyReferenceIndex/><FormationLibrary/><article className="study-detail bibleproject-section">
 <span className="eyebrow">66 LIVROS · VÍDEOS EM PORTUGUÊS</span>
 <h2>Panoramas BibleProject</h2>
 <p>Assista a um panorama antes ou depois de ler. Alguns livros têm dois vídeos e outros compartilham um panorama. O bônus de XP é opcional, depende da reprodução validada e das perguntas, e nunca bloqueia a leitura ou a sequência diária.</p>
 <div className="playlist-links">
  <a href={BIBLEPROJECT_PLAYLISTS.AT} target="_blank" rel="noopener noreferrer"><Video size={20}/><span><strong>Playlist Antigo Testamento</strong><small>YouTube · 39 livros</small></span><ExternalLink size={16}/></a>
  <a href={BIBLEPROJECT_PLAYLISTS.NT} target="_blank" rel="noopener noreferrer"><Video size={20}/><span><strong>Playlist Novo Testamento</strong><small>YouTube · 27 livros</small></span><ExternalLink size={16}/></a>
 </div>
 <label className="video-book-label" htmlFor="bibleproject-book">Escolha o livro bíblico</label>
 <select id="bibleproject-book" className="bibleproject-select" value={selectedBook} onChange={e=>setSelectedBook(e.target.value)}>
  <optgroup label="Antigo Testamento">{OLD_TESTAMENT.map(([book])=><option key={book} value={book}>{book}</option>)}</optgroup>
  <optgroup label="Novo Testamento">{NEW_TESTAMENT.map(([book])=><option key={book} value={book}>{book}</option>)}</optgroup>
 </select>
 <div className="book-videos" aria-live="polite">
  {selectedBookVideos.map((item,i)=><button type="button" className="book-video-item" onClick={()=>openVideo(item,selectedBook)} key={item.url+"-"+i}>
   <div className="book-video-icon"><Play size={21}/></div>
   <span><strong>{item.title}</strong><small>{item.kind==="guide"?"Guia oficial com panorama em vídeo":"Vídeo oficial em português"}</small></span>
   <Video size={17}/>
  </button>)}
 </div>
 <p className="small-caption">Conteúdo externo do BibleProject. <a href={BIBLEPROJECT_OFFICIAL_COLLECTIONS.AT} target="_blank" rel="noopener noreferrer">Coleção oficial do AT</a> · <a href={BIBLEPROJECT_OFFICIAL_COLLECTIONS.NT} target="_blank" rel="noopener noreferrer">Coleção oficial do NT</a>.</p>
 </article></section>}
   {tab==="ranking"&&<section className="game-panel ranking-panel" aria-label="Ranking">
    {new URLSearchParams(window.location.search).get("simulacao")==="1"?<div className="cup cup-ranking">
     <h1><Trophy aria-hidden="true"/> Simulação do ranking</h1>
     <Suspense fallback={<p role="status">Carregando simulação…</p>}><RankingSimulation area="world" size={8}/></Suspense>
     <a className="secondary-cta" href="/?tab=ranking">Voltar ao ranking oficial</a>
    </div>:<>{!user&&<h1><Trophy aria-hidden="true"/> Ranking</h1>}
    {user?journeyVariant==="loading"?<p role="status">Verificando jornada…</p>:<Cup openCommunity={false} key={journeyVariant} read={()=>goTab("journey")} classic={<GroupRankings key={journeyVariant} v2={v2Enabled} onGroups={()=>goTab("groups")} onProfile={()=>goTab("profile")}/>}/>:
     <><a className="secondary-cta" href="/?tab=ranking&simulacao=1">Ver ranking de exemplo</a>
     <AccountAccess initialMode="login" title={hasCupInvite()?"Entre ou crie uma conta para abrir seu convite":"Entre para ver os campeonatos"}/></>}</>}
   </section>}
   {tab==="groups"&&<section className="game-panel"><span className="eyebrow">COMUNIDADE E CONSTÂNCIA</span><h1>Grupos de <em>leitura.</em></h1><p className="muted">Participe de um grupo de leitura. Sua igreja pode chamá-lo de GC, célula ou pequeno grupo.</p>{authLoading?<p className="muted" role="status">Restaurando sua sessão...</p>:!user?<AccountAccess initialMode="login" title="Entre para criar um grupo ou aceitar um convite"/>:<><div className="cup cup-actions" aria-label="Igreja e grupos de leitura"><button className="cup-primary" type="button" aria-expanded={cupManagement==="create"} onClick={()=>openCommunity("create")}>Criar grupo</button><button type="button" aria-expanded={cupManagement==="church"} onClick={()=>openCommunity("church")}>Minha igreja</button><button type="button" aria-expanded={cupManagement==="groups"} onClick={()=>openCommunity("groups")}>Meus grupos e convites</button></div>{cupManagement&&<div className="cup"><CupChurch key={cupManagement} initialTab={cupManagement} onChange={()=>void refreshGroups().catch(e=>setGroupMessage(describeError(e)))}/></div>}<div className="group-forms"><form onSubmit={e=>{e.preventDefault();void joinGroup()}}><h3>Entrar por convite</h3><label htmlFor="gc-code">Código recebido</label><input id="gc-code" required value={inviteCode} onChange={e=>setInviteCode(e.target.value)} placeholder="Código do líder"/><button type="submit" disabled={groupBusy}>ENTRAR NO GRUPO</button></form></div>{groupMessage&&<p role="status" className="feedback-message">{groupMessage}</p>}<h2>Grupos em que participo</h2>{groups.length===0?<p className="muted">Você ainda não está em nenhum grupo.</p>:groups.slice(groupPage*3,groupPage*3+3).map(g=><div className="group-entry" key={g.id}><div><strong>{g.name}</strong><small>{g.owner_id===user.id?"Líder do grupo":"Participante"}</small></div><button type="button" className={rankingGroup===g.id?"gc-select-active":""} onClick={()=>setRankingGroup(g.id)}>PERFIL DO GRUPO</button>{g.owner_id===user.id&&<button type="button" disabled={groupBusy} onClick={()=>void viewInvite(g.id)}>CONVITE</button>}{g.owner_id!==user.id&&<button type="button" disabled={groupBusy} onClick={()=>void leaveGroup(g.id)}>SAIR DO GRUPO</button>}{invites[g.id]&&<div className="invite-token"><span>{invites[g.id]}</span><button type="button" onClick={()=>void navigator.clipboard?.writeText(invites[g.id])}>COPIAR</button></div>}</div>)}{groups.length>3&&<nav className="rank-pager" aria-label="Páginas dos meus grupos">
   <button className="secondary-cta" disabled={groupPage===0} onClick={()=>groupTurn(n=>n-1)}>Anterior</button>
   <span>{groupPage+1} de {Math.ceil(groups.length/3)}</span>
   <button className="secondary-cta" disabled={(groupPage+1)*3>=groups.length} onClick={()=>groupTurn(n=>n+1)}>Próxima</button>
  </nav>}{groups.length>0&&<GCProfile key={rankingGroup||groups[0].id} group={groups.find(g=>g.id===rankingGroup)??groups[0]} userId={user.id} personalXp={scorecard?.total_xp??game?.total_xp??null} onPersonalProfile={()=>setTab("profile")}/>}
<GCLeague userId={user.id} groups={groups} onGroupsChange={refreshGroups}/></>}</section>}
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
    {authLoading?<p className="muted" role="status">Restaurando sua sessão...</p>:!user?<AccountAccess initialMode={authQuery==="reset"?"reset":"login"} title="Acesse seu perfil pessoal"/>:<><p className="muted">{user.email}</p><div className="profile-rank"><Trophy size={34}/><div><span>SEU NÍVEL</span><strong>{rankLevel}</strong><small>Seu crescimento é medido em dias de leitura confirmados, não em valor espiritual.</small></div></div><div className="journey-stats"><div><Flame/><strong>{activeDays}</strong><span>Constância</span></div><div><Trophy/><strong>{bestDays}</strong><span>Recorde</span></div><div><Award/><strong>{totalXP}</strong><span>XP total</span></div></div>{!v2Enabled&&<section className="personal-scorecard" aria-label="Pontuação individual detalhada">
 <span className="eyebrow">MEUS PONTOS</span>
 <h2>Como ganho XP?</h2>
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
 {v2Enabled&&<section className="personal-scorecard" aria-label="Pontuação da tentativa V2">
  <span className="eyebrow">PONTUAÇÃO ATUAL · V2</span>
  <h2>{v2Game?.run_xp??0} XP nesta sequência</h2>
  <p className="muted">Históricos antigos são recordes a superar; não entram na pontuação da tentativa atual.</p>
  <p className="muted">{v2Game?.completed_bibles_historical??0} Bíblia(s) completa(s) registrada(s).</p>
 </section>}
 {journeyVariant==="v1"&&game&&<details className="profile-classic">
  <summary>Trilha clássica e conquistas</summary>
  <ClassicJourney plan={plan} game={game} totalXP={totalXP}
   onStart={()=>{setLastConfirmed(null);setTab("today");setLessonOpen(true)}}
   onRestart={()=>void restartChallenge()} onExploreBible={()=>goTab("bible")}/>
 </details>}
 <h2>Meus marcos</h2><div className="milestone-list">{[1,7,30,100,180,365].map(goal=><div className={"milestone "+(bestDays>=goal?"earned":"")} key={goal}><Award size={19}/><span>{goal===365?"Bíblia completa":goal+" dias seguidos"}</span><strong>{bestDays>=goal?"CONQUISTADO":"BLOQUEADO"}</strong></div>)}</div><form className="profile-form" onSubmit={e=>{e.preventDefault();void saveProfile()}}><h2>Identidade no GC</h2><label htmlFor="display-name">Nome exibido</label><input id="display-name" value={profileName} minLength={2} maxLength={60} required onChange={e=>setProfileName(e.target.value)}/><label className="toggle-rank"><input type="checkbox" checked={optIn} onChange={e=>setOptIn(e.target.checked)}/> Quero aparecer nos rankings privados dos meus GCs.</label><button className="secondary-cta" disabled={busy} type="submit">SALVAR PERFIL</button></form><section className="account-security"><h2><LockKeyhole size={21}/> Segurança da conta</h2><p className="muted">Encerre sua sessão neste dispositivo. Seus dados e pontos serão preservados.</p><button className="logout-cta" type="button" disabled={busy} onClick={()=>void logout()}><LogOut size={18}/> {busy?"SAINDO...":"SAIR DA CONTA"}</button></section>
{import.meta.env.VITE_AGENT_CONSOLE_ENABLED==="true"&&user.agentAdmin&&<AgentVoiceConsole/>}<ProfileSettings accountEmail={user.email} onReset={async()=>{setVideoCredit({key:"",scope:""});if(v2Enabled){setV2Game(null);setV2Epoch(n=>n+1)}else{await refreshGame();await refreshScorecard()}setLessonOpen(false);setLastConfirmed(null);setTab("journey")}} onDeleted={()=>{setUser(null);setGame(null);setV2Game(null);setScorecard(null);setGroups([]);setInvites({});setLessonOpen(false);setTab("profile");setMessage("Conta excluída. Você pode criar uma nova conta quando quiser.")}}/>{message&&<p role="status" className="feedback-message">{message}</p>}</>}<InstallApp/></section>}
  </main></PanoramaScope.Provider>
  <MainNavigation activeTab={tab==="today"?"journey":tab} onNavigate={goTab}/>
  {activeVideo&&<BibleProjectPlayer key={activeVideo.resource.url} resource={activeVideo.resource} book={activeVideo.book} signedIn={Boolean(user)} runId={v2Enabled?v2Game?.status==="active"?v2Game.run_id:null:null} onClose={()=>setActiveVideo(null)} onRecorded={()=>setVideoCredit({scope:videoScope,key:videoKeyFromUrl(activeVideo.resource.url)})} onBonus={total=>{
    if(v2Enabled){if(v2Game)void syncJourneyV2(v2Game.run_id).then(next=>setV2Game(next)).catch(e=>setMessage(describeError(e)))}
    else {setGame(prev=>prev?{...prev,total_xp:total}:prev);void refreshScorecard()}
   }}/>}
  <footer className="game-footer">LABGAME · {CANON.length} livros · {totalChapters.toLocaleString("pt-BR")} capítulos · {validPlan?"Plano íntegro":"Erro no plano"}</footer>
 </div>;
}
