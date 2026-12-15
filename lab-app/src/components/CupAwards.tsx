import {useEffect,useState} from "react";
import {Award,Gift,Trophy} from "lucide-react";
import {cup} from "../features/cup";
import {rankingCount,rankingPages} from "../domain/ranking-window";
import "./cup-awards.css";

const views={personal:"Meus prêmios",gallery:"Galeria",league:"Divisões dos GCs",cup:"Copa entre igrejas"};
const periods={day:"Dia",week:"Semana",month:"Mês",quarter:"Trimestre",year:"Ano"};
const levels=["Estreia","Esmeralda","Safira","Topázio","Ametista","Jaspe"];
type View=keyof typeof views;
type Period=keyof typeof periods;
type Row={title:string;position:number;label:string;score:number;starts:string;tier:number|null;projection:number;opened:boolean};
type Result={
 notice?:string;starts:string;ends:string;closed:boolean;older:boolean;
 rows?:Row[];total?:number;readings:number;target:number;title:string|null;
 position:number|null;points:number;opened:boolean;next:string;entries:number;entered:boolean;pastor:boolean;
};
function date(value:string){return value.split("-").reverse().join("/")}
function capacity(){return typeof window==="undefined"?3:Math.max(1,Math.min(6,Math.floor((window.innerHeight-550)/85)))}
function movement(row:Row,closed:boolean){
 const arrow=row.tier&&row.projection!==row.tier?(row.tier>row.projection?"Subiu":"Desceu"):"";
 return (row.tier?levels[row.tier]:"Estreia")+" → "+levels[row.projection]+(closed&&arrow?" · "+arrow:"");
}

