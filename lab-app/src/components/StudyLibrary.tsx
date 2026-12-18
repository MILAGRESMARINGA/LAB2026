import {useEffect,useState} from "react";
import {BookOpen,ExternalLink,Library,Play,Sparkles,Video} from "lucide-react";
import {OLD_TESTAMENT,NEW_TESTAMENT} from "../domain/canon";
import {STUDY_BLOCKS,BIBLEPROJECT_PLAYLISTS,BIBLEPROJECT_OFFICIAL_COLLECTIONS,getBibleProjectVideos} from "../domain/studies";
import type {BibleProjectResource} from "../domain/bibleproject";
import {activeStudyLayer} from "../domain/study-layers";
import {confirmV2Study,getV2StudyRewards,type JourneyV2State} from "../features/journey-v2";
import {CreationAndWordStudy} from "./CreationAndWordStudy";
import {FormationLibrary} from "./FormationLibrary";
import {StudyLayerRoadmap} from "./StudyLayerRoadmap";
import {StudyReadingScreen} from "./StudyReadingScreen";
import {TypologyReferenceIndex} from "./TypologyReferenceIndex";
import "./reader-study-tools.css";

type Group="themes"|"formation"|"resources";
const groups=[
 {id:"themes",label:"Temas bíblicos"},
 {id:"formation",label:"Formação cristã"},
 {id:"resources",label:"Tipologia e panoramas"},
] as const;

