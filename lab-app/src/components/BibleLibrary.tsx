import "./bible-library-flow.css";
import {useEffect,useMemo,useState} from "react";
import {ArrowLeft,ArrowRight,Bookmark,BookOpen,ChevronRight,Search,Video} from "lucide-react";
import {BIBLEPROJECT_VIDEO_LINKS,getBibleProjectVideoForChapter,type BibleProjectResource} from "../domain/bibleproject";
import type {Chapter} from "../domain/canon";
import {listBibleFavorites,saveBibleFavorite} from "../features/bible-favorites";
import {searchBibleVerses,type BibleSearchHit} from "../features/bible";
import {loadReleasedReaderChapters} from "../features/reader-access";
import {BibleReader} from "./BibleReader";

type Props={
 signedIn:boolean;
 onVideo:(resource:BibleProjectResource,book:string)=>void;
};

export function BibleLibrary({signedIn,onVideo}:Props){
 const [chapters,setChapters]=useState<Chapter[]|null>(null);
 const [error,setError]=useState("");
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!signedIn)return;
  let active=true;
  const refresh=()=>{
   void loadReleasedReaderChapters().then(result=>{if(active){setChapters(result);setError("")}})
    .catch(reason=>{if(active){setChapters(null);setError(reason instanceof Error?reason.message:"A leitura está indisponível.")}});
  };
  refresh();
  window.addEventListener("focus",refresh);
  return()=>{active=false;window.removeEventListener("focus",refresh)};
 },[signedIn,attempt]);

 return <section className="game-panel bible-library">
  {!signedIn?<a href="/leitura">Entrar para continuar</a>:error?
   <><p role="alert">{error}</p><button type="button" className="secondary-cta" onClick={()=>{setError("");setAttempt(value=>value+1)}}>Tentar novamente</button></>:
   !chapters?<p role="status">Consultando os capítulos liberados…</p>:
   !chapters.length?<><p>Ative a leitura pela <a href="/?tab=journey">Jornada</a> para abrir os capítulos da etapa.</p><Panoramas onVideo={onVideo}/></>:
   <ReleasedLibrary chapters={chapters} onVideo={onVideo}/>}
 </section>;
}

