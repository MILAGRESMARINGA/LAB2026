import type {ReactNode} from "react";
import {ChevronRight} from "lucide-react";

export type CompetitionRow={
 key:string|number;place:number|null;name:string;note?:string;mine?:boolean;
 days?:number|null;points:number|null;onOpen?:()=>void;openLabel?:string;
};
export const competitionNumber=(value:number)=>value.toLocaleString("pt-BR");

export function CompetitionTable({rows,label,entity="Participante",daysLabel}:{
 rows:CompetitionRow[];label:string;entity?:string;daysLabel?:string;
}){
 return <div className="competition-table-wrap">
  <table className="competition-table" aria-label={label}>
   <thead><tr><th scope="col">Pos.</th><th scope="col">{entity}</th>
    {daysLabel&&<th scope="col" className="competition-days">{daysLabel}</th>}<th scope="col">Pontos</th>
   </tr></thead>
   <tbody>{rows.map(row=><tr key={row.key} data-mine={Boolean(row.mine)} data-openable={Boolean(row.onOpen)}>
    <td className="competition-place">{row.place!==null?<span data-medal={row.place<=3?row.place:undefined} aria-label={row.place+"º lugar"}>{row.place}º</span>:<span aria-label="Sem classificação">—</span>}</td>
    <th scope="row">
     {row.onOpen?<button type="button" className="competition-name-button" onClick={row.onOpen} aria-label={row.openLabel??"Ver desempenho de "+row.name}>
      <span><strong>{row.name}</strong>{row.note&&<small>{row.note}</small>}</span><ChevronRight size={16} aria-hidden="true"/>
     </button>:<span className="competition-name"><strong>{row.name}</strong>{row.note&&<small>{row.note}</small>}</span>}
    </th>
    {daysLabel&&<td className="competition-days">{row.days==null?<span aria-label="Não compartilhado">—</span>:competitionNumber(row.days)}</td>}
    <td className="competition-points">{row.points===null?<small>Não exibidos</small>:<strong>{competitionNumber(row.points)}<small> pontos</small></strong>}</td>
   </tr>)}</tbody>
  </table>
 </div>;
}

export function CompetitionRules({global=false,children}:{global?:boolean;children?:ReactNode}){
 return <details className="competition-rules">
  <summary>{global?"Como funciona o ranking global?":"Como funciona a pontuação?"}</summary>
  {global?<p>O ranking global tem pontuação própria por dia: 100 pela leitura, 20 no prazo, 15 por estudo, 10 por vídeo e 5 por acerto no quiz (mais 10 se acertar as cinco perguntas). A inscrição é voluntária.</p>:
   <><p><strong>100 pontos</strong> por dia de leitura concluído + <strong>20 pontos</strong> se concluir dentro do prazo. Não são pontos de XP, nem XP de uma turma.</p>
   <p>A classificação considera mais pontos e, em seguida, mais dias lidos. Empates permanecem quando ambos são iguais.</p></>}
  {children}
 </details>;
}
