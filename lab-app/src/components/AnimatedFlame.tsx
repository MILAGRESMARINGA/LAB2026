import type {CSSProperties} from "react";
import {Flame} from "lucide-react";
import {flameEnergy} from "../domain/flame-presentation";
import "./animated-flame.css";

export function AnimatedFlame({days=0,readingProgress,lifeRatio=1,ended=false,showDays=false,note}:{
 days?:number;readingProgress?:number;lifeRatio?:number;ended?:boolean;showDays?:boolean;note?:string;
}){
 const reading=readingProgress!==undefined;
 const {warmth,scale}=flameEnergy(days,readingProgress,lifeRatio,ended);
 const state=warmth===0?"gelada":warmth<1?"enfraquecida":"acesa";
 const baseLabel=reading?"Chama Viva acesa durante a leitura":`Chama Viva ${state} · ${days} ${days===1?"dia confirmado":"dias confirmados"}`;
 const label=note?baseLabel+" · "+note:baseLabel;
 return <span className={`animated-flame${reading?" animated-flame-reading":""}`} data-state={state}
  role="img" aria-label={label} title={label}
  style={{"--flame-scale":scale,"--flame-warmth":warmth} as CSSProperties}>
  <span className="animated-flame-frame" aria-hidden="true">
   <span className="animated-flame-shape"><Flame className="animated-flame-outer"/><Flame className="animated-flame-core"/></span>
   <span className="animated-flame-embers"><i/><i/><i/></span>
  </span>
  {showDays&&<strong aria-hidden="true">{days}</strong>}
 </span>;
}
