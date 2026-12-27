import {
 AGRICULTURAL_CAUTION,AGRICULTURAL_CYCLE,BIBLICAL_CALENDAR_CAUTION,BIBLICAL_FEASTS,BIBLICAL_MONTHS,
 CULTURAL_CONTEXT_SOURCES,FEAST_EVIDENCE_LABELS,SYNCHRONISM_EVIDENCE_LABELS,culturalContextForChapter,
} from '../domain/biblical-cultural-context';

/** Supplement to the existing book-level context. Always optional and read-only. */
export function BiblicalCulturalContext({chapterId}:{chapterId:string}){
 const {months,feasts,agriculture,synchronisms}=culturalContextForChapter(chapterId);
 return <>
  {synchronisms.length>0&&<details><summary>Reis e profetas deste trecho</summary>
   {synchronisms.map(item=><article key={item.id}>
    <h4>{item.title}</h4><strong>{SYNCHRONISM_EVIDENCE_LABELS[item.evidence]}</strong>
    <p>{item.description}</p><small>Conferir: {item.references.map(reference=>reference.citation).join(' · ')}</small>
   </article>)}
  </details>}
  <details><summary>Calendário bíblico, festas e colheitas</summary>
   <p>{BIBLICAL_CALENDAR_CAUTION}</p>
   {months.length+feasts.length+agriculture.length>0&&<section aria-label="Contexto cultural deste capítulo">
    <h3>Relacionado ao capítulo</h3>
    {months.map(item=><article key={item.number}><h4>{item.name} · {item.number}º mês</h4><p>{item.note}</p><small>{item.references.map(reference=>reference.citation).join(' · ')}</small></article>)}
    {feasts.map(item=><FeastEntry key={item.id} item={item}/>)}
    {agriculture.length>0&&<p>{AGRICULTURAL_CAUTION}</p>}
    {agriculture.map(item=><AgriculturalEntry key={item.id} item={item}/>)}
   </section>}
   <details><summary>Os doze meses</summary>
    {BIBLICAL_MONTHS.map(item=><article key={item.number}><h4>{item.number}. {item.name}</h4><p>{item.gregorianApproximation}, aproximadamente. {item.note}</p><small>Conferir: {item.references.map(reference=>reference.citation).join(' · ')}</small></article>)}
   </details>
   <details><summary>As sete festas anuais de Levítico 23</summary>
    <p>O sábado semanal é uma observância distinta. Estas conexões não determinam calendários proféticos.</p>
    {BIBLICAL_FEASTS.map(item=><FeastEntry key={item.id} item={item}/>)}
   </details>
   <details><summary>O ciclo agrícola</summary>
    <p>{AGRICULTURAL_CAUTION}</p>{AGRICULTURAL_CYCLE.map(item=><AgriculturalEntry key={item.id} item={item}/>)}
   </details>
   <details><summary>Fontes e limites</summary><ul>{CULTURAL_CONTEXT_SOURCES.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul><p>As referências bíblicas acompanham cada entrada.</p></details>
  </details>
 </>;
}

function FeastEntry({item}:{item:(typeof BIBLICAL_FEASTS)[number]}){
 return <article><h4>{item.name}</h4><p>{item.timing}. {item.biblicalContext}</p>
 <small>Antigo Testamento: {item.old.map(reference=>reference.citation).join(' · ')}</small>
 <p><strong>{FEAST_EVIDENCE_LABELS[item.evidence]}</strong>: {item.newTestamentNote}</p>
 <small>Novo Testamento: {item.new.map(reference=>reference.citation).join(' · ')}</small></article>;
}
function AgriculturalEntry({item}:{item:(typeof AGRICULTURAL_CYCLE)[number]}){
 return <article><h4>{item.label}</h4><p>{item.season} (aproximadamente). {item.description}</p><small>Conferir: {item.references.map(reference=>reference.citation).join(' · ')}</small></article>;
}
