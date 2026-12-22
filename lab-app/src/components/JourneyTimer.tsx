import {useEffect,useMemo,useRef,useState} from "react";
import {Clock3} from "lucide-react";
import "./journey-timer.css";

export type JourneyTiming={kind:"wait"|"reading"|"grace"|"rescue";remainingMs:number};

export function parseJourneyTime(iso?:string|null):number|null{
 const result=iso?Date.parse(iso):NaN;
 return Number.isFinite(result)?result:null;
}

/** The device only measures elapsed time. Changing its date does not move a server deadline. */
export function useJourneyNow(serverAt?:string|null){
 const sample=useMemo(()=>{
  const time=parseJourneyTime(serverAt);
  return time===null?null:{time,received:performance.now()};
 },[serverAt]);
 const [,pulse]=useState(0);
 useEffect(()=>{
  if(!sample)return;
  const update=()=>pulse(n=>n+1);
  const interval=window.setInterval(update,1000);
  document.addEventListener("visibilitychange",update);
  return()=>{
   window.clearInterval(interval);
   document.removeEventListener("visibilitychange",update);
  };
 },[sample]);
 return sample?sample.time+Math.max(0,performance.now()-sample.received):null;
}

export function useRefreshAtJourneyTime(at:number|null,now:number|null,refresh?:()=>void|Promise<void>){
 const refreshed=useRef<number|null>(null);
 useEffect(()=>{
  if(at===null||now===null||now<at||!refresh||refreshed.current===at)return;
  refreshed.current=at;
  void refresh();
 },[at,now,refresh]);
}

export function formatJourneyDuration(ms:number){
 const seconds=Math.max(0,Math.ceil(ms/1000));
 const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),remainder=seconds%60;
 const elapsed=[hours,minutes,remainder].map(n=>String(n).padStart(2,"0")).join(":");
 const spoken=hours+" h "+minutes+" min "+remainder+" s";
 return {elapsed,spoken};
}

const labels={wait:"Próxima etapa em",reading:"Tempo para concluir a leitura",grace:"Carência para concluir a leitura",rescue:"Prazo de recuperação com vida"};

export function JourneyTimer({timing,compact=false}:{timing:JourneyTiming;compact?:boolean}){
 const label=labels[timing.kind];
 const duration=formatJourneyDuration(timing.remainingMs);
 return <div className="journey-timer" data-kind={timing.kind}>
  <Clock3 size={21} aria-hidden="true"/>
  <span>
   <span className="journey-timer-label" aria-hidden="true">{compact?{wait:"Próxima etapa",reading:"Tempo restante",grace:"Carência",rescue:"Recuperação"}[timing.kind]:label}</span>
   <strong role="timer" aria-label={label+" "+duration.spoken}>{duration.elapsed}</strong>
  </span>
 </div>;
}