function ReleasedLibrary({chapters,onVideo}:{chapters:Chapter[];onVideo:Props["onVideo"]}){
 const [selected,setSelected]=useState("");
 const [favorites,setFavorites]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [videos,setVideos]=useState(false);
 const [searchOpen,setSearchOpen]=useState(false);
 const [query,setQuery]=useState("");
 const [results,setResults]=useState<BibleSearchHit[]|null>(null);
 const [searching,setSearching]=useState(false);
 const [verse,setVerse]=useState<number|null>(null);
 const [referenceFocus,setReferenceFocus]=useState(false);
 const scope=useMemo(()=>new Set(chapters.map(chapter=>chapter.id)),[chapters]);
 const index=Math.max(0,chapters.findIndex(chapter=>chapter.id===selected));
 const current=chapters[index];
 const books=(testament:Chapter["testament"])=>Array.from(new Set(chapters.filter(chapter=>chapter.testament===testament).map(chapter=>chapter.book)));
 const bookChapters=chapters.filter(chapter=>chapter.book===current.book);
 const panorama=getBibleProjectVideoForChapter(current.book,current.chapter);
 const isFavorite=favorites.includes(current.id);
 useEffect(()=>{
  let active=true;
  void listBibleFavorites().then(data=>{if(active)setFavorites(data)}).catch(()=>{});
  return()=>{active=false};
 },[]);
 function open(id:string,highlight:number|null=null,fromReference=false){
  if(!scope.has(id))return;
  window.scrollTo(0,0);setSearchOpen(false);setSelected(id);setVerse(highlight);setReferenceFocus(fromReference);setMessage("");
 }
 async function search(){
  setSearching(true);setResults(null);
  try{setResults(await searchBibleVerses(query,40,scope))}
  catch(reason){setMessage(reason instanceof Error?reason.message:"Não foi possível pesquisar.")}
  finally{setSearching(false)}
 }
 async function toggleFavorite(){
  if(busy)return;
  setBusy(true);
  try{
   await saveBibleFavorite(current.id,!isFavorite);
   setFavorites(old=>isFavorite?old.filter(id=>id!==current.id):[...old,current.id]);
  }catch{setMessage("Não foi possível atualizar o favorito.")}
  finally{setBusy(false)}
 }
 return <>
  <div className="bible-selector">
    <select aria-label="Livro" id="bible-book-select" value={current.book} onChange={event=>{
     const first=chapters.find(chapter=>chapter.book===event.target.value);if(first)open(first.id);
    }}>{([['AT','Antigo Testamento'],['NT','Novo Testamento']] as const).map(([testament,label])=>{
     const available=books(testament);
     return available.length>0&&<optgroup key={testament} label={label}>{available.map(book=><option key={book}>{book}</option>)}</optgroup>;
    })}</select>
    <select aria-label="Capítulo" id="bible-chapter-select" value={current.id} onChange={event=>open(event.target.value)}>
     {bookChapters.map(chapter=><option key={chapter.id} value={chapter.id}>{chapter.chapter}</option>)}
    </select>
   <button aria-label="Buscar nos capítulos" aria-expanded={searchOpen} onClick={()=>setSearchOpen(!searchOpen)}><Search size={18}/></button>
   <button aria-label="Ajustes de leitura" onClick={()=>document.querySelector<HTMLDialogElement>(".bible-library dialog.reader-options")?.showModal()}>Aa</button>
  </div>
  {searchOpen&&<form className="bible-verse-search" onSubmit={event=>{event.preventDefault();void search()}}>
   <label htmlFor="bible-verse-query"><Search size={18}/> Pesquisar nos capítulos liberados</label>
   <div className="bible-verse-search-controls">
    <input id="bible-verse-query" type="search" required minLength={2} maxLength={100} value={query}
     onChange={event=>{setQuery(event.target.value);setResults(null)}}/>
    <button type="submit" className="secondary-cta" disabled={searching||query.trim().length<2}>Buscar</button>
   </div>
   {results&&<div className="bible-verse-results" aria-live="polite">
    {results.length===0&&<p>Nenhum versículo encontrado.</p>}
    {results.filter(hit=>scope.has(hit.chapter_id)).map(hit=><button type="button" key={hit.chapter_id+":"+hit.verse_number} onClick={()=>open(hit.chapter_id,hit.verse_number)}>
     <strong>{hit.book_name} {hit.chapter_number}:{hit.verse_number}</strong><span>{hit.verse_text}</span><ChevronRight size={17}/>
    </button>)}
   </div>}
  </form>}
  <div className="bible-library-reader"><BibleReader key={current.id} chapterId={current.id} highlightVerse={verse} referenceScope={scope} focusReference={referenceFocus} onReferenceChapter={(id,highlight)=>open(id,highlight,true)} libraryActions={<>
   <button type="button" className="bible-save-button bible-save-action" aria-label={isFavorite?"Remover capítulo salvo":"Salvar capítulo"} disabled={busy} onClick={()=>void toggleFavorite()} aria-pressed={isFavorite}>
    <Bookmark size={19}/>{isFavorite?"Salvo":"Salvar"}
   </button>
   <button type="button" className="bible-save-button bible-panorama-action" aria-expanded={videos} onClick={()=>setVideos(!videos)}><Video size={19}/> Panorama</button>
   {videos&&<Panoramas current={panorama} onVideo={onVideo}/>}
   </>}/></div>
  <div className="bible-library-actions">
   <button className="secondary-cta" type="button" disabled={index===0} onClick={()=>open(chapters[index-1].id)}><ArrowLeft size={16}/> Anterior</button>
   <strong>{current.book} {current.chapter}</strong>
   <button className="secondary-cta" type="button" disabled={index===chapters.length-1} onClick={()=>open(chapters[index+1].id)}>Próximo <ArrowRight size={16}/></button>
  </div>
  {message&&<p role="status" className="feedback-message">{message}</p>}
  <details className="bible-favorites"><summary><Bookmark size={21}/> Meus capítulos salvos</summary>
   <div className="bible-favorite-items">{chapters.filter(chapter=>favorites.includes(chapter.id)).map(chapter=>
    <button type="button" key={chapter.id} onClick={()=>open(chapter.id)}>{chapter.book} {chapter.chapter}</button>)}</div>
  </details>
  <div className="bible-study-note"><BookOpen size={18}/><span>Para registrar sua leitura, use a aba <a href="/?tab=journey">Jornada</a>.</span></div>
 </>;
}

function Panoramas({current,onVideo}:{current?:BibleProjectResource;onVideo:Props["onVideo"]}){
 const catalog=useMemo(()=>Array.from(new Map(Object.entries(BIBLEPROJECT_VIDEO_LINKS)
  .flatMap(([book,items])=>items.map(resource=>[resource.url,{book,resource}] as const))).values()),[]);
 const [url,setUrl]=useState(current?.url??catalog[0]?.resource.url);
 const selected=catalog.find(item=>item.resource.url===url);
 return <div className="panorama-picker"><label>Escolher panorama<select value={url} onChange={event=>setUrl(event.target.value)}>
  {catalog.map(({resource})=><option key={resource.url} value={resource.url}>{resource.title}</option>)}</select></label>
  <button disabled={!selected} onClick={()=>selected&&onVideo(selected.resource,selected.book)}>Assistir ao panorama</button></div>;
}
