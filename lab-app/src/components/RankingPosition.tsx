import {Medal} from "lucide-react";

type Props={
 label:string;place?:number|null;score?:string;name?:string;empty?:string;onReveal?:()=>void;
};
export function RankingPosition({label,place,score,name,empty="Sem colocação neste placar",onReveal}:Props){
 return <aside className="ranking-position" aria-label={label}>
  <span className="lab-icon-face" aria-hidden="true"><Medal/></span>
  <div><small>{label}</small><strong>{place?place.toLocaleString("pt-BR")+"º lugar":empty}</strong>
   {name&&<span>{name}</span>}
  </div>
  {score&&<b>{score}</b>}
  {onReveal&&<button type="button" onClick={onReveal}>Ver na lista</button>}
 </aside>;
}
