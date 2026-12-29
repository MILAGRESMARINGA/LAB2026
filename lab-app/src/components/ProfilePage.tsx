import {useId,useRef,useState,type KeyboardEvent,type ReactNode} from "react";
import {ArrowRight,Award,BookOpen,ChevronDown,Flame,Trophy} from "lucide-react";
import "./profile.css";

const tabs=[{id:"journey",label:"Minha Jornada"},{id:"account",label:"Conta"}] as const;
const milestones=[1,7,30,100,180,365];
type ProfileTab=(typeof tabs)[number]["id"];

type Props={
 displayName:string;
 email:string;
 level:string;
 activeDays:number;
 bestDays:number;
 totalXP:number;
 onPerformance:()=>void;
 scoreDetails:ReactNode;
 classicJourney:ReactNode;
 account:ReactNode;
};

export function ProfileDisclosure({title,icon,children}:{title:string;icon:ReactNode;children:ReactNode}){
 return <details className="profile-disclosure ps-section">
  <summary><span>{icon}{title}</span><ChevronDown size={18} aria-hidden="true"/></summary>
  <div className="profile-disclosure-body">{children}</div>
 </details>;
}

export function ProfilePage({displayName,email,level,activeDays,bestDays,totalXP,onPerformance,scoreDetails,classicJourney,account}:Props){
 const [tab,setTab]=useState<ProfileTab>("journey");
 const id=useId();
 const buttons=useRef<Partial<Record<ProfileTab,HTMLButtonElement|null>>>({});
 const initials=displayName.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]||"").join("").toLocaleUpperCase("pt-BR");
 function moveTab(event:KeyboardEvent<HTMLButtonElement>,active:ProfileTab){
  let next:ProfileTab;
  switch(event.key){
   case "Home":next="journey";break;
   case "End":next="account";break;
   case "ArrowLeft":
   case "ArrowRight":next=active==="journey"?"account":"journey";break;
   default:return;
  }
  event.preventDefault();
  setTab(next);
  buttons.current[next]?.focus();
 }

 return <section className="profile-page" aria-label="Perfil">
  <header className="profile-header">
   <div className="profile-avatar" aria-hidden="true">{initials||"L"}</div>
   <div className="profile-header-identity"><h1>{displayName}</h1><p>{email}</p></div>
   <span className="profile-level-badge" aria-label={"Nível atual: "+level}><Award size={15} aria-hidden="true"/>{level}</span>
  </header>
  <div className="profile-tabs" role="tablist" aria-label="Seções do perfil">
   {tabs.map(item=><button key={item.id} type="button" role="tab" id={id+"-tab-"+item.id}
    aria-selected={tab===item.id} aria-controls={id+"-panel-"+item.id} tabIndex={tab===item.id?0:-1}
    ref={button=>{buttons.current[item.id]=button}} onClick={()=>setTab(item.id)} onKeyDown={event=>moveTab(event,item.id)}>
    {item.label}
   </button>)}
  </div>
  <div className="profile-tabpanel" role="tabpanel" id={id+"-panel-journey"} aria-labelledby={id+"-tab-journey"} hidden={tab!=="journey"}>
   <section className="profile-level-card" aria-label="Progresso da jornada">
    <div className="profile-current-level">
     <span className="profile-level-icon"><Trophy size={24} aria-hidden="true"/></span>
     <div><p>Nível atual</p><h2>{level}</h2></div>
    </div>
    <dl className="profile-metrics">
     <div><dt><Flame size={16} aria-hidden="true"/> Constância</dt><dd>{activeDays.toLocaleString("pt-BR")}</dd></div>
     <div><dt><Trophy size={16} aria-hidden="true"/> Recorde</dt><dd>{bestDays.toLocaleString("pt-BR")}</dd></div>
     <div><dt><Award size={16} aria-hidden="true"/> XP da conta</dt><dd>{totalXP.toLocaleString("pt-BR")}</dd></div>
    </dl>
    <button className="profile-performance" type="button" onClick={onPerformance}>Meu desempenho<ArrowRight size={18} aria-hidden="true"/></button>
   </section>
   <section className="profile-milestones" aria-labelledby={id+"-milestones"}>
    <h2 id={id+"-milestones"}>Meus marcos</h2>
    <ul className="milestone-list">
     {milestones.map(goal=><li className={"milestone "+(bestDays>=goal?"earned":"")} key={goal}>
      <Award size={18} aria-hidden="true"/>
      <span>{goal===365?"Bíblia completa":goal===1?"1 dia seguido":goal+" dias seguidos"}</span>
      <strong>{bestDays>=goal?"Conquistado":"Bloqueado"}</strong>
     </li>)}
    </ul>
   </section>
   <ProfileDisclosure title="Como ganho XP?" icon={<BookOpen size={19} aria-hidden="true"/>}>{scoreDetails}</ProfileDisclosure>
   <ProfileDisclosure title="Trilha clássica e conquistas" icon={<Award size={19} aria-hidden="true"/>}>{classicJourney}</ProfileDisclosure>
  </div>
  <div className="profile-tabpanel" role="tabpanel" id={id+"-panel-account"} aria-labelledby={id+"-tab-account"} hidden={tab!=="account"}>
   {account}
  </div>
 </section>;
}
