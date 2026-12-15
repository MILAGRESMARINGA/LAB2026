import {lazy,Suspense,useCallback,useEffect,useState} from "react";
import {ArrowLeft} from "lucide-react";
import {AccountAccess,type AccessMode} from "./components/AccountAccess";
import {AuthFlow} from "./components/AuthFlow";
import {FirstConquestDemo} from "./components/FirstConquestDemo";
import {useAppearance} from "./components/Appearance";
import {navigationTabFromSearch,type NavigationTab} from "./components/MainNavigation";
import {createGamePlan} from "./domain/game-plan";
import {hasCupInvite} from "./features/cup";
import {supabase} from "./lib/supabase";
import {authRouteFromPath,rememberAccessDestination} from "./lib/auth-urls";
import {watchVerifiedAuth,type VerifiedUser} from "./lib/verified-auth";
import "./components/access-page.css";

const whatsappAccessEnabled=import.meta.env.VITE_LAB_WHATSAPP_ACCESS==="true";
const WhatsAppAccess=lazy(()=>import("./components/WhatsAppAccess"));
const SignedInApp=lazy(()=>import("./SignedInApp"));
const PublicRanking=lazy(()=>import("./components/PublicRanking").then(module=>({default:module.PublicRanking})));
type Tab="today"|NavigationTab;

function Loading(){
 return <main className="access-public"><p role="status">Carregando seu acesso…</p></main>;
}

export default function App(){
 const authRoute=typeof window==="undefined"?"none":authRouteFromPath(window.location.pathname);
 if(authRoute!=="none")return <AuthFlow route={authRoute}/>;
 return <SessionApp/>;
}
function currentRoute(){
 const search=new URLSearchParams(window.location.search);
 const auth=search.get("auth");
 const tab=auth&&!search.has("tab")?"profile":navigationTabFromSearch(window.location.search);
 return {tab,simulation:tab==="ranking"&&search.get("simulacao")==="1",auth};
}
const accessDestinations:Partial<Record<Tab,string>>={
 ranking:"o ranking oficial",studies:"seus estudos",bible:"a Bíblia",
 groups:"seus grupos",profile:"seu perfil",help:"a central de ajuda",support:"o suporte"
};
function SessionApp(){
 const [route,setRoute]=useState(()=>{
  const current=currentRoute();
  return hasCupInvite()&&!current.simulation?{...current,tab:"ranking" as Tab}:current;
 });
 const {tab,simulation,auth:authQuery}=route;
 const appearance=useAppearance();
 const [tryConquest,setTryConquest]=useState(false);
 const [entryMode,setEntryMode]=useState<AccessMode>("login");
 const [useEmail,setUseEmail]=useState(false);
 const setTab=useCallback((next:Tab)=>{
  const href=next==="journey"||next==="today"?"/":`/?tab=${next}`;
  // Retain unsaved invitation fragments on browsers without storage.
  const hash=window.location.hash.startsWith("#convite=")?window.location.hash:"";
  if(href+hash!==location.pathname+location.search+location.hash)
   history.pushState(null,"",href+hash);
  setRoute({tab:next,simulation:false,auth:null});
 },[]);
 useEffect(()=>{
  const restore=()=>setRoute(currentRoute());
  window.addEventListener("popstate",restore);
  return()=>window.removeEventListener("popstate",restore);
 },[]);
 const [user,setUser]=useState<VerifiedUser|null>(null);
 const [authLoading,setAuthLoading]=useState(Boolean(supabase));
 const [passwordRecoveryMode,setPasswordRecoveryMode]=useState(false);
 useEffect(()=>{
  if(!user&&!authLoading&&!simulation)rememberAccessDestination(tab);
 },[user,authLoading,simulation,tab]);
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
 if(authLoading)return <Loading/>;
 // Give each account a fresh tree so in-flight updates from one session
 // cannot populate the next account's progress, invites or profile.
 if(user)return <Suspense fallback={<Loading/>}>
  <SignedInApp key={user.id} {...{tab,simulation,setTab,user,setUser,passwordRecoveryMode,setPasswordRecoveryMode}}
   theme={appearance.theme} themeControl={appearance.control}/>
 </Suspense>;
  if(simulation)return <main className="access-public">
   <header className="access-public-header"><a href="/" className="secondary-cta"><ArrowLeft size={17}/> Acesso ao app</a>{appearance.control}</header>
   <section className="game-panel ranking-panel" aria-label="Ranking">
    <Suspense fallback={<p role="status">Carregando simulação…</p>}><PublicRanking/></Suspense>
   </section>
  </main>;
  if(tryConquest&&tab==="journey")return <main className="access-public">
   <header className="access-public-header"><button type="button" className="secondary-cta" onClick={()=>setTryConquest(false)}><ArrowLeft size={17}/> Acesso ao app</button>{appearance.control}</header>
   <FirstConquestDemo day={createGamePlan()[0]} onFinish={()=>{setEntryMode("signup");setTryConquest(false)}}/>
  </main>;
  if(whatsappAccessEnabled&&!useEmail&&authQuery!=="login"&&authQuery!=="reset")return <Suspense fallback={<Loading/>}>
   <WhatsAppAccess key={tab+String(authQuery)} initialStep={authQuery==="whatsapp-reset"?"recover":authQuery==="whatsapp-login"?"login":"cpf"}
    themeControl={appearance.control} onUseEmail={()=>setUseEmail(true)}
    onTry={tab==="journey"?()=>setTryConquest(true):undefined}/>
  </Suspense>;
  return <AccountAccess key={tab+String(authQuery)} initialMode={authQuery==="reset"?"reset":authQuery==="signup"?"signup":entryMode}
   destination={hasCupInvite()&&tab==="ranking"?"seu convite":accessDestinations[tab]}
   themeControl={appearance.control}
   onWhatsApp={whatsappAccessEnabled?()=>{setUseEmail(false);setRoute(current=>({...current,auth:null}))}:undefined}
   onBack={tab!=="journey"?()=>{setEntryMode("login");setTab("journey")}:undefined}
   onTry={tab==="journey"?()=>setTryConquest(true):undefined}/>;
}
