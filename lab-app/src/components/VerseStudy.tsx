import {useState} from "react";
import {bibleReferenceById} from "../domain/bible-navigation";
import {connectionsForVerse,GENESIS_1_1_STRONG,VERSE_COMMENTARY} from "../domain/verse-study";
import {STRONG_READER_READY} from "../features/strong-lexicon";
import {StudyReadingScreen} from "./StudyReadingScreen";
import {StrongLexiconTerms} from "./StrongLexiconDrawer";
import "./reader-study-tools.css";

export type VerseStudySection="exegesis"|"connections";
type VerseText={number:number;text:string};

export function VerseStudy({chapterId,verses,edition,onClose,initialSection}: {
 chapterId:string;verses:readonly VerseText[];edition:string;onClose:()=>void;initialSection:VerseStudySection;
}){
 const {book,chapter}=bibleReferenceById(chapterId);
 const [index,setIndex]=useState(0);
 const [section,setSection]=useState(initialSection);
 const [strongOpen,setStrongOpen]=useState(false);
 const verse=verses[index];
 const ref=`${book} ${chapter}:${verse.number}`;
 const comment=VERSE_COMMENTARY[chapterId]?.[verse.number-1];
 const connections=connectionsForVerse(chapterId,verse.number);
 const editorialStrong=chapterId==="1:1"&&verse.number===1;
 const sameCoordinates=edition==="KJV"||["1:1","1:5","19:1","43:1"].includes(chapterId);
 return <StudyReadingScreen title={ref} eyebrow="Estudo por versículo" backLabel="Voltar à leitura" open onClose={onClose}>
  <div className="verse-study-content">
   <blockquote className="verse-study-text" lang={edition==="KJV"?"en":"pt-BR"}>{verse.text}</blockquote>
   <div className="reader-study-tabs" role="group" aria-label="Seção do estudo por versículo">
    <button type="button" aria-pressed={section==="exegesis"} onClick={()=>setSection("exegesis")}>Exegese</button>
    <button type="button" aria-pressed={section==="connections"} onClick={()=>setSection("connections")}>Referências cruzadas</button>
   </div>
   {section==="exegesis"?<>
    <section><h3>Comentário exegético</h3><p>{comment??"O comentário editorial deste versículo ainda está em preparação."}</p></section>
    <div className="reader-study-sections"><details onToggle={event=>setStrongOpen(event.currentTarget.open)}>
     <summary>Léxico Strong</summary>
     {editorialStrong?<><p>Termos hebraicos selecionados para Gênesis 1:1.</p>
      <dl className="verse-strong-list">{GENESIS_1_1_STRONG.map(term=><div key={term.code}>
       <dt><span>{term.code}</span> <bdi lang="he">{term.lemma}</bdi> · {term.transliteration}</dt>
       <dd>{term.note}</dd>
      </div>)}</dl>
      <p className="reader-attribution">Dados lexicais <a href="https://github.com/STEPBible/STEPBible-Data" target="_blank" rel="noreferrer">STEPBible, Tyndale House</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Notas de contexto em português do LABGAME.</p>
     </>:!STRONG_READER_READY?<p>Os termos deste versículo ainda aguardam publicação.</p>:
     !sameCoordinates?<p>Para consultar a coordenada Strong, abra este versículo na King James pelas opções de leitura.</p>:
     strongOpen&&<StrongLexiconTerms key={verse.number} chapterId={chapterId} verse={verse.number}/>}
    </details></div>
   </>:<section>
    <h3>Conexões da passagem</h3>
    {connections.length?<ul className="verse-study-connections">{connections.map(connection=>{
     const reference=bibleReferenceById(connection.chapterId);
     return <li key={`${connection.chapterId}:${connection.start}`}><strong>{reference.book} {reference.chapter}:{connection.start}{connection.end!==connection.start?`–${connection.end}`:""}</strong><p>{connection.explanation}</p></li>;
    })}</ul>:<p>As conexões editoriais desta passagem ainda estão em preparação.</p>}
   </section>}
   {verses.length>1&&<nav className="verse-study-pagination" aria-label="Navegação dos versículos selecionados">
    <button className="secondary-cta" type="button" disabled={index===0} onClick={()=>setIndex(i=>i-1)}>Anterior</button>
    <span aria-live="polite">{index+1} de {verses.length}</span>
    <button className="secondary-cta" type="button" disabled={index===verses.length-1} onClick={()=>setIndex(i=>i+1)}>Próximo</button>
   </nav>}
   {edition==="ONBV"&&<p className="reader-attribution">Biblica® Open Nova Bíblia Viva™ · <a href="/sobre">Atribuição e licença CC BY-SA 4.0</a></p>}
  </div>
 </StudyReadingScreen>;
}
