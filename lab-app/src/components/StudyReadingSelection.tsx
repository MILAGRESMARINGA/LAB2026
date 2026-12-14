import {BookOpen,LockKeyhole} from "lucide-react";
import {CHAPTERS} from "../domain/canon";
import "./editorial-studies.css";
import {editorialChapterStudies} from "../domain/editorial-chapter-studies";
import {EditorialChapterStudy} from "./EditorialChapterStudy";
import {useEffect,useState} from "react";
import type {Chapter} from "../domain/canon";
import {loadStudyReadingHistory,selectedV2Day,type ReadingCheck} from "../features/study-reading-history";
import {getJourneyV2Chapters,type JourneyV2Length} from "../features/journey-v2";
import {CreationAndWordStudy} from "./CreationAndWordStudy";
import {StudyGeneratorPanel} from "./StudyGeneratorPanel";
import {StudyReadingScreen} from "./StudyReadingScreen";

type History={chapters:Chapter[];v2:ReadingCheck[]};
type Props={signedIn:boolean;includeV2:boolean;runId:string|null;planLength:JourneyV2Length|null;layer:1|2|3};
const label=(chapter:Chapter)=>chapter.book+" "+chapter.chapter;
const normalize=(value:string)=>value.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("pt-BR").trim();
const featuredStudies=new Set(["1:1","19:1","43:1","1:2","1:3"]);
const chapterGuides:Record<string,{reference:string;focus:string;question:string}>={
 "1:1":{reference:"Gênesis 1:26–31",focus:"Observe a dignidade dada a mulheres e homens, criados à imagem de Deus, e a responsabilidade que recebem pela criação.",question:"Que cuidado com uma pessoa ou com o lugar onde você vive pode expressar essa responsabilidade hoje?"},
 "1:2":{reference:"Gênesis 2:15–25",focus:"No jardim, Deus entrega ao ser humano uma tarefa, estabelece um limite e lhe dá companhia.",question:"Como a tarefa de cultivar e guardar ajuda você a pensar nas responsabilidades que recebeu?"},
 "1:3":{reference:"Gênesis 3:1–13",focus:"Compare a pergunta da serpente, a decisão do casal e a pergunta que Deus faz depois da desobediência.",question:"O que muda na relação com Deus e entre as pessoas quando elas passam a se esconder e a transferir a culpa?"},
 "1:4":{reference:"Gênesis 4:3–10",focus:"Repare na advertência de Deus a Caim antes da morte de Abel e nas perguntas que vêm depois.",question:"Que atitude concreta pode interromper uma reação de ira antes que ela cause dano?"},
 "1:5":{reference:"Gênesis 5:21–27",focus:"Note as expressões que se repetem na genealogia e como o texto descreve a vida de Enoque.",question:"O que chama sua atenção na descrição de Enoque em meio à sequência de gerações?"},
 "19:1":{reference:"Salmos 1:1–6",focus:"Compare a árvore junto às águas e a palha levada pelo vento. Veja que hábitos acompanham cada caminho.",question:"Que momento da sua rotina pode servir para reler e meditar neste salmo?"},
 "43:1":{reference:"João 1:1–18",focus:"Observe como João apresenta o Verbo, relaciona a vida à luz e descreve quem o recebeu.",question:"O que muda na leitura do Evangelho quando você começa pela identidade de Jesus?"},
 "43:2":{reference:"João 2:1–11 e 13–22",focus:"Observe a fé dos discípulos depois do sinal em Caná. Depois, veja como o próprio narrador explica o que Jesus disse sobre o templo.",question:"O que cada episódio revela sobre Jesus? Que diferença faz ler a explicação do narrador no versículo 21?"},
};

