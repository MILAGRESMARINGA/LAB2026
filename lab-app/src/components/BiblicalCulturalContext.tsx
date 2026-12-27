import {
 AGRICULTURAL_CAUTION,AGRICULTURAL_CYCLE,BIBLICAL_CALENDAR_CAUTION,BIBLICAL_FEASTS,BIBLICAL_MONTHS,
 CULTURAL_CONTEXT_SOURCES,FEAST_EVIDENCE_LABELS,SYNCHRONISM_EVIDENCE_LABELS,culturalContextForChapter,type CulturalReference,
} from '../domain/biblical-cultural-context';

export type CulturalReferenceNavigation={canOpen:(reference:CulturalReference)=>boolean;open:(reference:CulturalReference)=>void};

function References({references,label,navigation}:{references:readonly CulturalReference[];label?:string;navigation?:CulturalReferenceNavigation}){
 return <small className="biblical-cultural-references">{label&&`${label}: `}{references.map((reference,i)=><span key={reference.citation}>
  {i>0&&' · '}{navigation?.canOpen(reference)?<button type="button" className="biblical-reference-button" aria-label={`Ler ${reference.citation}`} onClick={()=>navigation.open(reference)}>{reference.citation}</button>:reference.citation}
 </span>)}</small>;
}

/** Supplement to the existing book-level context. Always optional and read-only. */
export function BiblicalCulturalContext({chapterId,navigation}:{chapterId:string;navigation?:CulturalReferenceNavigation}){
 const {months,feasts,agriculture,synchronisms}=culturalContextForChapter(chapterId);
 return <>
  {synchronisms.length>0&&<details><summary>Reis e profetas deste trecho</summary>
   {synchronisms.map(item=><article key={item.id}>
    <h4>{item.title}</h4><strong>{SYNCHRONISM_EVIDENCE_LABELS[item.evidence]}</strong>
    <p>{item.description}</p><References label="Conferir" references={item.references} navigation={navigation}/>
   </article>)}
  </details>}
  <details><summary>Calendário bíblico, festas e colheitas</summary>
   {months.length+feasts.length+agriculture.length>0&&<section aria-label="Contexto cultural deste capítulo">
    <h3>Relacionado ao capítulo</h3>
    {months.map(item=><article key={item.number}><h4>{item.name} · {item.number}º mês</h4><p>{item.note}</p><References references={item.references} navigation={navigation}/></article>)}
    {feasts.map(item=><FeastEntry key={item.id} item={item} navigation={navigation}/>)}
    {agriculture.length>0&&<p>{AGRICULTURAL_CAUTION}</p>}
    {agriculture.map(item=><AgriculturalEntry key={item.id} item={item} navigation={navigation}/>)}
   </section>}
   <p>{BIBLICAL_CALENDAR_CAUTION}</p>
   <details><summary>Os doze meses</summary>
    {BIBLICAL_MONTHS.map(item=><article key={item.number}><h4>{item.number}. {item.name}</h4><p>{item.gregorianApproximation}, aproximadamente. {item.note}</p><References label="Conferir" references={item.references} navigation={navigation}/></article>)}
   </details>
   <details><summary>As sete festas anuais de Levítico 23</summary>
    <p>O sábado semanal é uma observância distinta. Estas conexões não determinam calendários proféticos.</p>
    {BIBLICAL_FEASTS.map(item=><FeastEntry key={item.id} item={item} navigation={navigation}/>)}
   </details>
   <details><summary>O ciclo agrícola</summary>
    <p>{AGRICULTURAL_CAUTION}</p>{AGRICULTURAL_CYCLE.map(item=><AgriculturalEntry key={item.id} item={item} navigation={navigation}/>)}
   </details>
   <details><summary>Fontes e limites</summary><ul>{CULTURAL_CONTEXT_SOURCES.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul><p>As referências bíblicas acompanham cada entrada.</p></details>
  </details>
 </>;
}

function FeastEntry({item,navigation}:{item:(typeof BIBLICAL_FEASTS)[number];navigation?:CulturalReferenceNavigation}){
 return <article><h4>{item.name}</h4><p>{item.timing}. {item.biblicalContext}</p>
 <References label="Antigo Testamento" references={item.old} navigation={navigation}/>
 <p><strong>{FEAST_EVIDENCE_LABELS[item.evidence]}</strong>: {item.newTestamentNote}</p>
 <References label="Novo Testamento" references={item.new} navigation={navigation}/></article>;
}
function AgriculturalEntry({item,navigation}:{item:(typeof AGRICULTURAL_CYCLE)[number];navigation?:CulturalReferenceNavigation}){
 return <article><h4>{item.label}</h4><p>{item.season} (aproximadamente). {item.description}</p><References label="Conferir" references={item.references} navigation={navigation}/></article>;
}
