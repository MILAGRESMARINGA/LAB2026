import {CheckCircle2,ChevronLeft,Church,Home,Users,X} from "lucide-react";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {readingCommunity,type GroupKind} from "../features/reading-community";
import {GroupInviteActions} from "./GroupInviteActions";

const kinds=[
 {kind:"family",label:"Família",detail:"3 ou mais pessoas, com pai ou mãe na liderança.",Icon:Home},
 {kind:"independent",label:"Independente",detail:"Amigos, colegas ou qualquer pessoa, com ou sem igreja.",Icon:Users},
 {kind:"church",label:"Igreja",detail:"Célula, GC ou grupo de leitura da igreja.",Icon:Church},
] as const;

export const groupKindLabel=(kind:GroupKind)=>kinds.find(item=>item.kind===kind)?.label??"Independente";

export function CreateReadingGroup({church,onCreated,onClose}:{
 church:string|null;onCreated:()=>void;onClose:()=>void;
}){
 const dialog=useRef<HTMLDialogElement>(null);
 const input=useRef<HTMLInputElement>(null);
 const completed=useRef<HTMLHeadingElement>(null);
 const pending=useRef(false);
 const request=useRef<string>();
 const [kind,setKind]=useState<GroupKind>();
 const [name,setName]=useState("");
 const [linked,setLinked]=useState(false);
 const [created,setCreated]=useState<string>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const cleanName=name.trim().replace(/\s+/g," ");

 useEffect(()=>{
  const element=dialog.current;
  const trigger=document.activeElement;
  element?.showModal();
  return ()=>{element?.close();if(trigger instanceof HTMLElement)trigger.focus()};
 },[]);
 useEffect(()=>{
  if(created)completed.current?.focus();
  else if(kind)input.current?.focus();
 },[kind,created]);

 async function create(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!kind||cleanName.length<2||pending.current)return;
  pending.current=true;
  setBusy(true);setError("");
  try{
   request.current??=crypto.randomUUID();
   const result=await readingCommunity<{id:string}>("group_create",{kind,name:cleanName,linked,request:request.current});
   setCreated(result.id);
   onCreated();
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível criar o grupo. Tente novamente.")}
  finally{setBusy(false);pending.current=false}
 }

 return <dialog ref={dialog} className="cup group-create-modal" aria-labelledby="group-create-title"
  onCancel={e=>{e.preventDefault();if(!pending.current)onClose()}}>
  <header>
   {kind&&!created&&<button type="button" className="group-icon-button" aria-label="Voltar para os tipos de grupo" disabled={busy}
    onClick={()=>{setKind(undefined);setLinked(false);setError("");request.current=undefined}}><ChevronLeft aria-hidden="true"/></button>}
   <p>Passo {created?3:kind?2:1} de 3</p>
   <button type="button" className="group-icon-button" aria-label="Fechar criação" onClick={onClose} disabled={busy}><X aria-hidden="true"/></button>
  </header>
  {created?<div className="group-create-content">
   <CheckCircle2 size={32} aria-hidden="true"/>
   <h2 id="group-create-title" ref={completed} tabIndex={-1}>Grupo criado!</h2>
   <p>{cleanName}</p>
   <GroupInviteActions group={created} name={cleanName}/>
   <button type="button" onClick={onClose}>Voltar aos grupos</button>
  </div>:kind?<form className="group-create-content" onSubmit={create}>
   <h2 id="group-create-title">Qual é o nome do grupo?</h2>
   <label>Nome do grupo
    <input ref={input} value={name} onChange={e=>{setName(e.target.value);request.current=undefined}} required minLength={2} maxLength={100} disabled={busy}/>
   </label>
   {kind==="church"&&(church?<label className="group-check">
    <input type="checkbox" checked={linked} disabled={busy} onChange={e=>{setLinked(e.target.checked);request.current=undefined}}/> Vincular à {church}
   </label>:<p className="muted">Você pode criar o grupo sem vínculo com uma igreja.</p>)}
   {error&&<p role="alert">{error}</p>}
   <button type="submit" className="cup-primary" disabled={busy||cleanName.length<2}>{busy?"Criando…":"Concluir e criar grupo"}</button>
  </form>:<div className="group-create-content">
   <h2 id="group-create-title">Que tipo de grupo?</h2>
   {kinds.map(({kind,label,detail,Icon})=><button type="button" key={kind} className="group-type-card" onClick={()=>setKind(kind)}>
    <Icon aria-hidden="true"/><span><strong>{label}</strong><small>{detail}</small></span>
   </button>)}
  </div>}
 </dialog>;
}
