import {useState,type FormEvent} from "react";
import {cohortDraft,type CohortDraft} from "../features/cohort-drafts";
import type {CommunityGroup} from "../features/reading-community";

type DraftGroup=Pick<CommunityGroup,"id"|"role"|"is_member">;
const failure=(e:unknown)=>e instanceof Error?e.message:"Não foi possível acessar o rascunho.";

export function CohortDraftButton({group}:{group:DraftGroup}){
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const [draft,setDraft]=useState<CohortDraft|null>();
 const [title,setTitle]=useState("");
 const [error,setError]=useState("");
 async function load(){
  setOpen(true);setError("");setBusy(true);
  try{setDraft(await cohortDraft(group.id))}
  catch(e){setDraft(undefined);setError(failure(e))}
  finally{setBusy(false)}
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||draft!==null||title.trim().length<2)return;
  setError("");setBusy(true);
  try{setDraft(await cohortDraft(group.id,title.trim()))}
  catch(e){setError(failure(e))}
  finally{setBusy(false)}
 }
 if(!group.is_member||(group.role!=="Líder"&&group.role!=="Colíder"))return null;
 return <div className="community-actions">
  {!open?<button type="button" onClick={()=>void load()}>Criar turma (rascunho)</button>:<section aria-label="Rascunho privado da turma">
   <h3>Rascunho privado</h3>
   <p>Visível só para a liderança do grupo. Não envia convites, não inscreve ninguém, não inicia leitura e não altera XP.</p>
   {error&&<p role="alert">{error}</p>}
   {busy&&<p role="status">{draft===null?"Salvando rascunho…":"Consultando rascunho…"}</p>}
   {draft?<p role="status">Rascunho salvo: <strong>{draft.title}</strong></p>:draft===null?<form onSubmit={save}>
    <label>Nome da turma <input value={title} onChange={e=>setTitle(e.target.value)} required minLength={2} maxLength={100}/></label>
    <button type="submit" disabled={busy||title.trim().length<2}>Salvar rascunho</button>
   </form>:!busy&&<button type="button" onClick={()=>void load()}>Tentar novamente</button>}
   <button type="button" disabled={busy} onClick={()=>{setOpen(false);setTitle("")}}>Fechar rascunho</button>
  </section>}
 </div>;
}
