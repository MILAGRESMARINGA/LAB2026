import {ArrowLeft,ArrowRight,CheckCircle2,Church,Home,Users} from "lucide-react";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {readingCommunity,type GroupKind} from "../features/reading-community";
import {GroupInviteActions} from "./GroupInviteActions";
import "./access-page.css";

const kinds=[
 {kind:"family",label:"Família",detail:"3 ou mais pessoas, com pai ou mãe na liderança.",Icon:Home},
 {kind:"independent",label:"Independente",detail:"Amigos, trabalho ou futebol. Aberto a todos, com ou sem igreja.",Icon:Users},
 {kind:"church",label:"Igreja",detail:"Célula, GC, pequeno grupo ou leitura anual da igreja.",Icon:Church},
] as const;
export const groupKindLabel=(kind:GroupKind)=>kinds.find(item=>item.kind===kind)?.label??"Independente";

export function CreateReadingGroup({church,onCreated,onOpen,onBack}:{
 church:string|null;onCreated:()=>void;onOpen:(id:string)=>void;onBack:()=>void;
}){
 const heading=useRef<HTMLHeadingElement>(null);
 const pending=useRef(false);
 const request=useRef<string>();
 const [kind,setKind]=useState<GroupKind>();
 const [name,setName]=useState("");
 const [churchName,setChurchName]=useState("");
 const [created,setCreated]=useState<string>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const cleanName=name.trim().replace(/\s+/g," ");
 const cleanChurch=churchName.trim().replace(/\s+/g," ");
 const step=created?3:kind?2:1;
 const linked=kind==="church"&&Boolean(church)&&cleanChurch.toLocaleLowerCase("pt-BR")===church?.trim().toLocaleLowerCase("pt-BR");

 useEffect(()=>{
  heading.current?.focus();
  window.scrollTo(0,0);
 },[step]);

 function back(){
  if(step===2){setKind(undefined);setError("");return}
  onBack();
 }

 async function create(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!kind||cleanName.length<2||pending.current)return;
  pending.current=true;setBusy(true);setError("");
  try{
   request.current??=crypto.randomUUID();
   const result=await readingCommunity<{id:string}>("group_wizard_create",{
    kind,name:cleanName,linked,request:request.current,
    ...(kind==="church"?{church_name:cleanChurch}:{}),
   });
   setCreated(result.id);onCreated();
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível criar o grupo. Tente novamente.")}
  finally{pending.current=false;setBusy(false)}
 }

 return <section className="access-page group-create-page" aria-labelledby="group-create-title">
  <header className="access-top">
   <button className="access-back" type="button" aria-label={step===2?"Voltar para o tipo de grupo":"Voltar aos grupos"}
    onClick={back} disabled={busy}><ArrowLeft size={23} aria-hidden="true"/></button>
   <span className="access-wordmark">Criar grupo</span>
  </header>
  <div className="access-step">
   <span>Etapa {step} de 3</span>
   <div className="access-progress" role="progressbar" aria-label="Etapas da criação" aria-valuemin={0} aria-valuemax={3} aria-valuenow={step}>
    {[1,2,3].map(index=><span key={index} className={index<=step?"is-complete":""}/>)}
   </div>
  </div>
  <div className="access-content group-create-content">
   <div className="access-heading">
    {created&&<span className="access-icon"><CheckCircle2 size={28} aria-hidden="true"/></span>}
    <h1 id="group-create-title" ref={heading} tabIndex={-1}>
     {created?"Grupo criado!":kind?"Qual é o nome do grupo?":"Que tipo de grupo?"}
    </h1>
    {created&&<p>{cleanName}</p>}
   </div>
   {created?<div className="access-result-actions group-create-result">
    <GroupInviteActions group={created} name={cleanName} primaryOnly/>
    <button type="button" className="access-secondary" onClick={()=>onOpen(created)}>Ir para o grupo<ArrowRight size={20} aria-hidden="true"/></button>
   </div>:kind?<form className="access-form access-account-form" onSubmit={create}>
    <div className="access-field">
     <label htmlFor="group-wizard-name">Nome do grupo</label>
     <input id="group-wizard-name" value={name} onChange={e=>{setName(e.target.value);request.current=undefined}}
      required minLength={2} maxLength={100} disabled={busy} placeholder="Ex. O Caminho"/>
    </div>
    {kind==="church"&&<div className="access-field">
     <label htmlFor="group-wizard-church">Igreja</label>
     <input id="group-wizard-church" value={churchName} list={church?"group-my-church":undefined}
      onChange={e=>{setChurchName(e.target.value);request.current=undefined}} required minLength={2} maxLength={100} disabled={busy}/>
     {church&&<datalist id="group-my-church"><option value={church}/></datalist>}
    </div>}
    {error&&<p className="access-feedback" role="alert">{error}</p>}
    <button type="submit" className="access-primary" disabled={busy||cleanName.length<2||(kind==="church"&&cleanChurch.length<2)}>
     {busy?"Criando…":"Concluir e criar grupo"}<ArrowRight size={20} aria-hidden="true"/>
    </button>
   </form>:<div className="group-type-options">
    {kinds.map(({kind:item,label,detail,Icon})=><button type="button" key={item} className="access-secondary group-type-card" onClick={()=>{
     setKind(item);setChurchName(item==="church"?church??"":"");request.current=undefined;
    }}><Icon aria-hidden="true"/><span><strong>{label}</strong><small>{detail}</small></span></button>)}
   </div>}
  </div>
 </section>;
}
