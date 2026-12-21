import {lazy,Suspense,useCallback,useEffect,useState} from "react";
import {ArrowLeft} from "lucide-react";
import {AccountAccess} from "./components/AccountAccess";
import {AuthFlow} from "./components/AuthFlow";
import {RequiredCpf} from "./components/RequiredCpf";
import {useAppearance} from "./components/Appearance";
import {navigationTabFromSearch,type NavigationTab} from "./components/MainNavigation";
import {hasCupInvite} from "./features/cup";
import {supabase} from "./lib/supabase";
import {authRouteFromPath,rememberAccessDestination} from "./lib/auth-urls";
import {watchVerifiedAuth,type VerifiedUser} from "./lib/verified-auth";
import "./components/access-page.css";

const AdminDashboard=lazy(()=>import("./components/AdminDashboard").then(module=>({default:module.AdminDashboard})));
const SignedInApp=lazy(()=>import("./SignedInApp"));
const PublicRanking=lazy(()=>import("./components/PublicRanking").then(module=>({default:module.PublicRanking})));
const OpenBibleAbout=lazy(()=>import("./components/OpenBibleReader").then(module=>({default:module.OpenBibleAbout})));
const LaunchWebsite=lazy(()=>import("./components/LaunchWebsite"));
const CohortLab=lazy(()=>import("./components/CohortLab"));
const AnnualReadingCalendar=lazy(()=>import("./components/AnnualReadingCalendar"));
type GameTab="today"|NavigationTab;
type Tab=GameTab|"admin";

function Loading(){
 return <main className="access-public"><p role="status">Carregando seu acesso…</p></main>;
}

export default function App(){
 const path=typeof window==="undefined"?"/":window.location.pathname.replace(/\/$/,"");
 if(path==="/laboratorio/jornada")return <Suspense fallback={<p role="status">Carregando o laboratório…</p>}><CohortLab/></Suspense>;
 if(path==="/instalar"||path==="/privacidade"||path==="/creditos")return <Suspense fallback={<Loading/>}><LaunchWebsite page={path==="/privacidade"?"privacy":path==="/creditos"?"credits":"install"}/></Suspense>;
 if(path==="/calendario")return <Suspense fallback={<p role="status">Carregando calendário…</p>}><AnnualReadingCalendar/></Suspense>;
 if(path==="/sobre")return <Suspense fallback={<Loading/>}><OpenBibleAbout/></Suspense>;
 const authRoute=authRouteFromPath(path||"/");
 if(authRoute!=="none")return <AuthFlow route={authRoute}/>;
 return <SessionApp/>;
}
function currentRoute(){
 const search=new URLSearchParams(window.location.search);
 const auth=search.get("auth");
 const path=window.location.pathname.replace(/\/$/,"");
 const tab:Tab=path==="/admin"||search.get("tab")==="admin"?"admin":path==="/leitura"?"bible":auth&&!search.has("tab")?"profile":navigationTabFromSearch(window.location.search);
 return {tab,simulation:tab==="ranking"&&search.get("simulacao")==="1",auth};
}
const accessDestinations:Partial<Record<Tab,string>>={
 ranking:"o ranking oficial",studies:"seus estudos",bible:"a Bíblia",
 groups:"seus grupos",profile:"seu perfil",help:"a central de ajuda",support:"o suporte",admin:"a administração do LABGAME"
};
function SessionApp(){
 const [route,setRoute]=useState(()=>{
  const current=currentRoute();
  return hasCupInvite()&&!current.simulation&&current.tab!=="admin"?{...current,tab:"groups" as Tab}:current;
 });
 const {tab,simulation,auth:authQuery}=route;
 const appearance=useAppearance();
 const setTab=useCallback((next:GameTab)=>{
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
 if(user&&tab==="admin")return <Suspense fallback={<Loading/>}><AdminDashboard key={user.id} theme={appearance.theme} themeControl={appearance.control}/></Suspense>;
 // Give each account a fresh tree so in-flight updates from one session
 // cannot populate the next account's progress, invites or profile.
 if(user&&tab!=="admin")return <RequiredCpf key={user.id} themeControl={appearance.control}><Suspense fallback={<Loading/>}>
  <SignedInApp key={user.id} {...{tab,simulation,setTab,user,setUser,passwordRecoveryMode,setPasswordRecoveryMode}}
   theme={appearance.theme} themeControl={appearance.control}/>
 </Suspense></RequiredCpf>;
  if(simulation)return <main className="access-public">
   <header className="access-public-header"><a href="/" className="secondary-cta"><ArrowLeft size={17}/> Acesso ao app</a>{appearance.control}</header>
   <section className="game-panel ranking-panel" aria-label="Ranking">
    <Suspense fallback={<p role="status">Carregando simulação…</p>}><PublicRanking/></Suspense>
   </section>
  </main>;
  return <AccountAccess key={tab+String(authQuery)} initialMode={authQuery==="reset"?"reset":authQuery==="signup"&&tab!=="admin"?"signup":"login"} adminLogin={tab==="admin"}
   destination={tab!=="admin"&&hasCupInvite()?"seu convite":accessDestinations[tab]}
   themeControl={appearance.control}
   onBack={tab!=="journey"?()=>setTab("journey"):undefined}/>;
}
