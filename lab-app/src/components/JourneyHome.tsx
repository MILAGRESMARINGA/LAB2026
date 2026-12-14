import {useEffect,useRef,useState} from "react";
import type {ComponentProps} from "react";
import {Footprints,Gift,Map as MapIcon,Settings2,Volume2,Square} from "lucide-react";
import {BiblicalWorldMap} from "./BiblicalWorldMap";
import {JourneyChests} from "./JourneyChests";
import {VerticalTrail} from "./VerticalTrail";
import {JourneyTimer,type JourneyTiming} from "./JourneyTimer";
import type {GameDay} from "../domain/game-plan";

type Mode="trail"|"simple"|"atlas";
const storageKey="labgame.journey.layout.v1";
function preference():Mode{
 try{
  const saved=localStorage.getItem(storageKey);
  if(saved==="simple"||saved==="atlas")return saved;
 }catch{/* Device storage is optional. */}
 return "trail";
}
type Props=ComponentProps<typeof BiblicalWorldMap>&{
 plan:ReadonlyArray<GameDay>;stage:number;readingAvailable:boolean;
 onRead:()=>void;onStudy?:()=>void;preview?:boolean;timedRules?:boolean;timing?:JourneyTiming|null
};

export function JourneyHome({onStudy,preview,timedRules,timing,...props}:Props){
 const [mode,setMode]=useState<Mode>(preference);
 const [atlas,setAtlas]=useState(mode==="atlas");
 const [showChests,setShowChests]=useState(false);
 const [options,setOptions]=useState(false);
 const [voice,setVoice]=useState(false);
 const [error,setError]=useState("");
 const settings=useRef<HTMLDialogElement>(null);
 const speech=useRef<SpeechSynthesisUtterance|null>(null);
 const wrapper=useRef<HTMLDivElement>(null);
 const {plan,stage,completedStages,onRead,readingAvailable,completedMessage,onVideo}=props;
 const current=plan[stage-1];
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
  setMode(next);setAtlas(next==="atlas");setOptions(false);stopVoice();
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
   "Etapa "+stage+". "+chapters+". "+(preview?"Toque em Ler agora para criar sua conta ou entrar.":"Toque em Ler agora. Ao terminar, confirme a leitura de cada capítulo."):
   completedMessage||"Aguarde a próxima etapa.";
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang="pt-BR";utterance.rate=.9;
  utterance.onend=()=>{if(speech.current===utterance){speech.current=null;setVoice(false)}};
  utterance.onerror=()=>{if(speech.current===utterance){speech.current=null;setVoice(false);setError("Voz indisponível neste aparelho.")}};
  speech.current=utterance;setVoice(true);window.speechSynthesis.speak(utterance);
 }
 const ready=readingAvailable&&stage>completedStages&&Boolean(current);
 return <div ref={wrapper} className={"journey-home "+(atlas?"home-map":"home-path")} data-layout={atlas?"atlas":mode==="simple"?"simple":"trail"}>
  <div className="journey-tools" role="group" aria-label="Visualização da jornada">
   <button type="button" data-testid="switch-atlas" onClick={()=>{stopVoice();setAtlas(!atlas)}}>
    {atlas?<><Footprints/>Ver trilha</>:<><MapIcon/>Mapa 3D</>}
   </button>
   {!atlas&&<button type="button" className="trail-gift" onClick={()=>setShowChests(true)}><Gift/>Baús</button>}
   <button type="button" aria-haspopup="dialog" onClick={()=>{setError("");setOptions(true)}}><Settings2/>Opções</button>
  </div>
  {atlas?<>{timing&&<JourneyTimer timing={timing}/>}<BiblicalWorldMap {...props}/></>:<VerticalTrail key={stage} plan={plan} stage={stage}
    completedStages={completedStages} readingAvailable={ready} completedMessage={completedMessage}
    onRead={()=>{if(ready)onRead()}} simple={mode==="simple"} preview={preview} timedRules={timedRules} timing={timing} onStudy={onStudy} readLabel={props.readLabel}/>}
  {showChests&&<JourneyChests days={plan} completedStages={completedStages} onVideo={onVideo} onClose={()=>setShowChests(false)}/>}
  {options&&<dialog ref={settings} aria-label="Opções da jornada" className="journey-options" onCancel={()=>{stopVoice();setOptions(false)}}>
   <h2>Como prefere ler?</h2>
   <p>Escolha a tela que abre neste aparelho. Seu progresso continua o mesmo.</p>
   {([["trail","Trilha","A leitura de hoje e as etapas da semana."],["simple","Simplificado","Só a leitura de hoje, com letras maiores."],["atlas","Explorador","Comece pelo mapa 3D."]] as const).map(([id,title,description])=>
    <button type="button" key={id} aria-pressed={mode===id} onClick={()=>setPreference(id)}><strong>{title}</strong><span>{description}</span></button>)}
   <button type="button" onClick={guide}>{voice?<><Square/>Parar orientação</>:<><Volume2/>Ouvir orientação</>}</button>
   {error&&<p role="status">{error}</p>}
   <button type="button" onClick={()=>{stopVoice();setOptions(false)}}>Fechar</button>
  </dialog>}
 </div>;
}
