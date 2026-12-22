import {formationSourcesFor,formationConnectionsFor} from "../domain/formation-sources";

export function FormationSourceNotes({lessonId}:{lessonId:string}){
 const notes=formationConnectionsFor(lessonId);
 const sources=formationSourcesFor(lessonId);
 if(!sources.length)return null;
 return <details className="formation-source-notes">
  <summary>Fontes deste estudo</summary>
  <h3>Como os textos se conectam</h3>
  {notes.map(note=><p key={note}>{note}</p>)}
  <h3>Textos-base e bibliografia complementar</h3>
  <ul>{sources.map(source=><li key={source.url}>
   <strong>{source.kind}: </strong>
   {source.author&&<>{source.author}.{" "}</>}
   <a href={source.url} target="_blank" rel="noreferrer">{source.title}{source.locator&&" "+source.locator}</a>
   <p>{source.use}</p>
  </li>)}</ul>
 </details>;
}
