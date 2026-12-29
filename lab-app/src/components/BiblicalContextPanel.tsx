import {useRef,useState,type ReactNode} from 'react';
import {BiblicalCulturalContext,type CulturalReferenceNavigation} from './BiblicalCulturalContext';
import {ANCIENT_MEASURES,BIBLICAL_TIME_NOTES,CONTEXT_SOURCES,contextForChapter,convertAncientMeasure} from '../domain/biblical-context';
import {bibleReferenceById} from '../domain/bible-navigation';
import {getBookIntroduction} from '../domain/book-introductions';
import './biblical-context-panel.css';

function PanelSection({label,summary,compact,children}:{label:string;summary:string;compact:boolean;children:ReactNode}){
 return compact?<details><summary>{summary}</summary><section aria-label={label}>{children}</section></details>:<section aria-label={label}>{children}</section>;
}

/** Optional reference tools. No callbacks modify reading, time, progress or XP. */
export function BiblicalContextPanel({chapterId,compact=false,includeBookSummary=false,navigation}:{chapterId:string;compact?:boolean;includeBookSummary?:boolean;navigation?:CulturalReferenceNavigation}){
 const root=useRef<HTMLDetailsElement>(null);
 const [measureId,setMeasureId]=useState('cubit');
 const [quantity,setQuantity]=useState('1');
 const {timeline,atlas}=contextForChapter(chapterId);
 const measure=ANCIENT_MEASURES.find(item=>item.id===measureId)!;
 const result=quantity.trim()===''?null:convertAncientMeasure(measureId,Number(quantity));
 const format=(value:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:6}).format(value);
 let reference:ReturnType<typeof bibleReferenceById>|undefined;
 try{reference=bibleReferenceById(chapterId)}catch{/* Invalid chapter identifiers never authorize navigation. */}
 const bookSummary=includeBookSummary&&reference?getBookIntroduction(reference.book):undefined;
 const safeNavigation=navigation&&reference?{canOpen:navigation.canOpen,open:(value:Parameters<CulturalReferenceNavigation['open']>[0])=>{if(!navigation.canOpen(value))return;if(root.current)root.current.open=false;navigation.open(value)}}:undefined;
 return <details ref={root} className={'biblical-context-panel'+(compact?' biblical-context-panel--compact':'')}><summary>{compact?'Contexto histórico e cultural':'Contexto bíblico · tempo, lugares e medidas'}</summary>
 <p>Consulta opcional{compact&&reference?` de ${reference.book} ${reference.chapter}`:''}. Não altera seu avanço ou XP.</p>
 {safeNavigation&&<p className="biblical-context-note">Referências em destaque abrem somente capítulos já liberados.</p>}
 {bookSummary&&reference&&<details><summary>Contexto e organização do livro</summary>
  <p>{bookSummary.context}</p><p><strong>Tema:</strong> {bookSummary.theme}</p>
  <p><strong>{reference.chapterCount===1?'Esboço por versículos':'Esboço por capítulos'}:</strong> {bookSummary.outline}</p>
  <p className="biblical-context-note">Organização literária do livro; não altera a ordem da Jornada.</p>
 </details>}
 {compact&&<BiblicalCulturalContext key={chapterId} chapterId={chapterId} navigation={safeNavigation}/>}
 {timeline.length>0&&<PanelSection compact={compact} label="Linha do tempo contextual" summary="Panorama histórico do livro"><h3>Reinos, profetas e impérios</h3><p>Panorama do livro: os períodos abaixo podem abranger capítulos diferentes. Não atribuímos uma única data ao capítulo atual.</p>{timeline.map(item=><article key={item.id}><h4>{item.period}</h4><dl><dt>Reino / comunidade</dt><dd>{item.kingdom}</dd><dt>Governantes</dt><dd>{item.rulers}</dd><dt>Profetas</dt><dd>{item.prophets}</dd><dt>Domínio / contexto político</dt><dd>{item.empire}</dd></dl><p>Conferir: {item.references.join(' · ')}</p></article>)}</PanelSection>}
 {atlas.length>0&&<PanelSection compact={compact} label="Referências do atlas" summary="Lugares e plantas para este livro">{!compact&&<h3>Lugares e plantas para este livro</h3>}<p>Catálogo de referências geográficas. As imagens cartográficas ainda não estão disponíveis nesta edição.</p>{atlas.map(item=><article key={item.id}><h4>{item.title}</h4><p>{item.note}</p><small>Conferir: {item.references.join(' · ')}</small></article>)}</PanelSection>}
 {!compact&&<BiblicalCulturalContext chapterId={chapterId}/>}
 <PanelSection compact={compact} label="Conversor de medidas bíblicas" summary="Medidas antigas"><h3>Medidas antigas: equivalências aproximadas</h3><label>Medida <select value={measureId} onChange={event=>setMeasureId(event.target.value)}>{ANCIENT_MEASURES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label>Quantidade <input type="number" min="0" max="1000000" step="any" value={quantity} onChange={event=>setQuantity(event.target.value)}/></label><p role="status">{result?`≈ ${format(result.minimum)}${result.maximum!==result.minimum?` a ${format(result.maximum)}`:''} ${result.unit}`:'Informe uma quantidade entre zero e um milhão.'}</p><p>{measure.context} Referência: {measure.reference}.</p><p>Os padrões variavam entre épocas e regiões. Estes intervalos não são medições exatas e moedas antigas não recebem cotação moderna.</p></PanelSection>
 <PanelSection compact={compact} label="Tempo na Bíblia" summary="Horas e vigílias">{!compact&&<h3>Horas e vigílias</h3>}{BIBLICAL_TIME_NOTES.map(item=><article key={item.id}><h4>{item.title}</h4><p>{item.explanation}</p><small>Conferir: {item.references}</small></article>)}</PanelSection>
 <details><summary>Fontes das equivalências</summary><ul>{CONTEXT_SOURCES.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul></details>
 </details>;
}
