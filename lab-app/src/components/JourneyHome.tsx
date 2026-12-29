import {useEffect,useRef,useState} from "react";
import type {ComponentProps,ReactNode} from "react";
import {BookOpen,Footprints,Gift,Map as MapIcon,Settings2,Volume2,Square,RotateCcw} from "lucide-react";
import {BiblicalWorldMap} from "./BiblicalWorldMap";
import {JourneyChests} from "./JourneyChests";
import {VerticalTrail,type JourneyTerminalAction} from "./VerticalTrail";
import {JourneyRereading} from "./JourneyRereading";
import {JourneyTimer,type JourneyTiming} from "./JourneyTimer";
import type {GameDay} from "../domain/game-plan";

type Mode="trail"|"simple";
const storageKey="labgame.journey.layout.v1";
function preference():Mode{
 try{
  const saved=localStorage.getItem(storageKey);
  if(saved==="simple")return saved;
 }catch{/* Device storage is optional. */}
 return "trail";
}
type Props=Omit<ComponentProps<typeof BiblicalWorldMap>,"onReread">&{
 plan:ReadonlyArray<GameDay>;stage:number;readingAvailable:boolean;
 confirmedChapterIds?:readonly string[];terminalAction?:JourneyTerminalAction;contextAction?:ReactNode;onRead:()=>void;onStudyUnlocked?:(day:number)=>void;preview?:boolean;timedRules?:boolean;timing?:JourneyTiming|null
};

