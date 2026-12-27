import {DailyBread} from "./DailyBread";
import {useContext} from "react";
import {PanoramaScope} from "./panorama-scope";
import {videoKeyFromUrl} from "../domain/bibleproject-embeds";
import {supabase} from "../lib/supabase";
import {useEffect,useRef,useState} from "react";
import {BookOpen,CheckCircle2,ChevronDown,ListChecks,MoreHorizontal,Minus,Plus,RefreshCw,Settings2,Play,Pause,Square,Volume2} from "lucide-react";
import {readBibleChapter,listBibleEditions,readBibleSpeechSpans,splitVerseSpeech,DEFAULT_EDITION,FALLBACK_BIBLE_EDITIONS,OPEN_PORTUGUESE_EDITION,type BibleEdition,type JesusSpeechSpan,type BibleChapter} from "../features/bible";
import {BookIntroduction} from "./BookIntroduction";
import {BiblicalContextPanel} from "./BiblicalContextPanel";
import {culturalReferenceStartVerse,type CulturalReference} from "../domain/biblical-cultural-context";
import {VerseStudy,type VerseStudySection} from "./VerseStudy";
import {loadVerseCollection,toggleSavedVerses} from "../features/verse-collection";
import {getBibleProjectVideoForChapter,type BibleProjectResource} from "../domain/bibleproject";
import "./journey-reader.css";
import "./reader-access.css";
import "./reader-focus.css";

const MIN_READER_SIZE=24, MAX_READER_SIZE=52, DEFAULT_READER_SIZE=26;
const SIZE_KEY="lab.reader.fontSize";

function EditionCredit({edition}:{edition:string}){
 if(edition!==OPEN_PORTUGUESE_EDITION)return null;
 return <p className="reader-attribution" lang="pt-BR">
  Biblica® Open Nova Bíblia Viva™ · Copyright © 2007, 2010 by Biblica, Inc. “Biblica” é uma marca registrada na Oficina de Patentes e Marcas dos Estados Unidos por Biblica, Inc. Usado com permissão.
  {" "}<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.
  {" "}Texto de <a href="https://open.bible/bibles/biblica-open-nova-b%C3%ADblia-viva-2007">Open.Bible</a> e <a href="https://www.biblica.com/">Biblica</a>.
  {" "}Conversão para leitura no app sem reescrita. A participação no LABGAME é independente da Biblica.
 </p>;
}
function savedReaderSize(){
 try{
  const value=Number(window.localStorage.getItem(SIZE_KEY));
  if(Number.isInteger(value)&&value>=MIN_READER_SIZE&&value<=MAX_READER_SIZE)return value;
 }catch{/* Storage may be unavailable. */}
 return DEFAULT_READER_SIZE;
}

