import {useEffect,useState} from "react";
import {cup} from "../features/cup";
import {RANKING_PAGE_SIZE,rankingPages} from "../domain/ranking-window";
import {Enrollment,Period,type Region} from "./CompetitionControls";
import {RankingPosition} from "./RankingPosition";

type Standing={name:string;place:number;score:number;mine:boolean};
type Board={entries:Standing[];page:number;total:number;mine:{name:string;place:number;score:number;page:number}|null};
const points=(score:number)=>score.toLocaleString("pt-BR")+(score===1?" ponto":" pontos");

export function GlobalRanking(){
 const [period,setPeriod]=useState("month");
 const [page,setPage]=useState(0);
 const [revision,refresh]=useState(0);
 const [editing,setEditing]=useState(false);
 const [data,setData]=useState<{board:Board;me:Region|null}>();
 const [error,setError]=useState("");

 useEffect(()=>{
  let current=true;
  setData(undefined);setError("");
  void Promise.all([
   cup<Board>("board",{scope:"world",period,page,size:RANKING_PAGE_SIZE}),
   cup<{me:Region|null}>("home"),
  ]).then(([board,home])=>{if(current)setData({board,me:home.me})})
   .catch(e=>{if(current)setError(e instanceof Error?e.message:"Não foi possível carregar a classificação.")});
  return()=>{current=false};
 },[page,period,revision]);

 if(editing&&data)return <section className="cup-stack">
  <button type="button" className="community-back" onClick={()=>setEditing(false)}>Voltar ao Global</button>
  <Enrollment me={data.me} done={()=>{setEditing(false);setPage(0);refresh(n=>n+1)}}/>
 </section>;
 const board=data?.board;
 const pages=rankingPages(board?.total??0);
 return <section className="cup-stack" aria-label="Classificação global">
  <h2>Ranking individual global</h2>
  <div className="cup-filters"><Period value={period} change={value=>{setPeriod(value);setPage(0)}}/></div>
  {error?<><p role="alert">{error}</p><button onClick={()=>refresh(n=>n+1)}>Tentar novamente</button></>
   :!board?<p role="status">Carregando classificação…</p>:<>
    {board.mine&&<RankingPosition label="Sua posição global" place={board.mine.place} name={board.mine.name} score={points(board.mine.score)}
     onReveal={board.mine.page<pages&&board.mine.page!==board.page?()=>setPage(board.mine!.page):undefined}/>}
    <button type="button" className={data?.me?"community-back":"cup-primary"} onClick={()=>setEditing(true)}>
     {data?.me?"Minha inscrição":"Participar do ranking global"}</button>
    {board.total===0?<p>Ainda não há leitores inscritos neste período.</p>:<>
     <h3>Top 100</h3>
     <ol className="community-standing" aria-label="Leitores do ranking global">
      {board.entries.map(row=><li key={row.name} value={row.place} data-mine={row.mine}>
       <span>{row.place}º</span><strong>{row.name}{row.mine&&<small>Você</small>}</strong><b>{points(row.score)}</b>
      </li>)}
     </ol>
     {pages>1&&<nav className="community-actions" aria-label="Páginas do ranking global">
      <button disabled={board.page===0} onClick={()=>setPage(board.page-1)}>Anterior</button>
      <span>{board.page+1} de {pages}</span>
      <button disabled={board.page+1>=pages} onClick={()=>setPage(board.page+1)}>Próxima</button>
     </nav>}
    </>}
   </>}
 </section>;
}
