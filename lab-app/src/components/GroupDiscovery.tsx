import {useEffect,useState} from "react";
import {readingCommunity as rpc} from "../features/reading-community";
import {supabase} from "../lib/supabase";

export const message=(err:unknown)=>err instanceof Error?err.message:"Tente novamente.";
type Person={id:string;name:string;alias?:string};
type Invite={id:string;group:string;sender:string};

export function PeopleSearch({group}:{group:string}){
 const [term,setTerm]=useState(""),[rows,setRows]=useState<Person[]>(),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 async function act(person?:Person){
  setBusy(true);setNotice("");
  try{
   if(person){
    const receipt=await rpc<{id:string}>("discover_invite_person",{group,reader:person.id});
    setRows(items=>items?.filter(item=>item.id!==person.id));setNotice("Convite enviado.");
    void supabase?.functions.invoke("group-reading-push",{body:{alert:receipt.id}}).catch(()=>undefined);
   }else setRows(await rpc<Person[]>("discover_people",{group,name:term.trim()}));
  }catch(err){setNotice(message(err))}finally{setBusy(false)}
 }
 return <details><summary>Buscar e convidar pessoa</summary><form className="cup-stack" onSubmit={e=>{e.preventDefault();void act()}}>
  <label>Nome, apelido ou celular<input value={term} onChange={e=>{setTerm(e.target.value);setRows(undefined)}} maxLength={100} disabled={busy}/></label>
  <button disabled={busy||term.trim().length<3}>Buscar pessoa</button></form>
  {rows?.map(p=><div className="community-search-result" key={p.id}><strong>{p.name}</strong>{p.alias&&p.alias!==p.name&&<small>{p.alias}</small>}
   <button disabled={busy} onClick={()=>void act(p)}>Convidar</button></div>)}
  {rows?.length===0&&!notice&&<p>Nenhuma pessoa encontrada.</p>}{notice&&<p role="status">{notice}</p>}</details>;
}

export function DiscoverySettings({group,church}:{group:string;church:boolean}){
 const [data,setData]=useState<{code:string;visible:boolean}>(),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;void rpc<typeof data>("discover_settings",{group}).then(v=>{if(live)setData(v)}).catch(e=>{if(live)setError(message(e))});return()=>{live=false}},[group]);
 async function toggle(visible:boolean){setBusy(true);try{setData(await rpc("discover_visibility",{group,visible}));setError("")}catch(e){setError(message(e))}finally{setBusy(false)}}
 return <div>{data&&<><p>Código do grupo <strong>{data.code}</strong></p>{!church&&<label><input type="checkbox" checked={data.visible} disabled={busy} onChange={e=>void toggle(e.target.checked)}/> Visível na busca</label>}</>}{error&&<p role="alert">{error}</p>}</div>;
}

export function PersonalInvites({onChanged}:{onChanged:()=>void}){
 const [rows,setRows]=useState<Invite[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let live=true;async function load(){try{const list=await rpc<Invite[]>("discover_inbox");if(live)setRows(list)}catch(e){if(live)setError(message(e))}}
 void load();const timer=window.setInterval(()=>{if(!document.hidden)void load()},45000);window.addEventListener("focus",load);
 return()=>{live=false;clearInterval(timer);window.removeEventListener("focus",load)}},[]);
 async function respond(invite:string,accept:boolean){setBusy(true);setError("");try{await rpc("discover_respond",{invite,accept});setRows(list=>list.filter(i=>i.id!==invite));onChanged()}catch(e){setError(message(e))}finally{setBusy(false)}}
 if(!rows.length&&!error)return null;
 return <section className="community-card"><h2>Convites recebidos</h2>{rows.map(i=><div key={i.id}><strong>{i.group}</strong><p>Convite de {i.sender}</p>
 <div className="community-actions"><button disabled={busy} onClick={()=>void respond(i.id,true)}>Aceitar</button><button disabled={busy} onClick={()=>void respond(i.id,false)}>Recusar</button></div></div>)}{error&&<p role="alert">{error}</p>}</section>;
}