// The voice controls access only the main edition. They never confirm a reading or advance a lesson.
function useChapterVoice(chapter:BibleChapter|null){
 const engine=typeof window!=="undefined"&&typeof window.SpeechSynthesisUtterance==="function"
  ?window.speechSynthesis:null;
 const active=useRef<SpeechSynthesisUtterance|null>(null);
 const [state,setState]=useState<"idle"|"playing"|"paused"|"failed">("idle");
 const cancel=()=>{
  if(!active.current||!engine)return;
  active.current=null;
  try{engine.cancel();if(engine.paused)engine.resume()}catch{/* A voice failure must not block reading. */}
 };
 useEffect(()=>{
  setState("idle");
  return cancel;
 },[chapter]);
 const stop=()=>{cancel();setState("idle")};
 const toggle=()=>{
  if(!engine||!chapter)return;
  try{
   if(state==="playing"){engine.pause();setState("paused");return}
   if(state==="paused"){engine.resume();setState("playing");return}
   // Short utterances keep long chapters usable on mobile speech engines.
   const chunks:string[]=[];
   for(const verse of chapter.verses){
    let text="";
    for(const word of verse.text.trim().split(/\s+/)){
     if(text&&text.length+word.length>=150){chunks.push(text);text=""}
     text=text?text+" "+word:word;
    }
    if(text)chunks.push(text);
   }
   const say=(index:number)=>{
    if(index>=chunks.length){active.current=null;setState("idle");return}
    try{
     const speech=new window.SpeechSynthesisUtterance(chunks[index]);
     speech.lang=chapter.edition==="KJV"?"en-US":"pt-BR";
     speech.onend=()=>{if(active.current===speech)say(index+1)};
     speech.onerror=()=>{if(active.current===speech){active.current=null;setState("failed")}};
     active.current=speech;
     engine.speak(speech);
    }catch{active.current=null;setState("failed")}
   };
   setState("playing");say(0);
  }catch{cancel();setState("failed")}
 };
 const playing=state==="playing"||state==="paused";
 const controls=engine&&chapter?<div className="reader-voice" role="group" aria-label="Leitura em voz alta">
  <button type="button" onClick={toggle}>
   {state==="playing"?<Pause/>:state==="paused"?<Play/>:<Volume2/>}
   {state==="playing"?"Pausar":state==="paused"?"Retomar":"Ouvir"}
  </button>
  {playing&&<button type="button" onClick={stop}><Square/>Parar</button>}
  {state==="failed"&&<small role="status">Voz indisponível. Verifique as vozes do dispositivo.</small>}
 </div>:null;
 return {controls,stop};
}

