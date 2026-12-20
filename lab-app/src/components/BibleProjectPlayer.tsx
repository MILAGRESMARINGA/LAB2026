import "./panorama.css";
import {lazy,Suspense,useEffect,useRef,useState} from "react";
import type MuxPlayerElement from "@mux/mux-player";
import {formatVideoTime,type VideoWatchState} from "../domain/video-watch";
const MuxPlayer=lazy(()=>import("@mux/mux-player-react"));
// A stale initialization must finish before a new one can rotate the server token.
let beginQueue:Promise<unknown>=Promise.resolve();
import {CheckCircle2,ExternalLink,Expand,Video,X} from "lucide-react";
import {type BibleProjectResource} from "../domain/bibleproject";
import {supabase} from "../lib/supabase";

import {embeddedPlayer,videoKeyFromUrl} from "../domain/bibleproject-embeds";
export {embeddedPlayer,videoKeyFromUrl} from "../domain/bibleproject-embeds";
const v2Enabled=import.meta.env.VITE_LAB_V2_READY==="true";
async function watch(payload:Record<string,unknown>){
 const request=supabase!.rpc("lab_video_watch",payload);
 const abort=new AbortController();
 const timeout=setTimeout(()=>abort.abort(),10000);
 try{return await (request.abortSignal?.(abort.signal)??request)}
 finally{clearTimeout(timeout)}
}
export function BibleProjectPlayer({resource,book,signedIn,onClose,onBonus,onRecorded,runId=null}:{resource:BibleProjectResource;book:string;signedIn:boolean;onClose:()=>void;onRecorded?:()=>void;onBonus:(total:number)=>void;runId?:string|null}){
 const containerRef=useRef<HTMLDivElement>(null);
 const frameRef=useRef<HTMLDivElement>(null);
 const playerRef=useRef<MuxPlayerElement>(null);
 const [session,setSession]=useState<VideoWatchState|null>(null);
 const sessionRef=useRef<VideoWatchState|null>(null);
 const [message,setMessage]=useState("");
 const [retry,retryValidation]=useState(0);
 const [busy,setBusy]=useState(false);
 const [answers,setAnswers]=useState<Record<string,number>>({});
 const [feedback,setFeedback]=useState<string[]>([]);
 const sequence=useRef(0);
 const [expanded,expand]=useState(false);
 const [receipt,showReceipt]=useState("");
 const [copied,copyStatus]=useState("");
 const recordedRef=useRef(onRecorded);recordedRef.current=onRecorded;
 const closeRef=useRef(onClose);closeRef.current=onClose;
 const initialized=useRef(false);
 const blocked=useRef(false);
 const ending=useRef(false);
 const repairs=useRef(0);
 const terminal=useRef(0);
 const quizRef=useRef<HTMLFormElement>(null);
 const dismissRef=useRef<HTMLButtonElement>(null);
 const visible=useRef(true);
 const alive=useRef(false);
 const generation=useRef(0);
 const tickPending=useRef(false);
 const seeking=useRef(false);
 const queue=useRef(Promise.resolve());
 const key=videoKeyFromUrl(resource.url);
 const source=embeddedPlayer(resource,book);
 const playbackId=source.exact?source.src.split("/").pop():undefined;
 const publish=(state:VideoWatchState)=>{
  const first=state.already_awarded&&!sessionRef.current?.already_awarded;
  sessionRef.current=state;setSession(state);
  if(first)recordedRef.current?.();
 };
 const leaveScreen=()=>{
  expand(false);
  if(document.fullscreenElement&&containerRef.current?.contains(document.fullscreenElement))
   void document.exitFullscreen?.().catch(()=>undefined);
 };
 const fullscreen=()=>{
  const frame=frameRef.current;
  if(!frame)return;
  visible.current=true;
  expand(true);
  const native=(playerRef.current as unknown as {media?:{webkitEnterFullscreen?:()=>void}}|null)?.media;
  // Request directly in the tap handler. The expanded frame also works without native fullscreen.
  try{
   if(frame.requestFullscreen)void frame.requestFullscreen().catch(()=>undefined);
   else native?.webkitEnterFullscreen?.();
  }catch{/* Keep the viewport fallback. */}
 };
 useEffect(()=>{
  const changed=()=>expand(document.fullscreenElement===frameRef.current);
  document.addEventListener("fullscreenchange",changed);
  return()=>document.removeEventListener("fullscreenchange",changed);
 },[]);
 const resumeOnce=()=>{
  const player=playerRef.current, state=sessionRef.current;
  if(initialized.current||!player||!state?.ready||player.readyState<1)return;
  initialized.current=true;
  if(state.playback_complete||state.already_awarded)return;
  if(state.next_position>0||player.currentTime>0.15)player.currentTime=Math.max(0,state.next_position-0.1);
 };
 const stopValidation=()=>{
  blocked.current=true;
  playerRef.current?.pause();
  leaveScreen();
  setMessage("Validação interrompida. Reconecte para retomar do último trecho salvo.");
 };
 const eligibleContext=signedIn&&(!v2Enabled||Boolean(runId));
 // Serialize progress and pause messages: a delayed heartbeat must never arrive after a pause.
 const send=(action:"tick"|"pause"|"ended"|"quiz",position=playerRef.current?.currentTime??0)=>{
  const token=sessionRef.current?.session_id;
  if(blocked.current||!supabase||!eligibleContext||!token||!sessionRef.current?.ready||sessionRef.current.already_awarded||(sessionRef.current.playback_complete&&action!=="quiz"))return Promise.resolve();
  const version=generation.current;
  if(action==="tick"&&tickPending.current)return queue.current;
  if(action==="tick")tickPending.current=true;
  if(action==="ended"&&ending.current)return queue.current;
  if(action==="ended")ending.current=true;
  const seq=++sequence.current;
  const submittedAnswers=action==="quiz"?{...answers}:null;
  queue.current=queue.current.then(async()=>{
   if(blocked.current||!alive.current||version!==generation.current||token!==sessionRef.current?.session_id||sessionRef.current.already_awarded||(sessionRef.current.playback_complete&&action!=="quiz"))return;
   const {data,error}=await watch({p_video_key:key,p_run:v2Enabled?runId:null,p_action:action,p_position:position,p_sequence:seq,p_answers:submittedAnswers,p_session:token});
   if(!alive.current||version!==generation.current||token!==sessionRef.current?.session_id)return;
   if(error||!data){stopValidation();return}
   const state=data as VideoWatchState;
   const prior=sessionRef.current.covered_seconds;
   publish(state);
   const player=playerRef.current;
   if(state.covered_seconds>prior){repairs.current=0;setMessage("")}
   // A late heartbeat may establish a baseline beyond the contiguous server frontier.
   // Replay from that frontier rather than accepting a gap or leaving the counter stuck.
   if(player&&!state.playback_complete&&!state.already_awarded&&(action==="ended"||action==="tick")&&!seeking.current){
    const gap=position-state.next_position;
    const shortEnd=action==="ended"&&state.covered_seconds<state.duration_seconds;
    if((gap>0.15||shortEnd)&&player.currentTime>=position-0.1&&(!player.paused||player.ended)){
     if(++repairs.current>2){
      player.pause();leaveScreen();setMessage("A conexão está instável. Toque em retomar para continuar do trecho salvo.");
     }else{
      player.currentTime=Math.max(0,state.next_position-(shortEnd?1:0.5));
      setMessage("Retomando o último trecho confirmado.");
      if(action==="ended")void player.play?.().catch(()=>setMessage("Toque em retomar para concluir o vídeo."));
     }
    }else if(action==="ended"&&++terminal.current>5)stopValidation();
   }
   if(action==="quiz"){
    setFeedback(state.feedback??[]);
    if(state.already_awarded&&state.session_id){
     if(state.total_xp!=null)onBonus(Number(state.total_xp));
     setMessage("");showReceipt(new Date().toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}));
    }
   }
  }).catch(()=>{if(alive.current&&version===generation.current)stopValidation()}).finally(()=>{if(version===generation.current){if(action==="tick")tickPending.current=false;if(action==="ended")ending.current=false}});
  return queue.current;
 };
 useEffect(()=>{
  const version=++generation.current;
  blocked.current=false;initialized.current=false;ending.current=false;repairs.current=0;terminal.current=0;seeking.current=false;showReceipt("");copyStatus("");
  alive.current=true;queue.current=Promise.resolve();tickPending.current=false;playerRef.current?.pause();sessionRef.current=null;setSession(null);sequence.current=0;setAnswers({});setFeedback([]);setMessage("");
  if(eligibleContext&&supabase){
   beginQueue=beginQueue.catch(()=>undefined).then(async()=>{
    if(!alive.current||version!==generation.current)return;
    const {data,error}=await watch({p_video_key:key,p_run:v2Enabled?runId:null,p_action:"state"});
    if(!alive.current||version!==generation.current)return;
    if(error){stopValidation();return}
    publish(data as VideoWatchState);
    resumeOnce();
   }).catch(()=>{if(alive.current&&version===generation.current)stopValidation()});
  }
  return()=>{alive.current=false;generation.current++;sessionRef.current=null};
 },[key,signedIn,runId,retry]);
 useEffect(()=>{
  if(expanded)visible.current=true;
  const stop=()=>{playerRef.current?.pause();void send("pause")};
  const visibility=()=>{if(document.visibilityState!=="visible")stop()};
  const observer=new IntersectionObserver(entries=>{
   visible.current=expanded||!!document.fullscreenElement||!!(document as Document & {webkitCurrentFullScreenElement?:Element}).webkitCurrentFullScreenElement||
    (entries[0]?.isIntersecting===true&&entries[0].intersectionRatio>=0.5);
   if(!visible.current)stop();
  },{threshold:[0,0.5,1]});
  if(frameRef.current)observer.observe(frameRef.current);
  document.addEventListener("visibilitychange",visibility);
  const interval=window.setInterval(()=>{
   if(blocked.current||sessionRef.current?.already_awarded||sessionRef.current?.playback_complete)return;
   const player=playerRef.current;
   if(player?.ended&&!seeking.current&&visible.current&&document.visibilityState==="visible"&&sessionRef.current?.ready&&!sessionRef.current.playback_complete){void send("ended");return}
   if(!player||player.paused||seeking.current||player.readyState<3||!visible.current||document.visibilityState!=="visible")return;
   if(Math.abs(player.playbackRate-1)>0.001){player.pause();setMessage("Para conquistar XP, retorne à velocidade normal (1×).");void send("pause");return}
   if(sessionRef.current?.duration_seconds&&Math.abs(player.duration-sessionRef.current.duration_seconds)>1){
    player.pause();setMessage("A duração do vídeo mudou. A confirmação de XP aguarda atualização do catálogo.");void send("pause");return;
   }
   void send("tick");
  },2000);
  return()=>{observer.disconnect();document.removeEventListener("visibilitychange",visibility);window.clearInterval(interval)};
 },[key,runId,signedIn,expanded]);
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;
  const closeButton=containerRef.current?.querySelector<HTMLButtonElement>("button");closeButton?.focus();
  const onKey=(e:KeyboardEvent)=>{
   if(e.key==="Escape"){
    if(document.fullscreenElement||frameRef.current?.classList.contains("panorama-expanded"))leaveScreen();
    else closeRef.current();
   }
   if(e.key==="Tab"){
    const elements=Array.from(containerRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),mux-player,[tabindex="0"]')??[]);
    const first=elements[0],last=elements.at(-1);
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
   }
  };
  document.addEventListener("keydown",onKey);document.body.classList.add("video-modal-open");
  return()=>{document.removeEventListener("keydown",onKey);document.body.classList.remove("video-modal-open");previous?.focus()};
 },[]);
 useEffect(()=>{
  if(!session?.playback_complete)return;
  leaveScreen();
  if(receipt){containerRef.current?.scrollTo?.(0,0);dismissRef.current?.focus()}
  else if(!session.already_awarded){
   quizRef.current?.scrollIntoView?.({block:"start"});
   quizRef.current?.querySelector("input")?.focus({preventScroll:true});
  }
 },[session?.playback_complete,receipt]);
 const finish=async()=>{if(busy)return;setBusy(true);try{await send("quiz")}finally{setBusy(false)}};
 const restore=()=>{
  const player=playerRef.current;
  if(!player||!session)return;
  repairs.current=0;terminal.current=0;
  player.currentTime=Math.max(0,session.next_position-0.5);
  setMessage("Retomando o último trecho confirmado.");
  void player.play().catch(()=>setMessage("Toque no vídeo para continuar."));
 };
 const proof=session&&receipt?[
  "LABGAME · Panorama concluído",resource.title,"Duas respostas corretas",
  session.awarded?"+5 XP confirmados":"5 XP já registrados anteriormente",
  "Verificado em "+receipt+" (Brasília)","Vídeo "+key,"Referência "+session.session_id.slice(-12)
 ].join("\n"):"";
 return <div className="video-modal-backdrop" role="presentation" onClick={onClose}>
  <section className="video-modal" role="dialog" aria-modal="true" aria-label={"Panorama "+resource.title} ref={containerRef} onClick={e=>e.stopPropagation()}>
   <header className="video-modal-header"><div><span className="eyebrow">PANORAMA DO LIVRO · +5 XP EXTRA</span><h2>{resource.title}</h2></div><button type="button" aria-label="Fechar vídeo" onClick={onClose}><X size={24}/></button></header>
   {receipt&&session?<div className="panorama-proof">
    <div className="victory-icon"><CheckCircle2 size={48}/></div>
    <span className="eyebrow">VÍDEO E RESPOSTAS CONFIRMADOS</span>
    <h2>Excelente!</h2>
    <p>{resource.title} · 2 de 2 acertos</p>
    <strong>{session.awarded?"+5 XP confirmados":"5 XP já registrados anteriormente"}</strong>
    <p>Verificado em {receipt} (Brasília)<br/>Vídeo {key}<br/>Referência {session.session_id.slice(-12)}</p>
    <button type="button" className="secondary-cta" onClick={async()=>{
     try{await navigator.clipboard.writeText(proof);copyStatus("Comprovante copiado.")}
     catch{copyStatus("Faça uma captura desta tela para enviar ao suporte.")}
    }}>Copiar comprovante</button>
    {copied&&<p role="status">{copied}</p>}
    <button ref={dismissRef} className="primary-cta" type="button" onClick={onClose}>CONTINUAR</button>
   </div>:<>
   <div className={"video-frame"+(expanded?" panorama-expanded":"")} ref={frameRef}>
    {expanded&&<button className="panorama-collapse" type="button" onClick={leaveScreen}>Sair da tela cheia</button>}
    {source.exact?<Suspense fallback={<p role="status">Carregando panorama…</p>}><MuxPlayer ref={playerRef} playbackId={playbackId} streamType="on-demand" playsInline disableTracking disableCookies noVolumePref noMutedPref playbackRates={[1]} metadata={{video_title:resource.title}} aria-label={"BibleProject: "+resource.title}
    onLoadedMetadata={resumeOnce}
    onPlaying={()=>{if(blocked.current){playerRef.current?.pause();return}resumeOnce();if(document.visibilityState!=="visible"||!visible.current){playerRef.current?.pause();return}const player=playerRef.current;const frontier=sessionRef.current?.next_position;
     if(player&&!sessionRef.current?.already_awarded&&!sessionRef.current?.playback_complete&&frontier!==undefined&&player.currentTime>frontier+0.15)player.currentTime=Math.max(0,frontier-0.1);
     void send("tick")}}
    onPause={()=>{if(!playerRef.current?.ended)void send("pause")}} onWaiting={()=>{void send("pause")}} onSeeking={()=>{seeking.current=true;void send("pause")}} onSeeked={()=>{
     seeking.current=false;
     const player=playerRef.current,state=sessionRef.current;
     if(!player||player.paused||!state?.ready||state.already_awarded||state.playback_complete)return;
     if(player.currentTime>state.next_position+0.15){player.currentTime=Math.max(0,state.next_position-0.1);return}
     void send("tick");
    }}
    onRateChange={()=>{if(sessionRef.current?.ready&&!sessionRef.current.already_awarded&&playerRef.current&&playerRef.current.playbackRate!==1){playerRef.current.pause();void send("pause");setMessage("Para conquistar XP, retorne à velocidade normal (1×).")}}}
    onEnded={()=>{void send("ended")}} onError={()=>setMessage("Não foi possível reproduzir o panorama. Tente novamente; nenhum XP foi concedido.")}/></Suspense>:<div role="alert"><Video size={25}/><p>Vídeo indisponível neste momento.</p></div>}</div>
   <div className="video-controls">{source.exact&&<button type="button" className="secondary-cta" onClick={fullscreen}><Expand size={17}/> TELA CHEIA</button>}<a href={resource.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Fonte original</a></div>
   <p className="video-credit"><strong>BibleProject</strong> é o autor e proprietário deste conteúdo. Mais recursos em <a href="https://bibleproject.com" target="_blank" rel="noopener noreferrer">bibleproject.com</a>. O vídeo não substitui os capítulos da leitura anual.</p>
   {!signedIn?<p className="video-status">Entre na sua conta para conquistar XP extra pelos vídeos.</p>:v2Enabled&&!runId?<p className="video-status">Ative sua Jornada V2 para conquistar XP pelos vídeos.</p>:session?.daily_limit?<p role="status">Você já ganhou XP por um vídeo hoje. Pode assistir aos demais e voltar amanhã para pontuar.</p>:session?.already_awarded?<div className="video-success"><CheckCircle2 size={20}/> +5 XP já registrados para este panorama.
    {session.passed&&<button className="secondary-cta" type="button" onClick={()=>showReceipt(new Date().toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}))}>Ver comprovante</button>}</div>:<div className="video-reward">
    {session?.ready?<><p>Duração: <strong>{formatVideoTime(session.duration_seconds)}</strong> · Tempo validado: <strong>{formatVideoTime(session.covered_seconds)}</strong> · Restante: <strong>{formatVideoTime(Math.max(0,session.duration_seconds-session.covered_seconds))}</strong></p>
    <progress aria-label="Progresso validado do panorama" max={session.duration_seconds} value={session.covered_seconds}/>
    <p>Assista em velocidade normal (1×). Pausas e saídas da tela preservam seu progresso. Avançar não conclui os trechos pulados. Depois, responda duas perguntas para conquistar +5 XP.</p>
    {!session.playback_complete&&!blocked.current&&<button type="button" className="secondary-cta" onClick={restore}>RETOMAR TRECHO PENDENTE</button>}
    {session.playback_complete&&session.questions?.length===2&&<form ref={quizRef} onSubmit={e=>{e.preventDefault();void finish()}} aria-label="Compreensão do panorama"><h3>Vamos recordar o panorama?</h3>{session.questions.map(question=><fieldset key={question.id} disabled={busy}><legend>{question.prompt}</legend>{question.options.map((option,index)=><label className="video-quiz-option" key={index}><input type="radio" name={String(question.id)} value={index} required checked={answers[question.id]===index} onChange={()=>setAnswers(prev=>({...prev,[question.id]:index}))}/>{option}</label>)}</fieldset>)}<button type="submit" className="primary-cta" disabled={busy||session.questions.some(q=>answers[q.id]===undefined)}>{busy?"CONFERINDO…":"CONFIRMAR COMPREENSÃO · +5 XP"}</button></form>}
    {feedback.length>0&&<div role="status">{feedback.map((item,index)=><p key={index}>{item}</p>)}</div>}</>:<p>{session?"A preparação da avaliação deste panorama ainda não foi concluída.":"Carregando validação do panorama."} Você pode assistir normalmente; o bônus aguarda a validação do conteúdo.</p>}
   </div>}
   </>}
   {message&&<p role="status" className="feedback-message">{message}</p>}
   {blocked.current&&<button type="button" className="secondary-cta" onClick={()=>retryValidation(v=>v+1)}>Reconectar e retomar</button>}
  </section>
 </div>;
}
