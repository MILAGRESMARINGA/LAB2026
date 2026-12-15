import {useEffect,useRef,useState} from "react";
import {cup} from "../features/cup";
import "./cup-duels.css";

type Challenge={opponent:string;label:string;scope:string;period:string;context:string|null;start:string;source?:string};
type Game={id:string;name:string;status:string;mine:boolean;live:boolean;won:boolean;scope:string;period:string;reason?:string};
type Play=Game&{round:number;expires:string;serverNow?:string;correct:number;representing?:string;
 question?:{key:string;ref:string;prompt:string;options:string[]};
 review?:{right:boolean;hostRight:boolean;guestRight:boolean;ref:string;answer:string;why:string}};
type Inbox={games:Game[];total:number;correct:number;quizDone:boolean;pending:number};
const titles:Record<string,string>={world:"Individual",country:"Duelo anterior",state:"Duelo anterior",city:"Duelo anterior",church:"Igreja",gc:"Grupo",teams:"Liga de grupos",churches:"Igrejas",church_teams:"Grupos da igreja",coord:"Grupos da coordenação",day:"dia",week:"semana",month:"mês",quarter:"trimestre",year:"ano",all:"histórico"};
function status(g:Game){
 switch(g.status){
  case "offered":return g.mine?"Convite enviado":"Convite recebido";
  case "waiting":return "Aguardando a outra resposta";
  case "playing":return "Duelo em andamento";
  case "done":return g.won?"Você venceu!":"Vitória de "+g.name;
  case "void":return "Duelo sem efeito. O empate ou a participação mudou.";
  case "draw":return "Duelo anterior encerrado sem vencedor.";
  case "declined":return "Convite encerrado";
  default:return "Prazo esgotado";
 }
}
const endings:Record<string,string>={
 incorrect:"O primeiro erro decidiu a rodada.",
 first_error:"As duas respostas estavam erradas. A primeira resposta incorreta perdeu.",
 timeout:"Quem respondeu dentro do prazo venceu, mesmo com uma resposta incorreta.",
 forfeit:"A vitória foi concedida após a desistência.",
 standing:"A posição anterior decidiu o duelo porque não houve uma resposta que definisse o vencedor."
};
export function CupDuels({challenge,onChange}:{challenge?:Challenge;onChange:()=>void}){
 const [invite,setInvite]=useState(challenge);
 const [home,setHome]=useState<Inbox>();
 const [play,setPlay]=useState<Play>();
 const [page,setPage]=useState(0);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const seq=useRef(0);
 const foreground=useRef(false);
 const [clock,setClock]=useState(0);
 const [deadline,setDeadline]=useState(0);
 const displayedQuestion=useRef<string>();
 const [choice,setChoice]=useState<number>();
 async function send(action:string,args:Record<string,unknown>={},silent=false){
  if(silent&&foreground.current)return;
  const id=++seq.current;
  if(!silent){foreground.current=true;setBusy(true);setError("");}
  try{
   if(action==="home"){
    const h=await cup<Inbox>("duel_home",args);
    if(id!==seq.current)return;
    setHome(h);setPlay(undefined);setInvite(undefined);setPage(Number(args.page??0));
   }else{
    const g=await cup<Play>("duel_"+action,args);
    if(id!==seq.current)return;
    setPlay(g);setInvite(undefined);
    if(g.question?.key!==displayedQuestion.current){
     displayedQuestion.current=g.question?.key;
     setChoice(undefined);
    }
    if(g.serverNow&&g.expires){
     const received=performance.now();
     setClock(received);
     setDeadline(received+Math.max(0,Date.parse(g.expires)-Date.parse(g.serverNow)));
    }
    if(g.status==="done"||g.round===6&&g.status==="quiz"||["decline","accept"].includes(action))onChange();
   }
  }catch(e){
   if(id===seq.current&&!silent)setError(e instanceof Error?e.message:"Não foi possível atualizar o jogo.");
  }finally{if(id===seq.current){foreground.current=false;setBusy(false);}}
 }
 useEffect(()=>{
  if(!challenge)void send("home");
  return ()=>{seq.current++};
 },[]);
 const roundActive=play?.status==="playing"||play?.status==="waiting";
 const waiting=play?.status==="waiting";
 const shouldPoll=roundActive||play?.status==="offered"&&play.mine;
 const playId=play?.id;
 useEffect(()=>{
  if(!shouldPoll||!playId)return;
  let active=true;
  let pending=false;
  const timer=window.setInterval(()=>{
   if(!active||document.hidden||pending||foreground.current)return;
   pending=true;
   void send("show",{id:playId},true).finally(()=>{pending=false;});
  },roundActive?1250:3500);
  return ()=>{active=false;window.clearInterval(timer);};
 },[playId,shouldPoll,roundActive]);
 useEffect(()=>{
  if(!roundActive)return;
  const timer=window.setInterval(()=>setClock(performance.now()),150);
  return ()=>window.clearInterval(timer);
 },[roundActive]);
 const remaining=Math.ceil(Math.max(0,deadline-clock)/1000);
 const q=play?.question;
 const quiz=play?.status==="quiz";
 const review=play?.review;
 const previous=!!review&&!q&&!roundActive;
 const back=<button type="button" disabled={busy} onClick={()=>send("home")}>Meus duelos e perguntas</button>;
 return <section className="cup-duel" aria-label="Duelo da Palavra">
  {error&&<p role="alert">{error}</p>}
  {invite?<><h2>Desafiar {invite.label}</h2>
   <p>{titles[invite.scope]} · {titles[invite.period]}. Se houver leituras confirmadas em comum, vocês disputarão uma pergunta por rodada.</p>
   <p>O convite vale 24 horas. Cada rodada começa após o aceite e tem 30 segundos.</p>
   <button type="button" className="cup-primary" disabled={busy} onClick={()=>send("offer",invite)}>Enviar convite</button>{back}
  </>:play?<><h2>{quiz?"Perguntas do dia":play.name}</h2>
   {!quiz&&<><strong role="status">{status(play)}</strong>
    {play.representing&&<p>Você representa {play.representing}.</p>}
    {play.reason&&endings[play.reason]&&<p>{endings[play.reason]}</p>}
    {roundActive&&<div className="duel-clock">
     <strong role="timer" aria-label="Tempo restante da rodada">00:{String(remaining).padStart(2,"0")}</strong>
     <progress aria-label="Segundos restantes" value={remaining} max={30}/>
    </div>}
    {play.status==="offered"&&<>
     <p>Convite válido até {new Date(play.expires).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}.</p>
     {!play.mine&&<><p>Após aceitar, vocês têm 30 segundos por rodada. Se só uma pessoa responder, ela vence mesmo com uma resposta errada. Recusar concede a vitória ao desafiante.</p>
      <button type="button" className="cup-primary" disabled={busy} onClick={()=>send("accept",{id:play.id})}>Aceitar desafio</button></>}
     <button type="button" disabled={busy} onClick={()=>send("decline",{id:play.id})}>{play.mine?"Cancelar convite":"Recusar e ceder vitória"}</button>
    </>}
    {waiting&&<p>Sua resposta foi registrada. Aguarde o adversário ou o fim do prazo.</p>}
    {roundActive&&<button type="button" disabled={busy||remaining===0}
     onClick={()=>{if(window.confirm("Desistir concede a vitória ao adversário. Continuar?"))void send("decline",{id:play.id});}}>Desistir do duelo</button>}
    {roundActive&&remaining===0&&<p role="status">Tempo encerrado. Conferindo o resultado…</p>}
   </>}
   {quiz&&<strong>{play.round>5?"Concluído! ":""}{play.correct} de 5 acertos</strong>}
   {previous&&review?<div className="duel-review" role="status">
    <strong>{(quiz?review.right:play.mine?review.hostRight:review.guestRight)?"Você acertou!":"Vamos revisar?"} {review.answer}</strong>
    <p>{review.why}</p><small>{review.ref}</small>
    {quiz&&play.round<=5&&<button type="button" className="cup-primary" disabled={busy} onClick={()=>send("quiz")}>Próxima pergunta</button>}
   </div>:q&&<>
    <small>{quiz?"Pergunta "+play.round+" de 5":"Rodada "+play.round} · {q.ref}</small>
    <strong>{q.prompt}</strong>
    {q.options.map((name,i)=><button type="button" key={i} aria-pressed={choice===i} disabled={busy||!quiz&&remaining===0} onClick={()=>setChoice(i)}>{name}</button>)}
    <button type="button" className="cup-primary" disabled={busy||choice===undefined||!quiz&&remaining===0}
     onClick={()=>send(quiz?"mark":"answer",{id:play.id,key:q.key,pick:choice})}>Confirmar resposta</button>
   </>}
   {back}
  </>:home?<><h2>Duelo da Palavra</h2>
   <button type="button" className="cup-primary" disabled={busy} onClick={()=>send("quiz")}>
    {home.quizDone?"Resultado de hoje · "+home.correct+" de 5":"Responder às 5 perguntas do dia"}
   </button>
   <p>Após a leitura, cada acerto vale 5 pontos. Acerte as cinco e ganhe mais 10.</p>
   <strong>Meus duelos · {home.total}</strong>
   {!home.total&&<p>Se a pontuação for igual, convide o outro competidor pela classificação.</p>}
   {home.games.map(g=><button key={g.id} type="button" disabled={busy||g.status==="void"} onClick={()=>send("show",{id:g.id})}>
    {g.name} · {titles[g.scope]} · {titles[g.period]} · {status(g)}
   </button>)}
   {home.total>4&&<div className="duel-pager">
    <button type="button" disabled={busy||!page} onClick={()=>send("home",{page:page-1})}>Anterior</button>
    <span>{page+1} de {Math.ceil(home.total/4)}</span>
    <button type="button" disabled={busy||(page+1)*4>=home.total} onClick={()=>send("home",{page:page+1})}>Próxima</button>
   </div>}
   <button type="button" disabled={busy} onClick={()=>send("home",{page})}>Atualizar convites</button>
  </>:busy?<p role="status">Buscando duelos…</p>:back}
 </section>;
}