export function BibleReader({chapterId,libraryActions,onConfirm,onOpen,busy=false,highlightVerse,onVideo,journeyMode=false,referenceScope,onReferenceChapter,focusReference=false}:{chapterId:string;libraryActions?:React.ReactNode;onConfirm?:()=>void;onOpen?:(chapterId:string)=>Promise<unknown>;busy?:boolean;highlightVerse?:number|null;onVideo?:(resource:BibleProjectResource,book:string)=>void;journeyMode?:boolean;referenceScope?:ReadonlySet<string>;onReferenceChapter?:(chapterId:string,verse:number|null)=>void;focusReference?:boolean;}){
 const settings=useRef<HTMLDialogElement>(null);
 const [videoDismissed,setVideoDismissed]=useState(false);
 const [editions,setEditions]=useState<readonly BibleEdition[]>(FALLBACK_BIBLE_EDITIONS);
 const [edition,setEdition]=useState<string>(DEFAULT_EDITION);
 const [compare,setCompare]=useState(false);
 const [compareEdition,setCompareEdition]=useState("");
 const [compared,setCompared]=useState<BibleChapter|null>(null);
 const [compareError,setCompareError]=useState("");
 const [selectedVerses,setSelectedVerses]=useState<number[]|null>(null);
 const [verseMenu,setVerseMenu]=useState<number|null>(null);
 const [verseStudy,setVerseStudy]=useState<{numbers:number[];section:VerseStudySection}|null>(null);
 const [collectionOpen,setCollectionOpen]=useState(false);
 const [studyNotice,setStudyNotice]=useState("");
 const [collection,setCollection]=useState<ReturnType<typeof loadVerseCollection>>([]);
 useEffect(()=>{setSelectedVerses(null);setVerseMenu(null);setVerseStudy(null);setStudyNotice("");setCollectionOpen(false)},[chapterId,edition]);
 const [speech,setSpeech]=useState<Record<number,JesusSpeechSpan[]>>({});
 const [compareSpeech,setCompareSpeech]=useState<Record<number,JesusSpeechSpan[]>>({});
 useEffect(()=>{
  let live=true;
  void listBibleEditions().then(data=>{
   if(!live)return;
   setEditions(data);

  }).catch(()=>{});
  return()=>{live=false};
 },[]);
 const changeEdition=(next:string)=>{
  setEdition(next);
  setCompare(false);
 };
 useEffect(()=>{
  let live=true;setCompared(null);setCompareError("");setCompareSpeech({});
  if(compare&&compareEdition){
   void readBibleChapter(chapterId,compareEdition).then(data=>{if(live)setCompared(data)}).catch(()=>{if(live)setCompareError("A segunda tradução não está disponível para este capítulo.")});
   void readBibleSpeechSpans(chapterId,compareEdition).then(data=>{if(live)setCompareSpeech(data)}).catch(()=>{});
  }
  return()=>{live=false};
 },[chapterId,compare,compareEdition]);
 useEffect(()=>{let live=true;setSpeech({});void readBibleSpeechSpans(chapterId,edition).then(data=>{if(live)setSpeech(data)}).catch(()=>{});return()=>{live=false}},[chapterId,edition]);
 const renderSpeech=(text:string,spans?:JesusSpeechSpan[])=>splitVerseSpeech(text,spans).map((part,index)=>part.isWordsOfJesus?<span key={index} className="bible-jesus-words">{part.text}</span>:<span key={index}>{part.text}</span>);
 const editionTitle=editions.find(item=>item.code===edition)?.title??edition;
 const alternatives=editions.filter(item=>item.available&&item.code!==edition);
 const [chapter,setChapter]=useState<BibleChapter|null>(null);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [fontSize,setFontSize]=useState(savedReaderSize);
 const voice=useChapterVoice(chapter);
 const changeSize=(delta:number)=>{
  const next=Math.min(MAX_READER_SIZE,Math.max(MIN_READER_SIZE,fontSize+delta));
  setFontSize(next);
  try{window.localStorage.setItem(SIZE_KEY,String(next))}catch{/* Keep the session preference. */}
 };
 const [readToEnd,setReadToEnd]=useState(false);
 const [reload,setReload]=useState(0);
 const scrollRef=useRef<HTMLDivElement>(null);
 const focusedReference=useRef<string|null>(null);
 const onOpenRef=useRef(onOpen);
 onOpenRef.current=onOpen;
 useEffect(()=>{
  let current=true;
  setLoading(true);setChapter(null);setError("");setReadToEnd(false);setVideoDismissed(false);
  void (async()=>{
   try{
    // The server records the start before the chapter becomes visible; no client clock is submitted.
    await onOpenRef.current?.(chapterId);
    const data=await readBibleChapter(chapterId,edition);
    if(current){setChapter(data);setLoading(false)}
   }catch(e){
    if(current){setError(e instanceof Error?e.message:"Erro ao carregar Bíblia");setLoading(false)}
   }
  })();
  return()=>{current=false};
 },[chapterId,reload,edition]);
 useEffect(()=>{
  const el=scrollRef.current;
  if(!chapter||!el)return;
  const fit=()=>{if(el.clientHeight>0&&el.scrollHeight<=el.clientHeight+32)setReadToEnd(true)};
  fit();
  if(typeof ResizeObserver==="undefined")return;
  const resize=new ResizeObserver(fit);resize.observe(el);
  return()=>resize.disconnect();
 },[chapter]);
 const focusReadingReference=(verse:number|null)=>{
  const container=scrollRef.current;
  const target=verse?container?.querySelector<HTMLElement>(`[data-verse-number="${verse}"]`):null;
  if(target){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView?.({behavior:"auto",block:"center"})}
  else{container?.focus({preventScroll:true});container?.scrollIntoView?.({behavior:"auto",block:"start"})}
 };
 useEffect(()=>{
  if(!focusReference)focusedReference.current=null;
  if(!chapter||(!highlightVerse&&!focusReference))return;
  if(focusReference&&!journeyMode){
   const referenceKey=`${chapterId}:${highlightVerse??''}`;
   if(focusedReference.current!==referenceKey){focusedReference.current=referenceKey;focusReadingReference(highlightVerse??null)}
   return;
  }
  const container=scrollRef.current;
  const target=container?.querySelector(`[data-verse-number="${highlightVerse}"]`);
  if(target instanceof HTMLElement)target.scrollIntoView?.({behavior:"smooth",block:"center"});
 },[chapter,chapterId,highlightVerse,focusReference,journeyMode]);
 const canOpenContextReference=(reference:CulturalReference)=>!journeyMode&&!!referenceScope?.has(reference.chapterId)&&!!onReferenceChapter;
 const openContextReference=(reference:CulturalReference)=>{
  if(!canOpenContextReference(reference))return;
  const verse=culturalReferenceStartVerse(reference);
  if(reference.chapterId!==chapterId){voice.stop();onReferenceChapter?.(reference.chapterId,verse);return}
  // Repeated clicks on a reference to the current chapter are never routed through
  // chapter-start/sign-in handlers or confirmation logic.
  focusReadingReference(verse);
 };
 const observe=()=>{
  const el=scrollRef.current;
  if(el&&(el.scrollTop+el.clientHeight>=el.scrollHeight-65))setReadToEnd(true);
 };
 const panorama=chapter?getBibleProjectVideoForChapter(chapter.book_name,chapter.chapter_number):null;
 const scope=useContext(PanoramaScope);
 const candidate=journeyMode&&onVideo&&panorama&&chapter&&(chapter.chapter_number===1||chapter.chapter_number===panorama.fromChapter);
 const key=candidate&&panorama?videoKeyFromUrl(panorama.url):"";
 const userId=scope?.userId,run=scope?.runId;
 const identity=JSON.stringify([userId,run,key]);
 const [available,setAvailable]=useState("");
 const recorded=!!key&&scope?.completed===key;
 useEffect(()=>{
  if(!key||!userId||!supabase||recorded)return;
  let current=true;
  // "state" rotates the active player token. Read the user's RLS ledger instead.
  const rewards=run?supabase.from("lab_v2_video_rewards").select("video_key").eq("run_id",run)
   :supabase.from("lab_game_video_rewards").select("video_key").eq("user_id",userId);
  void rewards.eq("video_key",key).limit(1).then(({data})=>{
   if(current)setAvailable(data?.length?"":identity);
  });
  return()=>{current=false};
 },[identity,userId,run,key,recorded]);
 const offerPanorama=candidate&&!videoDismissed&&!recorded&&(!scope||available===identity);
 const openVerseStudy=(numbers:number[],section:VerseStudySection)=>{
  setVerseStudy({numbers,section});
 };
 useEffect(()=>{setCollection(loadVerseCollection(userId))},[userId]);
 const savedHere=collection.filter(item=>item.chapterId===chapterId&&item.edition===edition).map(item=>item.number);
 const saveVerses=(numbers:number[])=>{
  try{
   const removed=toggleSavedVerses(userId,chapterId,edition,numbers);
   setCollection(loadVerseCollection(userId));
   setStudyNotice(removed?"Removido da coleção neste dispositivo.":"Salvo na coleção neste dispositivo.");
  }catch{setStudyNotice("Não foi possível atualizar a coleção neste dispositivo.")}
 };
 const studyVerses=verseStudy&&chapter?chapter.verses.filter(verse=>verseStudy.numbers.includes(verse.number)):[];
 return <section className={"bible-reader"+(journeyMode?" journey-reader":"")} aria-label="Texto bíblico completo">
  {journeyMode?<div className="bible-reader-header journey-chapter-heading">
   <h2><BookOpen size={18} aria-hidden="true"/> <span>{chapter?chapter.book_name+" "+chapter.chapter_number:"Leitura bíblica"}</span></h2>
   <button type="button" className="reader-study-tool journey-type-button" aria-label="Opções de leitura" onClick={()=>settings.current?.showModal()}>Aa</button>
  </div>:!libraryActions&&<div className="bible-reader-header"><div><span className="eyebrow">LEIA NA PRÓPRIA PLATAFORMA</span><strong><BookOpen size={17}/> {editionTitle}</strong></div>{voice.controls}<div className="reader-font-controls"><button type="button" aria-label="Diminuir fonte" disabled={fontSize<=MIN_READER_SIZE} onClick={()=>changeSize(-2)}><Minus size={17}/></button><span aria-live="polite">{fontSize} px</span><button type="button" aria-label="Aumentar fonte" disabled={fontSize>=MAX_READER_SIZE} onClick={()=>changeSize(2)}><Plus size={17}/></button></div></div>}
  {!journeyMode&&!libraryActions&&<>
  <div className="reader-editions"><label>Tradução<select aria-label="Tradução" value={edition} onChange={event=>changeEdition(event.target.value)}>{editions.map(item=><option key={item.code} value={item.code} disabled={!item.available}>{item.title}{!item.available?" · indisponível":""}</option>)}</select></label>
   <button type="button" className="secondary-cta" disabled={!alternatives.length} onClick={()=>{setCompare(value=>!value);if(!compareEdition||compareEdition===edition)setCompareEdition(alternatives[0]?.code??"")}}>{compare?"Fechar comparação":"Comparar 2 versões"}</button>
   {compare&&<label>Segunda versão<select aria-label="Segunda versão" value={compareEdition} onChange={event=>setCompareEdition(event.target.value)}>{alternatives.map(item=><option key={item.code} value={item.code}>{item.title}</option>)}</select></label>}
  </div>
  {!alternatives.length&&<p className="reader-attribution">A comparação requer duas traduções disponíveis.</p>}
  {compareError&&<p role="status">{compareError}</p>}
  </>}
  {loading&&<div className="bible-reader-status">Carregando capítulo...</div>}
  {error&&<div className="bible-reader-status" role="alert"><p>{error}</p><button type="button" className="secondary-cta" onClick={()=>setReload(x=>x+1)}><RefreshCw size={16}/> Tentar novamente</button></div>}
  {chapter&&<>
  <div className="reader-study-tools" role="group" aria-label="Ferramentas de estudo">
   {(journeyMode||libraryActions)&&voice.controls}
   <DailyBread key={chapterId} chapterId={chapterId} compact={journeyMode} onStudyVerses={()=>openVerseStudy(chapter.verses.map(verse=>verse.number),"exegesis")}/>
   <button type="button" className="reader-study-tool" aria-label={selectedVerses===null?"Selecionar versículos":"Cancelar seleção"} aria-pressed={selectedVerses!==null} onClick={()=>{setSelectedVerses(value=>value===null?[]:null);setVerseMenu(null)}}>
    <ListChecks size={16} aria-hidden="true"/> {journeyMode?(selectedVerses===null?"Marcar":"Cancelar"):libraryActions?(selectedVerses===null?"Selecionar":"Cancelar"):(selectedVerses===null?"Selecionar versículos":"Cancelar seleção")}
   </button>
   {libraryActions}
   {!libraryActions&&savedHere.length>0&&<button type="button" className="reader-study-tool" aria-expanded={collectionOpen} onClick={()=>setCollectionOpen(value=>!value)}>Coleção</button>}
  </div>
  {collectionOpen&&savedHere.length>0&&<div className="reader-selection-actions">
   <strong>Versículos salvos neste capítulo</strong>
   {savedHere.map(number=><button type="button" className="reader-study-tool" key={number} onClick={()=>openVerseStudy([number],"exegesis")}>v. {number}</button>)}
  </div>}
  {selectedVerses!==null&&<div className="reader-selection-actions">
   <strong aria-live="polite">{selectedVerses.length} {selectedVerses.length===1?"versículo selecionado":"versículos selecionados"}</strong>
   <button type="button" className="reader-study-tool" disabled={selectedVerses.length===0} onClick={()=>openVerseStudy(selectedVerses,"exegesis")}>Estudar seleção</button>
   {userId&&<button type="button" className="reader-study-tool" disabled={selectedVerses.length===0} onClick={()=>saveVerses(selectedVerses)}>
    {selectedVerses.length>0&&selectedVerses.every(number=>savedHere.includes(number))?"Remover da coleção":"Salvar em coleção"}
   </button>}
  </div>}
  {studyNotice&&<p role="status" className="reader-study-notice">{studyNotice}</p>}
  {!journeyMode&&!libraryActions&&chapter.chapter_number===1&&<BookIntroduction book={chapter.book_name} onVideo={onVideo?(resource,book)=>{voice.stop();onVideo(resource,book)}:undefined}/>}
  {!journeyMode&&<BiblicalContextPanel key={chapterId} chapterId={chapterId} compact includeBookSummary={!!libraryActions||chapter.chapter_number!==1} navigation={referenceScope&&onReferenceChapter?{canOpen:canOpenContextReference,open:openContextReference}:undefined}/>}
  <div id="bible-chapter-text" lang={edition==="KJV"?"en-US":"pt-BR"} className="bible-verse-scroll" tabIndex={0} ref={scrollRef} onScroll={observe} style={{fontSize:(fontSize/18)+"rem"}} aria-label={"Texto de "+chapter.book_name+" capítulo "+chapter.chapter_number}>
   {!journeyMode&&<h2>{chapter.book_name} {chapter.chapter_number}</h2>}
   {chapter.verses.map((verse,index)=>{
    const second=compared?.verses.find(item=>item.number===verse.number);
    const isSelected=selectedVerses?.includes(verse.number)??false;
    return <div key={verse.number+"-"+index} data-verse-number={verse.number} className={compare?"bible-comparison-row":""}>
     <div>
      {compare&&<small>{editionTitle}</small>}
      <div className="reader-verse-line" data-selected={isSelected||undefined}>
       <p className={"bible-verse "+(verse.number===highlightVerse?"bible-verse-highlight":"")}><sup>{verse.number}</sup> {renderSpeech(verse.text,speech[verse.number])}</p>
       {selectedVerses!==null?<input type="checkbox" aria-label={`Selecionar versículo ${verse.number}`} checked={isSelected}
        onChange={()=>setSelectedVerses(values=>isSelected?values!.filter(number=>number!==verse.number):[...values!,verse.number])}/>:
        <button type="button" className="reader-verse-menu-button" aria-label={`Opções do versículo ${verse.number}`} aria-expanded={verseMenu===verse.number}
         onClick={()=>setVerseMenu(current=>current===verse.number?null:verse.number)}><MoreHorizontal size={20} aria-hidden="true"/></button>}
      </div>
      {selectedVerses===null&&verseMenu===verse.number&&<div className="reader-verse-actions" aria-label={`Ferramentas do versículo ${verse.number}`}>
       <button type="button" onClick={()=>openVerseStudy([verse.number],"exegesis")}>Exegese do versículo</button>
       <button type="button" onClick={()=>openVerseStudy([verse.number],"lexicon")}>Léxico Strong</button>
       <button type="button" onClick={()=>openVerseStudy([verse.number],"connections")}>Referências cruzadas</button>
       {userId&&<button type="button" onClick={()=>saveVerses([verse.number])}>{savedHere.includes(verse.number)?"Remover da coleção":"Salvar em coleção"}</button>}
      </div>}
     </div>
     {compare&&<div lang={compareEdition==="KJV"?"en-US":"pt-BR"}><small>{editions.find(item=>item.code===compareEdition)?.title??compareEdition}</small>
      <p className="bible-verse">{second?<><sup>{second.number}</sup> {renderSpeech(second.text,compareSpeech[second.number])}</>:compared?"Sem versículo correspondente nesta edição.":"Carregando comparação…"}</p>
     </div>}
    </div>;
   })}
   {edition===OPEN_PORTUGUESE_EDITION||compared?.edition===OPEN_PORTUGUESE_EDITION?<EditionCredit edition={OPEN_PORTUGUESE_EDITION}/>:null}
   <p className="chapter-finish"><CheckCircle2 size={20}/> Fim do capítulo</p>
   {offerPanorama&&chapter&&panorama&&<aside className="journey-panorama-offer" aria-label="Panorama opcional"><Play size={24} aria-hidden="true"/><div><strong>Panorama</strong><small>Opcional · XP extra após validação</small></div><button type="button" onClick={()=>{voice.stop();onVideo?.(panorama,chapter.book_name)}}>Assistir</button><button type="button" className="journey-panorama-skip" onClick={()=>setVideoDismissed(true)}>Agora não</button></aside>}
  </div>
  {onConfirm&&!readToEnd&&<p className="reader-scroll-hint"><ChevronDown size={16}/> {journeyMode?"Continue a leitura":"Role a leitura até o final para liberar a confirmação."}</p>}
  {onConfirm&&(!journeyMode||readToEnd)&&<button className="primary-cta reader-confirm" type="button" onClick={()=>{voice.stop();onConfirm()}} disabled={busy||!readToEnd}><CheckCircle2 size={20}/>{busy?"REGISTRANDO...":"CONCLUÍ A LEITURA"} </button>}
  {verseStudy&&studyVerses.length>0&&<VerseStudy key={`${chapterId}:${edition}`} chapterId={chapterId} edition={edition} verses={studyVerses}
   initialSection={verseStudy.section} onClose={()=>setVerseStudy(null)}/>}
  {libraryActions&&<details><summary>Coleção</summary>{savedHere.length?<div className="reader-selection-actions">{savedHere.map(number=><button key={number} onClick={()=>openVerseStudy([number],"exegesis")}>Versículo {number}</button>)}</div>:<p>Nenhum versículo salvo neste capítulo.</p>}</details>}
  {!journeyMode&&edition!==OPEN_PORTUGUESE_EDITION&&<p className="reader-attribution">{editions.find(item=>item.code===edition)?.license_label}</p>}
  {!journeyMode&&<p className="reader-attribution">Falas de Jesus em vermelho conforme revisão editorial de cada tradução. A ausência de destaque não indica ausência de fala.</p>}
  </>}
  {(journeyMode||libraryActions)&&<dialog ref={settings} className="journey-reader-options reader-options" aria-label="Opções de leitura"><button type="button" className="journey-options-close" aria-label="Fechar opções" onClick={()=>settings.current?.close()}>✕</button><h2>Opções de leitura</h2>
  {(journeyMode||libraryActions)&&<div className="reader-font-controls"><button type="button" aria-label="Diminuir fonte" disabled={fontSize<=MIN_READER_SIZE} onClick={()=>changeSize(-2)}>−</button><span aria-live="polite">{fontSize} px</span><button type="button" aria-label="Aumentar fonte" disabled={fontSize>=MAX_READER_SIZE} onClick={()=>changeSize(2)}>+</button></div>}
  <div className="reader-editions"><label>Tradução<select aria-label="Tradução" value={edition} onChange={event=>changeEdition(event.target.value)}>{editions.map(item=><option key={item.code} value={item.code} disabled={!item.available}>{item.title}{!item.available?" · indisponível":""}</option>)}</select></label>
   <button type="button" className="secondary-cta" disabled={!alternatives.length} onClick={()=>{setCompare(value=>!value);if(!compareEdition||compareEdition===edition)setCompareEdition(alternatives[0]?.code??"")}}>{compare?"Fechar comparação":"Comparar 2 versões"}</button>
   {compare&&<label>Segunda versão<select aria-label="Segunda versão" value={compareEdition} onChange={event=>setCompareEdition(event.target.value)}>{alternatives.map(item=><option key={item.code} value={item.code}>{item.title}</option>)}</select></label>}
  </div>
  {!alternatives.length&&<p className="reader-attribution">A comparação requer duas traduções disponíveis.</p>}
  {compareError&&<p role="status">{compareError}</p>}

   {journeyMode&&chapter&&<><BiblicalContextPanel chapterId={chapterId}/>{edition===OPEN_PORTUGUESE_EDITION?<EditionCredit edition={edition}/>:<p className="reader-attribution">{editions.find(item=>item.code===edition)?.license_label}</p>}<p className="reader-attribution">Falas de Jesus em vermelho conforme revisão editorial de cada tradução.</p></>}
  </dialog>}
 </section>;
}
