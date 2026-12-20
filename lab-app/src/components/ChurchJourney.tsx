import {useEffect,useRef,useState} from "react";
import {supabase} from "../lib/supabase";
import {readingCommunity as rpc,type GroupResult} from "../features/reading-community";
import {message} from "./GroupDiscovery";
import {CreateReadingGroup} from "./CreateReadingGroup";
import "./access-page.css";

type Address={street:string;number?:string;district:string;city:string;state:string;cep:string};
type Branch=Address&{id:string;nickname:string};
type Church=Address&{legal:string;trade:string;branches:Branch[]};
const address=(a:Address)=>[a.street,a.number,a.district,a.city,a.state,a.cep].filter(Boolean).join(" · ");

async function lookup<T>(kind:"cnpj"|"cep",key:string){
 if(!supabase)throw Error("Conecte-se para consultar.");
 const {data,error}=await supabase.functions.invoke("church-registry",{body:{kind,key}});
 if(error){const body=await error.context?.json?.().catch(()=>null);throw Error(body?.error??"Consulta indisponível. Tente novamente.")}
 return data as T;
}

export function ChurchJourney({onClose,onChanged,onOpen}:{onClose:()=>void;onChanged:()=>void;onOpen:(id:string)=>void}){
 const [step,setStep]=useState(1),[cnpj,setCnpj]=useState(""),[church,setChurch]=useState<Church>();
 const [selection,setSelection]=useState(""),[other,setOther]=useState(false),[cep,setCep]=useState(""),[place,setPlace]=useState<Address>();
 const [number,setNumber]=useState(""),[nickname,setNickname]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [creating,setCreating]=useState(false),[groupList,setGroupList]=useState<GroupResult[]>(),[page,setPage]=useState(0);
 const [lookupRetry,retry]=useState(0);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus();window.scrollTo(0,0)},[step]);
 useEffect(()=>{if(!other||cep.length!==8)return;let live=true;
  void lookup<Address>("cep",cep).then(data=>{if(live){setPlace(data);setError("")}}).catch(e=>{if(live)setError(message(e))});
  return()=>{live=false};
 },[other,cep,lookupRetry]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError("");try{await fn()}catch(e){setError(message(e))}finally{setBusy(false)}}
 const local=church?.branches.find(b=>b.id===selection)??church;
 const list=(p:number)=>run(async()=>{const rows=await rpc<GroupResult[]>("discover_local_groups",{page:p});setGroupList(rows);setPage(p)});
 if(creating&&church)return <CreateReadingGroup initialChurch church={church.trade||church.legal} onCreated={onChanged} onBack={()=>setCreating(false)} onOpen={onOpen}/>;
 return <section className="access-page group-create-page" aria-label="Vínculo de igreja"><header className="access-top">
 <button className="access-back" aria-label="Voltar" disabled={busy} onClick={()=>{if(step===2){setStep(1);setOther(false)}else onClose()}}>←</button>
 <span className="access-wordmark">Minha igreja</span></header>
 <div className="access-step"><span>Etapa {step} de 3</span><div className="access-progress" role="progressbar" aria-label="Cadastro de igreja" aria-valuenow={step} aria-valuemin={0} aria-valuemax={3}>{[1,2,3].map(n=><span key={n} className={n<=step?"is-complete":""}/>)}</div></div>
 <div className="access-content group-create-content"><h1 ref={heading} tabIndex={-1}>{["Localizar CNPJ","Sede ou congregação","Grupo de leitura da igreja"][step-1]}</h1>
 {step===1&&<form className="access-form" onSubmit={e=>{e.preventDefault();void run(async()=>{setChurch(await lookup<Church>("cnpj",cnpj));setSelection("")})}}>
 <label className="access-field">CNPJ<input autoCapitalize="characters" placeholder="00.000.000/0001-00" value={cnpj} disabled={busy} onChange={e=>{setCnpj(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,14));setChurch(undefined);setError("")}}/></label>
 {!church?<button className="access-primary" disabled={busy||cnpj.length!==14}>{busy?"Consultando…":"Consultar CNPJ"}</button>:<>
 <strong>{church.legal}</strong>{church.trade&&<span>{church.trade}</span>}<p>{address(church)}</p><h2>É essa a sua igreja?</h2>
 <button className="access-primary" type="button" onClick={()=>setStep(2)}>Sim</button><button className="access-secondary" type="button" onClick={()=>{setChurch(undefined);setCnpj("");setError("Informe o CNPJ da sua igreja local.")}}>Não</button></>}</form>}
 {step===2&&church&&<div className="access-form">{!other?<><label className="access-field">Local de frequência<select value={selection} onChange={e=>setSelection(e.target.value)}>
 <option value="">Sede · {church.trade||church.legal}</option>{church.branches.map(b=><option key={b.id} value={b.id}>{b.nickname}</option>)}</select></label>
 {local&&<p>{address(local)}</p>}<h2>Esse é o local onde você frequenta?</h2></>:<>
 <label className="access-field">CEP<input inputMode="numeric" value={cep} onChange={e=>{setCep(e.target.value.replace(/\D/g,"").slice(0,8));setPlace(undefined);setError("")}}/></label>
 {place?<p>{address(place)}</p>:cep.length===8&&<span role="status">{error?<button onClick={()=>retry(n=>n+1)}>Consultar CEP novamente</button>:"Consultando CEP…"}</span>}
 <label className="access-field">Número<input maxLength={16} value={number} onChange={e=>setNumber(e.target.value)}/></label>
 <label className="access-field">Apelido da congregação<input maxLength={100} value={nickname} onChange={e=>setNickname(e.target.value)}/></label></>}
 <button className="access-primary" disabled={busy||other&&(!place||!number.trim()||nickname.trim().length<2)} onClick={()=>void run(async()=>{
  await rpc("registry_link",{key:cnpj,...(other?{cep,number,nickname}:{branch:selection||null})});onChanged();setStep(3);
 })}>{other?"Vincular congregação":"Sim, frequento aqui"}</button>
 <button className="access-secondary" disabled={busy} onClick={()=>{setOther(!other);setError("")}}>{other?"Escolher local cadastrado":"Não, frequento outro local"}</button></div>}
 {step===3&&<div className="access-form"><button className="access-primary" disabled={busy} onClick={()=>void list(0)}>Entrar em um grupo existente</button>
 {groupList?.length===0&&<p>Ainda não há grupos neste local.</p>}{groupList?.slice(0,12).map(g=><article key={g.id}><strong>{g.name}</strong><p>{g.leader}</p>
 <button disabled={busy||!!g.status} onClick={()=>void run(async()=>{const r=await rpc<{state:GroupResult["status"]}>("request",{group:g.id});setGroupList(rows=>rows?.map(x=>x.id===g.id?{...x,status:r.state}:x))})}>{g.status==="pending"?"Aguardando aprovação":g.status==="member"?"Você já participa":g.status==="declined"?"Pedido recusado":"Solicitar entrada"}</button></article>)}
 {!!page&&<button disabled={busy} onClick={()=>void list(page-1)}>Anterior</button>}{groupList&&groupList.length>12&&<button disabled={busy} onClick={()=>void list(page+1)}>Próxima</button>}
 <button className="access-secondary" onClick={()=>setCreating(true)}>Criar grupo da igreja</button><button className="community-back" onClick={onClose}>Concluir</button></div>}
 {error&&<p role="alert">{error}</p>}</div></section>;
}
