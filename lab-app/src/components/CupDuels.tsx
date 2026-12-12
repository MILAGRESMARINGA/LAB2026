import {useEffect,useRef,useState} from "react";
import {cup} from "../features/cup";
import "./cup-duels.css";

type Challenge={opponent:string;label:string;scope:string;period:string;context:string|null;start:string};
type Game={id:string;name:string;status:string;mine:boolean;live:boolean;won:boolean;scope:string;period:string};
type Play=Game&{round:number;expires:string;correct:number;
 question?:{key:string;ref:string;prompt:string;options:string[]};
 review?:{right:boolean;hostRight:boolean;guestRight:boolean;ref:string;answer:string;why:string}};
type Inbox={games:Game[];total:number;correct:number;quizDone:boolean;pending:number};
const titles:Record<string,string>={world:"Mundial",country:"País",state:"Estado",city:"Cidade",church:"Igreja",gc:"GC",day:"dia",week:"semana",month:"mês",quarter:"trimestre",year:"ano",all:"histórico"};
function status(g:Game){
 switch(g.status){
  case "offered":return g.mine?"Convite enviado":"Convite recebido";
  case "waiting":return "Aguardando a outra resposta";
  case "playing":return "Duelo em andamento";
  case "done":return g.won?"Você venceu!":"Vitória de "+g.name;
  case "void":return "Duelo sem efeito. O empate ou a participação mudou.";
  case "draw":return "Empate mantido. Todas as perguntas foram usadas.";
  case "declined":return "Convite encerrado";
  default:return "Prazo esgotado";
 }
}
export function CupDuels({challenge,onChange}:{challenge?:Challenge;onChange:()=>void}){
 const [invite,setInvite]=useState(challenge);
 const [home,setHome]=useState<Inbox>();
 const [play,setPlay]=useState<Play>();
 const [page,setPage]=useState(0);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const seq=useRef(0);
 const [dismissed,setDismissed]=useState("");
 const [choice,setChoice]=useState<number>();
 async function send(action:string,args:Record<string,unknown>={},silent=false){
  const id=++seq.current;
  if(!silent)setBusy(true);
  setError("");
  try{
   if(action==="home"){
    const h=await cup<Inbox>("duel_home",args);
    if(id!==seq.current)return;
    setHome(h);setPlay(undefined);setInvite(undefined);setPage(Number(args.page??0));
   }else{
    const g=await cup<Play>("duel_"+action,args);
    if(id!==seq.current)return;
    setPlay(g);setInvite(undefined);setChoice(undefined);
    if(g.status==="done"||g.round===6&&g.status==="quiz"||["decline","accept"].includes(action))onChange();
   }
  }catch(e){
   if(id===seq.current)setError(e instanceof Error?e.message:"Não foi possível atualizar o jogo.");
  }finally{if(id===seq.current)setBusy(false)}
 }
 useEffect(()=>{
  if(!challenge)void send("home");
  return ()=>{seq.current++};
 },[]);
 const waiting=play&&(play.status==="waiting"||play.status==="offered"&&play.mine);
 useEffect(()=>{
  if(!waiting||!play?.live||busy||error)return;
  const timer=setTimeout(()=>{void send("show",{id:play.id},true)},5000);
  return ()=>clearTimeout(timer);
 },[play,busy,error]);
 const q=play?.question;
 const quiz=play?.status==="quiz";
 const review=play?.review;
 const key=play?.id+"-"+play?.round;
 const previous=!!review&&(!q||!quiz&&dismissed!==key);
 const back=<button type="button" disabled={busy} onClick={()=>send("home")}>Meus duelos e perguntas</button>;
 return <section className="cup-duel" aria-label="Duelo da Palavra">
  {error&&<p role="alert">{error}</p>}
  {invite?<><h2>Desafiar {invite.label}</h2>
   <p>{titles[invite.scope]} · {titles[invite.period]}. Vocês responderão às mesmas perguntas sobre capítulos lidos pelos dois. Quem acertar quando o outro errar vence. A velocidade não conta.</p>
   <p>O convite vale 24 horas. Depois do aceite, vocês terão uma hora ao vivo ou 24 horas no modo livre. Se o empate mudar, o duelo perde efeito.</p>
   <button type="button" className="cup-primary" disabled={busy} onClick={()=>send("offer",{...invite,live:false})}>Convidar para 24 horas</button>
   <button type="button" disabled={busy} onClick={()=>send("offer",{...invite,live:true})}>Convidar ao vivo</button>{back}
  </>:play?<><h2>{quiz?"Perguntas do dia":play.name}</h2>
   {!quiz&&<><strong role="status">{status(play)}</strong>
    {["offered","playing","waiting"].includes(play.status)&&<p>{play.live?"Ao vivo":"Modo livre"} · Até {new Date(play.expires).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}</p>}
    {play.status==="offered"&&<>
     {!play.mine&&<><p>Perguntas sobre leituras em comum. Quem acertar quando o outro errar vence. Tempo de jogo após aceitar — {play.live?"uma hora":"24 horas"}.</p>
      <button type="button" className="cup-primary" disabled={busy} onClick={()=>send("accept",{id:play.id})}>Aceitar desafio</button></>}
     <button type="button" disabled={busy} onClick={()=>send("decline",{id:play.id})}>{play.mine?"Cancelar convite":"Recusar convite"}</button>
    </>}
    {waiting&&<><p>{play.live?"A tela será atualizada automaticamente.":"Você pode voltar depois para ver o resultado."}</p>
     <button type="button" disabled={busy} onClick={()=>send("show",{id:play.id})}>Atualizar agora</button></>}
   </>}
   {quiz&&<strong>{play.round>5?"Concluído! ":""}{play.correct} de 5 acertos</strong>}
   {previous&&review?<div className="duel-review" role="status">
    <strong>{(quiz?review.right:play.mine?review.hostRight:review.guestRight)?"Você acertou!":"Vamos revisar?"} {review.answer}</strong>
    <p>{review.why}</p><small>{review.ref}</small>
    {quiz&&play.round<=5&&<button type="button" className="cup-primary" disabled={busy} onClick={()=>send("quiz")}>Próxima pergunta</button>}
    {!quiz&&q&&<button type="button" className="cup-primary" onClick={()=>setDismissed(key)}>Próxima rodada</button>}
   </div>:q&&<>
    <small>{quiz?"Pergunta "+play.round+" de 5":"Rodada "+play.round} · {q.ref}</small>
    <strong>{q.prompt}</strong>
    {q.options.map((name,i)=><button type="button" key={i} aria-pressed={choice===i} disabled={busy} onClick={()=>setChoice(i)}>{name}</button>)}
    <button type="button" className="cup-primary" disabled={busy||choice===undefined}
     onClick={()=>send(quiz?"mark":"answer",{id:play.id,key:q.key,pick:choice})}>Confirmar resposta</button>
   </>}
   {back}
  </>:home?<><h2>Duelo da Palavra</h2>
   <button type="button" className="cup-primary" disabled={busy} onClick={()=>send("quiz")}>
    {home.quizDone?"Resultado de hoje · "+home.correct+" de 5":"Responder às 5 perguntas do dia"}
   </button>
   <p>Após a leitura, cada acerto vale 5 pontos. Acerte as cinco e ganhe mais 10.</p>
   <strong>Meus duelos · {home.total}</strong>
   {!home.total&&<p>Em caso de empate no pódio, convide outro leitor pela classificação.</p>}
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