export function JourneyHome({preview,timedRules,timing,onStudyUnlocked,contextAction,confirmedChapterIds,terminalAction,...props}:Props){
 const [mode,setMode]=useState<Mode>(preference);
 const [atlas,setAtlas]=useState(false);
 const [showChests,setShowChests]=useState(false);
 const [options,setOptions]=useState(false);
 const [voice,setVoice]=useState(false);
 const [error,setError]=useState("");
 const [rereadDay,setRereadDay]=useState<number|null>(null);
 const settings=useRef<HTMLDialogElement>(null);
 const speech=useRef<SpeechSynthesisUtterance|null>(null);
 const wrapper=useRef<HTMLDivElement>(null);
 const {plan,stage,completedStages,onRead,readingAvailable,completedMessage,onVideo}=props;
 const current=plan[stage-1];
 const previous=rereadDay!==null&&rereadDay<=completedStages?plan[rereadDay-1]:undefined;
 const openRereading=preview?undefined:(day:number)=>{
  if(day<1||day>completedStages||!plan[day-1]?.chapters.length)return;
  stopVoice();
  setRereadDay(day);
 };
 function stopVoice(){
  if(!speech.current)return;
  speech.current=null;
  window.speechSynthesis.cancel();
  setVoice(false);
 }
 useEffect(()=>()=>stopVoice(),[stage]);
 useEffect(()=>{
  if(!options)return;
  const el=settings.current;
  el?.showModal();
  return ()=>el?.close();
 },[options]);
 useEffect(()=>{
  const pane=wrapper.current?.closest(".game-content");
  if(pane)pane.scrollTop=0;
  if(wrapper.current)wrapper.current.scrollTop=0;
 },[atlas,stage,mode]);
 function setPreference(next:Mode){
  setMode(next);setAtlas(false);setOptions(false);stopVoice();
  try{localStorage.setItem(storageKey,next)}catch{/* Keep the choice for this view. */}
 }
 function guide(){
  if(voice){stopVoice();return}
  setError("");
  if(!window.speechSynthesis||typeof SpeechSynthesisUtterance==="undefined"){
   setError("A orientação por voz está indisponível neste navegador.");return;
  }
  const chapters=current?.chapters.map(item=>item.book+" capítulo "+item.chapter).join(", ");
  const text=readingAvailable?
   "Etapa "+stage+". "+chapters+". "+(preview?"Toque em Ler agora para testar sua primeira conquista.":"Toque em Ler agora. Ao terminar, confirme a leitura de cada capítulo."):
   completedMessage||"Aguarde a próxima etapa.";
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang="pt-BR";utterance.rate=.9;
  utterance.onend=()=>{if(speech.current===utterance){speech.current=null;setVoice(false)}};
  utterance.onerror=()=>{if(speech.current===utterance){speech.current=null;setVoice(false);setError("Voz indisponível neste aparelho.")}};
  speech.current=utterance;setVoice(true);window.speechSynthesis.speak(utterance);
 }
 const ready=readingAvailable&&stage>completedStages&&Boolean(current);
 return <div ref={wrapper} className={"journey-home "+(atlas?"home-map":"home-path")} data-layout={atlas?"atlas":mode==="simple"?"simple":"trail"}>
  <div className="journey-tools" role="group" aria-label="Ações da jornada">
   <button type="button" data-testid="switch-atlas" onClick={()=>{stopVoice();setAtlas(!atlas)}}>
    {atlas?<><Footprints/>Ver trilha</>:<><MapIcon/>Mapa 3D</>}
   </button>
   {!atlas&&<button type="button" className="trail-gift" onClick={()=>setShowChests(true)}><Gift/>Baús</button>}
   {onStudyUnlocked&&plan[completedStages-1]&&<button type="button" className="journey-daily-bread" onClick={()=>onStudyUnlocked(completedStages)}>
    <BookOpen aria-hidden="true"/>Estudo da etapa · Dia {completedStages}
   </button>}
   <button type="button" aria-haspopup="dialog" onClick={()=>{setError("");setOptions(true)}}><Settings2/>Opções</button>
  </div>
  {atlas?<>{contextAction&&<div className="home-map-context">{contextAction}</div>}{timing&&<JourneyTimer timing={timing}/>}{terminalAction&&<div className="home-map-terminal"><p>{completedMessage} {terminalAction.detail}</p><button className="primary-cta" type="button" disabled={terminalAction.disabled} onClick={terminalAction.onClick}><RotateCcw size={18}/>{terminalAction.label}</button></div>}<BiblicalWorldMap {...props} onReread={openRereading}/></>:<VerticalTrail key={stage} plan={plan} stage={stage}
    completedStages={completedStages} readingAvailable={ready} completedMessage={completedMessage}
    onRead={()=>{if(ready)onRead()}} onReread={openRereading} simple={mode==="simple"} preview={preview} timedRules={timedRules} timing={timing} contextAction={contextAction} readLabel={props.readLabel} confirmedChapterIds={confirmedChapterIds} terminalAction={terminalAction}/>}
  {previous&&<JourneyRereading key={previous.day} day={previous.day} chapters={previous.chapters} onClose={()=>setRereadDay(null)}/>}
  {showChests&&<JourneyChests days={plan} completedStages={completedStages} onVideo={onVideo} onClose={()=>setShowChests(false)}/>}
  {options&&<dialog ref={settings} aria-label="Opções da jornada" className="journey-options" onCancel={()=>{stopVoice();setOptions(false)}}>
   <h2>Como prefere ler?</h2>
   <p>Escolha a tela que abre neste aparelho. Seu progresso continua o mesmo.</p>
   {([["trail","Trilha","A leitura de hoje e as etapas da semana."],["simple","Simplificado","Só a leitura de hoje, com letras maiores."]] as const).map(([id,title,description])=>
    <button type="button" key={id} aria-pressed={!atlas&&mode===id} onClick={()=>setPreference(id)}><strong>{title}</strong><span>{description}</span></button>)}
   <button type="button" onClick={guide}>{voice?<><Square/>Parar orientação</>:<><Volume2/>Ouvir orientação</>}</button>
   {error&&<p role="status">{error}</p>}
   <button type="button" onClick={()=>{stopVoice();setOptions(false)}}>Fechar</button>
  </dialog>}
 </div>;
}
