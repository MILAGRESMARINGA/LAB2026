import {useRef,useState} from "react";
import {supabase} from "../lib/supabase";
import {cup} from "../features/cup";
import {readingCommunity} from "../features/reading-community";
import {message} from "./GroupDiscovery";
import "./access-page.css";

type ChurchHit={id:string;name:string;city:string;state?:string;neighborhood?:string};
type RegistryPlace={city:string;state?:string};
type RegistryChurch=RegistryPlace&{trade:string;legal:string;cep:string;street:string;number:string;district:string};
type RegistryLink={church:string};
type RegistryDetails=RegistryChurch&{cnpj:string;cep:string;street:string;number:string;district:string};
const clean=(value:string)=>value.trim().replace(/\s+/g," ");
const keyOf=(value:string)=>clean(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function matchingCity(hits:ChurchHit[],city:string,state?:string){
 const target=keyOf(city),uf=keyOf(state??"");
 return (Array.isArray(hits)?hits:[]).filter(hit=>typeof hit.city==="string"&&keyOf(hit.city)===target&&
  (!uf||(typeof hit.state==="string"&&keyOf(hit.state)===uf)));
}
function directoryTerm(name:string,city:string){
 return clean(clean(name).slice(0,Math.max(2,99-clean(city).length))+" "+clean(city));
}
async function lookup<T>(kind:"cnpj"|"cep",key:string){
 if(!supabase)throw Error("Conecte-se para consultar.");
 const {data,error}=await supabase.functions.invoke("church-registry",{body:{kind,key}});
 if(error){
  const body=await error.context?.json?.().catch(()=>null);
  throw Error(body?.error??"Consulta indisponível. Tente novamente.");
 }
 return data as T;
}

export function ChurchJourney({onClose,onChanged,onSkip=onClose,onSupport,initialName=""}:{
 onClose:()=>void;onChanged:()=>void;onSkip?:()=>void;onSupport?:()=>void;initialName?:string;
}){
 const [name,setName]=useState(""),[city,setCity]=useState("");
 const [cnpj,setCnpj]=useState(""),[cep,setCep]=useState("");
 const [registryReady,setRegistryReady]=useState(false);
 const [registryDetails,setRegistryDetails]=useState<RegistryDetails>();
 const [advanced,setAdvanced]=useState(false);
 const [results,setResults]=useState<ChurchHit[]>();
 const [selected,select]=useState<ChurchHit>();
 const [pending,setPending]=useState<ChurchHit>();
 const [linkedChurch,setLinkedChurch]=useState("");
 const [label,setLabel]=useState(initialName);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const inflight=useRef(false);
 async function run(job:()=>Promise<void>){
  if(inflight.current)return;
  inflight.current=true;setBusy(true);setError("");
  try{await job()}catch(e){setError(message(e))}
  finally{inflight.current=false;setBusy(false)}
 }
 function clearResults(){setResults(undefined);select(undefined);setRegistryReady(false);setRegistryDetails(undefined);setError("")}
 async function find(churchName:string,churchCity:string,state?:string){
  setResults(undefined);select(undefined);
  const hits=await cup<ChurchHit[]>("church_find",{name:directoryTerm(churchName,churchCity)});
  setResults(matchingCity(hits,churchCity,state));
 }
 const validLabel=clean(label).length>=2&&!/[@\p{Cc}]/u.test(label);
 const searchReady=clean(name).length>=2&&clean(city).length>=2;
 const location=(hit:ChurchHit)=>[hit.neighborhood,hit.city,hit.state].filter(Boolean).join(" · ");
 return <section className="access-page group-create-page" aria-labelledby="church-discovery-title">
  <header className="access-top"><button type="button" className="access-back" aria-label="Voltar" disabled={busy}
   onClick={selected&&!pending?()=>{select(undefined);setError("")}:onClose}>←</button><span className="access-wordmark">Minha igreja</span></header>
  <div className="access-content group-create-content">
   <h1 id="church-discovery-title">{linkedChurch?"Igreja vinculada":pending?"Pedido enviado":selected?"Confirmar pedido":"Encontre sua igreja"}</h1>
   {linkedChurch?<div className="access-form">
    <p role="status"><strong>{linkedChurch}</strong> foi cadastrada e vinculada ao seu perfil. Agora você pode criar ou entrar em um grupo dessa igreja.</p>
    <button type="button" className="access-primary" onClick={onSkip}>Continuar</button>
   </div>:null}
   {!linkedChurch&&pending?<div className="access-form">
    <p role="status">Seu pedido para {pending.name} está aguardando aprovação da liderança. Você já pode continuar sua leitura.</p>
    <button type="button" className="access-primary" onClick={onSkip}>Continuar lendo</button>
   </div>:!linkedChurch&&selected?<form className="access-form" onSubmit={e=>{
    e.preventDefault();if(!validLabel)return;
    void run(async()=>{await cup("church_request",{target:selected.id,label:clean(label)});setPending(selected);onChanged()});
   }}>
    <strong>{selected.name}</strong><p>{location(selected)}</p>
    <p>Seu nome de apresentação será compartilhado com a liderança para analisar o pedido de vínculo.</p>
    <label className="access-field">Nome de apresentação<input value={label} disabled={busy} maxLength={60} autoComplete="name" required
     onChange={e=>setLabel(e.target.value)}/></label>
    <button type="submit" className="access-primary" disabled={busy||!validLabel}>{busy?"Enviando…":"Solicitar vínculo"}</button>
    <button type="button" className="access-secondary" disabled={busy} onClick={()=>{select(undefined);setError("")}}>Escolher outra igreja</button>
   </form>:!linkedChurch?<>
    <p>Busque pelo nome e pela cidade. Vincular uma igreja é opcional.</p>
    <form className="access-form" onSubmit={e=>{e.preventDefault();if(searchReady)void run(()=>find(name,city))}}>
     <label className="access-field">Nome da igreja<input value={name} disabled={busy} maxLength={100} required
      onChange={e=>{setName(e.target.value);clearResults()}}/></label>
     <label className="access-field">Cidade<input value={city} disabled={busy} maxLength={80} required
      onChange={e=>{setCity(e.target.value);clearResults()}}/></label>
     <button type="submit" className="access-primary" disabled={busy||!searchReady}>{busy?"Consultando…":"Buscar igreja"}</button>
    </form>
    {results&&<div className="access-form" aria-label="Resultado da busca de igrejas">
     {!results.length?<><p role="status">{registryDetails?"Encontramos os dados deste CNPJ, mas a igreja ainda não está cadastrada no LABGAME. Confira os dados abaixo para continuar.":"Não encontramos sua igreja no LABGAME. Não foi criado nenhum cadastro."}</p>
      {onSupport&&<button type="button" className="access-secondary" onClick={onSupport}>Falar com o suporte</button>}</>:
      results.map(hit=><article key={hit.id}><button type="button" className="access-secondary" onClick={()=>{select(hit);setError("")}}>
       <strong>{hit.name}</strong><br/>{location(hit)}</button></article>)}
    </div>}
    <div className="access-form">
     <button type="button" className="access-text" onClick={()=>setAdvanced(!advanced)} aria-expanded={advanced} aria-controls="church-alternate-lookups">
      {advanced?"Ocultar busca por código":"Tenho o CNPJ ou CEP (opcional)"}
     </button>
     <div id="church-alternate-lookups" hidden={!advanced}>
      <p>Consulte o CNPJ para conferir os dados oficiais. Depois, você pode cadastrar e vincular a igreja ao seu perfil. O CEP apenas preenche a cidade.</p>
      <div className="access-fields">
       <label className="access-field">CNPJ<input value={cnpj} disabled={busy} autoCapitalize="characters" maxLength={18}
        onChange={e=>{setCnpj(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,14));setRegistryReady(false);setRegistryDetails(undefined)}}/></label>
       <button type="button" className="access-secondary" disabled={busy||cnpj.length!==14} onClick={()=>void run(async()=>{
        const match=await lookup<RegistryChurch>("cnpj",cnpj);
        const fullName=clean(match.trade||match.legal||""),locality=clean(match.city||"");
        if(fullName.length<2||locality.length<2)throw Error("O CNPJ não retornou nome e cidade para a busca.");
        setRegistryDetails({...match,cnpj,cep:clean(match.cep||""),street:clean(match.street||""),number:clean(match.number||""),district:clean(match.district||"")});
        setRegistryReady(true);
        setName(fullName);setCity(locality);await find(fullName,locality,match.state);
        const legal=clean(match.legal||"");
        if(legal.length>=2&&keyOf(legal)!==keyOf(fullName)){
         // Prefer the trade name as the visible query; merge matches under the legal name.
         const alt=await cup<ChurchHit[]>("church_find",{name:directoryTerm(legal,locality)});
         const found=matchingCity(alt,locality,match.state);
         setResults(current=>Array.from(new Map([...(current??[]),...found].map(hit=>[hit.id,hit])).values()));
        }
       })}>Buscar igreja pelo CNPJ</button>
       {registryDetails&&<p role="status"><strong>{registryDetails.trade||registryDetails.legal}</strong><br/>{registryDetails.legal}{registryDetails.district?` · ${registryDetails.district}`:""}<br/>{registryDetails.city} · {registryDetails.state}{registryDetails.cep?` · CEP ${registryDetails.cep}`:""}{registryDetails.street?` · ${registryDetails.street}${registryDetails.number?`, ${registryDetails.number}`:""}`:""}</p>}
       {registryReady&&cnpj.length===14&&<button type="button" className="access-primary" disabled={busy} onClick={()=>void run(async()=>{
        const result=await readingCommunity<RegistryLink>("registry_link",{key:cnpj});
        setLinkedChurch(result.church||name);onChanged();
       })}>{busy?"Cadastrando…":"Cadastrar e vincular igreja"}</button>}
       <label className="access-field">CEP<input value={cep} disabled={busy} inputMode="numeric"
        onChange={e=>setCep(e.target.value.replace(/\D/g,"").slice(0,8))}/></label>
       <button type="button" className="access-secondary" disabled={busy||cep.length!==8} onClick={()=>void run(async()=>{
        const place=await lookup<RegistryPlace>("cep",cep);
        const locality=clean(place.city||"");
        if(locality.length<2)throw Error("O CEP não retornou uma cidade.");
        setCity(locality);clearResults();
       })}>Preencher cidade pelo CEP</button>
      </div>
     </div>
    </div>
   </>:null}
   {error&&<p role="alert">{error}</p>}
   {!pending&&!linkedChurch&&<button type="button" className="access-secondary" disabled={busy} onClick={onSkip}>Continuar sem vincular igreja</button>}
  </div>
 </section>;
}