export function StudyLibrary({completedDays,v2Game,onVideo,onReward}:{
 completedDays:number;v2Game:JourneyV2State|null;
 onVideo:(resource:BibleProjectResource,book:string)=>void;onReward:()=>Promise<void>;
}){
 const [group,setGroup]=useState<Group|null>(null);
 const [selectedStudy,setSelectedStudy]=useState<string|null>(null);
 const [studyAcknowledged,setStudyAcknowledged]=useState(false);
 const [studyRewarded,setStudyRewarded]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [selectedBook,setSelectedBook]=useState("Gênesis");
 const runId=v2Game?.run_id;
 const selectedBlock=STUDY_BLOCKS.find(block=>block.id===selectedStudy)??STUDY_BLOCKS[0];
 const selectedBookVideos=getBibleProjectVideos(selectedBook);
 const studyLayer=activeStudyLayer(completedDays);
 useEffect(()=>{
  setStudyRewarded([]);
  if(!runId||group!=="themes")return;
  let current=true;
  void getV2StudyRewards(runId).then(keys=>{
   if(current)setStudyRewarded(previous=>[...new Set([...previous,...keys])]);
  }).catch(()=>{});
  return()=>{current=false};
 },[runId,group]);
 async function finishStudyV2(){
  if(!runId||!selectedStudy||!studyAcknowledged||busy||v2Game?.status!=="active")return;
  setBusy(true);setNotice("");
  try{
   await confirmV2Study(runId,selectedStudy,true);
   setStudyRewarded(previous=>[...new Set([...previous,selectedStudy])]);
   setStudyAcknowledged(false);
   await onReward();
  }catch{setNotice("Não foi possível sincronizar a conclusão. Você pode tentar novamente.")}
  finally{setBusy(false)}
 }
 return <section className="study-library-panel" aria-labelledby="study-library-title">
  <h2 id="study-library-title">Biblioteca de estudos</h2>
  <div className="reader-study-tabs" role="group" aria-label="Seções da biblioteca">
   {groups.map(item=><button key={item.id} type="button" aria-expanded={group===item.id}
    onClick={()=>setGroup(group===item.id?null:item.id)}>{item.label}</button>)}
  </div>
  {group==="themes"&&<>
  <div className="study-grid">{STUDY_BLOCKS.map(b=><button key={b.id} className={"study-tile "+(selectedStudy===b.id?"selected":"")} onClick={()=>{setSelectedStudy(b.id);setNotice("");setStudyAcknowledged(false)}}><span className="lab-icon-face" aria-hidden="true"><Library size={22}/></span><strong>{b.title}</strong><small>{b.type==="conexão"?"Conexão bíblica":"Tema de estudo separado"}</small></button>)}</div><StudyReadingScreen title={selectedBlock.title} open={selectedStudy!==null} onClose={()=>setSelectedStudy(null)}><article className="study-detail"><span className="eyebrow">APROFUNDAMENTO · {selectedBlock.type==="conexão"?"CHAVE CONECTADA":"LEITURAS SEPARADAS"}</span><h2>{selectedBlock.title}</h2><p>{selectedBlock.intro}</p><h3>Leia e compare</h3><div className="reference-list">{selectedBlock.references.map(ref=><span key={ref}><BookOpen size={15}/>{ref}</span>)}</div>{selectedBlock.id==="criacao"?<CreationAndWordStudy/>:<>
<div className={"study-connection-rule "+selectedBlock.type}><strong>{selectedBlock.type==="conexão"?"Conexão textual/canônica":"Exegese independente"}</strong><p>{selectedBlock.type==="conexão"?"As referências são estudadas em seus próprios contextos e unificadas somente quando a relação bíblica é demonstrável.":"As referências permanecem separadas, sem forçar uma harmonização ou um tema único."}</p></div><p className="small-caption">Roteiro temático introdutório.</p>
 </>}{v2Game&&<div className="v2-study-check" aria-label="Pontuação opcional do estudo">
  <h3>Conclusão de estudo · +15 XP</h3>{notice&&<p role="status">{notice}</p>}
  {v2Game.status!=="active"?<p className="muted">Ative uma Jornada V2 para registrar este estudo na tentativa atual.</p>:
   studyRewarded.includes(selectedBlock.id)?<div className="study-reward-feedback" role="status"><Sparkles size={22}/><div><strong>Selo de estudo confirmado · +15 XP</strong><span>Este estudo já foi registrado nesta tentativa. A recompensa é idempotente e não será duplicada.</span></div></div>:<>
    <label className="v2-consent"><input type="checkbox" checked={studyAcknowledged} onChange={e=>setStudyAcknowledged(e.target.checked)}/> Examinei as referências indicadas e concluí a reflexão sobre este estudo.</label>
    <button type="button" className="secondary-cta" disabled={busy||!studyAcknowledged} onClick={()=>void finishStudyV2()}>CONFIRMAR ESTUDO · +15 XP</button>
   </>}
 </div>}</article></StudyReadingScreen>
  </>}
  {group==="formation"&&<>
   <FormationLibrary/>
   <details><summary>Meu caminho de estudos</summary><StudyLayerRoadmap completedDays={completedDays} selectedLayer={studyLayer}/></details>
  </>}
  {group==="resources"&&<>
   <TypologyReferenceIndex/>
   <article className="study-detail bibleproject-section">
 <span className="eyebrow">66 LIVROS · VÍDEOS EM PORTUGUÊS</span>
 <h3>Panoramas BibleProject</h3>
 <p>Assista a um panorama antes ou depois de ler. Alguns livros têm dois vídeos e outros compartilham um panorama. O bônus de XP é opcional, depende da reprodução validada e das perguntas, e nunca bloqueia a leitura ou a sequência diária.</p>
 <div className="playlist-links">
  <a href={BIBLEPROJECT_PLAYLISTS.AT} target="_blank" rel="noopener noreferrer"><Video size={20}/><span><strong>Playlist Antigo Testamento</strong><small>YouTube · 39 livros</small></span><ExternalLink size={16}/></a>
  <a href={BIBLEPROJECT_PLAYLISTS.NT} target="_blank" rel="noopener noreferrer"><Video size={20}/><span><strong>Playlist Novo Testamento</strong><small>YouTube · 27 livros</small></span><ExternalLink size={16}/></a>
 </div>
 <label className="video-book-label" htmlFor="bibleproject-book">Escolha o livro bíblico</label>
 <select id="bibleproject-book" className="bibleproject-select" value={selectedBook} onChange={e=>setSelectedBook(e.target.value)}>
  <optgroup label="Antigo Testamento">{OLD_TESTAMENT.map(([book])=><option key={book} value={book}>{book}</option>)}</optgroup>
  <optgroup label="Novo Testamento">{NEW_TESTAMENT.map(([book])=><option key={book} value={book}>{book}</option>)}</optgroup>
 </select>
 <div className="book-videos" aria-live="polite">
  {selectedBookVideos.map((item,i)=><button type="button" className="book-video-item" onClick={()=>onVideo(item,selectedBook)} key={item.url+"-"+i}>
   <div className="book-video-icon"><Play size={21}/></div>
   <span><strong>{item.title}</strong><small>{item.kind==="guide"?"Guia oficial com panorama em vídeo":"Vídeo oficial em português"}</small></span>
   <Video size={17}/>
  </button>)}
 </div>
 <p className="small-caption">Conteúdo externo do BibleProject. <a href={BIBLEPROJECT_OFFICIAL_COLLECTIONS.AT} target="_blank" rel="noopener noreferrer">Coleção oficial do AT</a> · <a href={BIBLEPROJECT_OFFICIAL_COLLECTIONS.NT} target="_blank" rel="noopener noreferrer">Coleção oficial do NT</a>.</p>
 </article>
  </>}
 </section>;
}
