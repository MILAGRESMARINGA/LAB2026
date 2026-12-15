import "./help-center.css";
import "./main-navigation.css";
import {BookOpen,Compass,Trophy,Library,UserRound,Users} from 'lucide-react';
export const MAIN_TABS=[
 {id:'journey',label:'Jornada',icon:Compass},
 {id:'ranking',label:'Ranking',icon:Trophy},
 {id:'studies',label:'Estudos',icon:Library},
 {id:'bible',label:'Bíblia',icon:BookOpen},
 {id:'groups',label:'Grupos',icon:Users},
 {id:'profile',label:'Perfil',icon:UserRound}
] as const;
export type NavigationTab=typeof MAIN_TABS[number]['id']|'help'|'support';
export function navigationTabFromSearch(search:string):NavigationTab{
 const candidate=new URLSearchParams(search).get('tab');
 if(candidate==='help'||candidate==='support')return candidate;
 return MAIN_TABS.find(tab=>tab.id===candidate)?.id??'journey';
}
export function MainNavigation({activeTab,onNavigate}:{activeTab:NavigationTab;onNavigate?:(tab:NavigationTab)=>void}){
 const selectedTab=activeTab==='help'||activeTab==='support'?'profile':activeTab;
 return <nav className="game-bottom-nav game-main-navigation" aria-label="Menu LABGAME"><div className="main-navigation-brand" aria-hidden="true"><strong>LAB<span>GAME</span></strong><small>LEITURA ANUAL DA BÍBLIA</small></div>{MAIN_TABS.map(tab=>{
  const content=<><span className="lab-icon-face" aria-hidden="true"><tab.icon size={22}/></span><span>{tab.label}</span></>;
  return onNavigate?<button key={tab.id} data-tab={tab.id} type="button" className={selectedTab===tab.id?'active':''} aria-current={selectedTab===tab.id?'page':undefined} onClick={()=>onNavigate(tab.id)}>{content}</button>:<a key={tab.id} data-tab={tab.id} href={`/?tab=${tab.id}`} className={selectedTab===tab.id?'active':''} aria-current={selectedTab===tab.id?'page':undefined}>{content}</a>;
 })}<p className="main-navigation-caption">Um encontro diário<br/>com a Palavra.</p></nav>;
}