export function StudyReadingSelection({signedIn,includeV2,runId,planLength,layer}:Props){
 const [history,setHistory]=useState<History|null>(null);
 const [error,setError]=useState(false);
 const [reload,setReload]=useState(0);
 const [search,setSearch]=useState("");
 const [visible,setVisible]=useState(12);
 const [selectedIds,setSelectedIds]=useState<string[]>([]);
 const [submitted,setSubmitted]=useState<Chapter[]>([]);
 const [open,setOpen]=useState(false);
 const [readingGuide,setReadingGuide]=useState(false);

 useEffect(()=>{
  if(!signedIn)return;
  let active=true;
  void loadStudyReadingHistory(includeV2).then(next=>{
   if(active)setHistory(next);
  }).catch(()=>{if(active)setError(true)});
  return()=>{active=false};
 },[signedIn,includeV2,reload]);

 const chapters=history?.chapters??[];
 const selected=chapters.filter(chapter=>selectedIds.includes(chapter.id));
 const filtered=chapters.filter(chapter=>normalize(label(chapter)).includes(normalize(search)));
 const submittedIds=submitted.map(chapter=>chapter.id);
 const v2Day=selectedV2Day(submittedIds,history?.v2??[],runId);
 const hasCreationStudy=submittedIds.includes("1:1")&&submittedIds.includes("43:1");
 const locked=CHAPTERS.filter(chapter=>featuredStudies.has(chapter.id)&&!chapters.some(available=>available.id===chapter.id));

 function toggle(chapterId:string){
  setSelectedIds(previous=>previous.includes(chapterId)?previous.filter(id=>id!==chapterId):[...previous,chapterId]);
  setSubmitted([]);
 }

 return <section className="study-generator study-library" aria-labelledby="study-reading-selection">
  <div className="study-generator-heading"><h2 id="study-reading-selection">Estude o que você leu</h2><BookOpen size={22} aria-hidden="true"/></div>
  <button type="button" className="study-library-card study-library-guide" onClick={()=>setReadingGuide(true)}>
   <BookOpen aria-hidden="true"/><span><strong>Como ler a Bíblia</strong><small>Livre desde o início</small></span>
  </button>
  <StudyReadingScreen title="Como ler a Bíblia" open={readingGuide} onClose={()=>setReadingGuide(false)}>
   <article className="study-detail"><ol>
    <li><strong>Observe.</strong> Leia o trecho inteiro. Identifique quem fala, o que acontece e o que se repete.</li>
    <li><strong>Interprete.</strong> Veja o que vem antes e depois. Identifique se está lendo narrativa, poesia, carta ou outro gênero.</li>
    <li><strong>Relacione.</strong> Compare com outras passagens quando houver uma ligação clara. Anote o que o texto afirma e as perguntas que ficaram.</li>
    <li><strong>Pratique.</strong> Formule um passo concreto para o dia e retome o texto mais tarde.</li>
   </ol></article>
  </StudyReadingScreen>
  {!signedIn?<p>Entre na sua conta para ver os capítulos que você concluiu.</p>:error?
   <><p role="alert">Não foi possível carregar suas leituras.</p><button type="button" className="secondary-cta" onClick={()=>{setError(false);setReload(value=>value+1)}}>Tentar novamente</button></>:!history?
   <p role="status">Carregando suas leituras…</p>:!chapters.length?
   <p>Conclua um dia da Jornada para liberar o estudo dos capítulos daquele dia.</p>:<>
    <p>Escolha um ou mais capítulos dos dias já concluídos.</p>
    {chapters.length>12&&<label>Buscar capítulo lido
     <input type="search" value={search} onChange={event=>{setSearch(event.target.value);setVisible(12)}}/>
    </label>}
    {filtered.length?<fieldset className="study-library-choices">
     <legend>Estudos liberados</legend>
     {filtered.slice(0,visible).map(chapter=><label className="study-library-card" key={chapter.id}>
      <input type="checkbox" checked={selectedIds.includes(chapter.id)} onChange={()=>toggle(chapter.id)}/>
      <BookOpen aria-hidden="true"/><span><strong>{label(chapter)}</strong><small>{editorialChapterStudies[chapter.id]?.title??"Estudo liberado"}</small></span>
     </label>)}
    </fieldset>:<p>Nenhum capítulo lido corresponde à busca.</p>}
    {filtered.length>visible&&<button type="button" className="secondary-cta" onClick={()=>setVisible(value=>value+12)}>Mostrar mais capítulos</button>}
    <p role="status">{selected.length?selected.map(label).join(" · "):"Selecione pelo menos um capítulo."}</p>
    <button type="button" className="study-library-open" disabled={!selected.length} onClick={()=>{setSubmitted(selected);setOpen(true)}}>Abrir estudo da seleção</button>
   </>}
  {history&&locked.length>0&&<section className="study-library-choices" aria-label="Estudos a liberar">
   <h3>A liberar na Jornada</h3>
   {locked.map(chapter=><div className="study-library-card study-library-locked" key={chapter.id}>
    <LockKeyhole size={21} aria-hidden="true"/><span><strong>{label(chapter)}</strong><small>Conclua o dia dessa leitura</small></span>
   </div>)}
  </section>}
  <StudyReadingScreen title="Estudo das suas leituras" open={open} onClose={()=>setOpen(false)}>
   {submitted.map(chapter=>{
    const guide=chapterGuides[chapter.id];
    const editorial=editorialChapterStudies[chapter.id];
    return <article className="study-detail" key={chapter.id}>
     <h3>{label(chapter)}</h3>
     {editorial?<EditorialChapterStudy study={editorial} chapterId={chapter.id}/>:guide?<><p><strong>Releia {guide.reference}.</strong> {guide.focus}</p><p>{guide.question}</p></>:
      <><p>Releia o capítulo e identifique quem fala ou age, o que acontece e como o texto termina. Anote o trecho que sustenta sua observação.</p>
       <p>Que pergunta você faria sobre esse trecho? Que atitude concreta a leitura convida você a considerar?</p></>}
    </article>;
   })}
   {hasCreationStudy&&<details className="study-detail"><summary>Conexão · A criação e a Palavra</summary><CreationAndWordStudy/></details>}
  </StudyReadingScreen>
  {!open&&submitted.length>0&&v2Day!==null&&planLength&&<details>
   <summary>Aprofundar esta seleção</summary>
   <StudyGeneratorPanel enabled journeyDay={v2Day} layer={layer} resolveChapterRefs={async()=>{
    const stage=await getJourneyV2Chapters(planLength,v2Day);
    return stage.map(chapter=>chapter.chapter_id).filter(id=>submittedIds.includes(id));
   }}/>
  </details>}
 </section>;
}