export function CupAwards(){
 const [view,setView]=useState<View>("personal");
 const [period,setPeriod]=useState<Period>("week");
 const [offset,setOffset]=useState(0);
 const [page,setPage]=useState(0);
 const [size,setSize]=useState(capacity);
 const [retry,setRetry]=useState(0);
 const [result,setResult]=useState<Result>();
 const [pending,setPending]=useState(true);
 const [error,setError]=useState("");
 const [saving,setSaving]=useState(false);
 useEffect(()=>{
  const resize=()=>{setSize(capacity());setPage(0)};
  window.addEventListener("resize",resize);
  return ()=>window.removeEventListener("resize",resize);
 },[]);
 useEffect(()=>{
  let active=true;
  setPending(true);setResult(undefined);setError("");
  void cup<Result>("award_view",{view,period,offset,page,size}).then(data=>{
   if(active){setResult(data);setPending(false)}
  }).catch(e=>{if(active){setError(e instanceof Error?e.message:"Falha ao carregar.");setPending(false)}});
  return ()=>{active=false};
 },[view,period,offset,page,size,retry]);
 async function submit(action:string){
  if(!result||saving)return;
  setSaving(true);setError("");
  try{
   await cup<Result>(action,{view,period,offset,page,size,enter:!result.entered,starts:result.next});
   setRetry(x=>x+1);
  }catch(e){setError(e instanceof Error?e.message:"Tente novamente.")}
  finally{setSaving(false)}
 }
 function change(next:View,p:Period){
  setResult(undefined);setOffset(0);setPage(0);setView(next);setPeriod(p);
 }
 function move(n:number){setOffset(n);setPage(0);setResult(undefined)}
 const total=result?.total??0;
 const contest=view==="league"||view==="cup";
 const pages=contest?rankingPages(total,size):Math.ceil(total/size);
 return <section className="cup-prizes" aria-label="Temporadas e prêmios">
  <div className="prize-select">
   <label>Competição
    <select value={view} disabled={saving} onChange={e=>change(e.target.value as View,period)}>
     {Object.entries(views).map(([k,label])=><option key={k} value={k}>{label}</option>)}
    </select>
   </label>
   {view==="personal"&&<label>Período
    <select disabled={saving} value={period} onChange={e=>change(view,e.target.value as Period)}>
     {Object.entries(periods).map(([k,label])=><option key={k} value={k}>{label}</option>)}
    </select>
   </label>}
  </div>
  {pending&&<p role="status">Consultando temporadas…</p>}
  {error&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button></div>}
  {result?.notice?<p>{result.notice}</p>:result&&<>
   {view!=="gallery"&&<>
    <p className="prize-date">{date(result.starts)}{result.ends!==result.starts&&" a "+date(result.ends)}</p>
    {(result.older||offset>0)&&<div className="prize-controls">
     <button type="button" disabled={saving||!result.older} onClick={()=>move(offset+1)}>‹ Anterior</button>
     <button type="button" disabled={saving||!offset} onClick={()=>move(offset-1)}>Seguinte ›</button>
    </div>}
   </>}
   {view==="personal"?<>
    <article className="prize-card">
     {result.title?<Trophy size={30} aria-hidden="true"/>:<Award size={30} aria-hidden="true"/>}
     <strong>{result.title??(result.closed?"Temporada encerrada":"Minha meta de leitura")}</strong>
     <progress max={result.target} value={Math.min(result.readings,result.target)} aria-label="Meta de leitura"/>
     <span>{result.readings} {result.readings===1?"dia":"dias"} · Meta de {result.target} {result.target===1?"dia":"dias"} · {result.points} pontos</span>
     {result.position&&result.points>0&&<span>{result.position}º lugar no individual</span>}
     {result.title&&!result.closed&&<span>Meta atingida. Volte após o encerramento para guardar o prêmio.</span>}
     {result.title&&result.closed&&<span>Prêmio guardado na Galeria.</span>}
     {period==="week"&&result.title&&result.closed&&(result.opened?
      <span>Você ganhou o selo Semeador da Semana!</span>:
      <button type="button" className="cup-primary" disabled={saving} onClick={()=>void submit("award_open")}><Gift size={19} aria-hidden="true"/> Abrir baú</button>)}
    </article>
    <details><summary>Como conquistar prêmios?</summary>
     <p>Conclua a leitura em 1 dia, 4 dias da semana, 15 do mês, 45 do trimestre ou 180 do ano. Termine o plano para ganhar a coroa anual.</p>
     <p>Consulte a temporada anterior para registrar a conquista. Os prêmios são virtuais e não alteram o XP.</p>
    </details>
   </>:<>
    {view==="cup"&&<details>
     <summary>Próxima copa · {result.entries} inscrições</summary>
     <p>Começa em {date(result.next)}. O pastor de cada igreja verificada pode inscrevê-la até a véspera. A copa exige duas igrejas com pontuação positiva.</p>
     {result.pastor&&<button type="button" disabled={saving} onClick={()=>void submit("award_register")}>{result.entered?"Cancelar inscrição da igreja":"Inscrever minha igreja"}</button>}
    </details>}
    {view==="league"&&<details><summary>Divisão atual → {result.closed?"Resultado":"Projeção"}</summary>
     <p>A classificação mensal define a próxima divisão. Esmeralda até 20º, Safira até 50º, Topázio até 90º, Ametista até 140º e Jaspe a seguir. Os nomes são inspirados nas pedras de Apocalipse 21:19–20. Empates preservam a mesma posição. Cada GC precisa de 3 leitores inscritos e pontuação positiva.</p>
    </details>}
    {!result.total&&<p>{view==="gallery"?"Consulte uma temporada encerrada em Meus prêmios para guardar suas conquistas.":view==="cup"?"Ainda sem duas igrejas elegíveis nesta copa.":"Ainda não há GCs elegíveis nesta temporada."}</p>}
    <ol className="prize-list">
     {(contest?result.rows?.slice(0,Math.max(0,rankingCount(total)-page*size)):result.rows)?.map((row,i)=><li key={i}>
      {view==="gallery"?<>
       <strong>{row.opened?"Selo Semeador da Semana":row.title}</strong>
       <span>{date(row.starts)} · {row.position}º no individual</span>
      </>:<>
       <strong>{row.position}º · {row.label}</strong>
       <span>{row.score.toLocaleString("pt-BR")} pontos {view==="league"?movement(row,result.closed):result.closed&&row.position===1?"· Campeã":""}</span>
      </>}
     </li>)}
    </ol>
    {pages>1&&<div className="prize-controls">
     <button type="button" disabled={saving||page===0} onClick={()=>setPage(page-1)}>Voltar</button>
     <span aria-live="polite">{page+1} de {pages}</span>
     <button type="button" disabled={saving||page+1>=pages} onClick={()=>setPage(page+1)}>Avançar</button>
    </div>}
   </>}
  </>}
 </section>;
}
