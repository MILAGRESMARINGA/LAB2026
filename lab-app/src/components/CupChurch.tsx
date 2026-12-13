import {useEffect,useRef,useState} from "react";
import type {ReactNode} from "react";
import {setGCCompetition} from "../features/lab-game";
import {cup} from "../features/cup";
import "./cup-church.css";

const roles={pastor:"Pastor ou gestor",coordinator:"Coordenador",leader:"Líder de GC",member:"Participante"};
type Role=keyof typeof roles;
type Member={id:string;label:string;role:Role;available:boolean};
type Item={id:string;label:string;name?:string;location?:string};
type ChurchResult={id:string;name:string;city:string;neighborhood:string;pastor:string};
type Group={id:string;name:string;mine:boolean;count:number;linked:boolean;pending:boolean;protocol:string|null;owner:string|null;coordinator:string|null;league:boolean};
type Home={available:boolean;protocol:string|null;personal:string|null;church:string|null;pending:string|null;role:Role|null;groups:Group[]|null;admin:boolean;members:Member[]|null;requests:Item[]|null;links:Item[]|null;applications:Item[]|null;nominations:Item[]|null};
type Share={group:string;name:string;token:string;expires:string};
type Invitation={name:string;church:string|null};
const inviteKey="labgame.cup.invite";
function pendingInvite(){
 if(typeof window==="undefined")return "";
 const value=new URLSearchParams(window.location.hash.slice(1)).get("convite");
 if(value&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value))return value;
 try{return sessionStorage.getItem(inviteKey)||""}catch{return ""}
}
const explain=(e:unknown)=>e instanceof Error?e.message:"Não foi possível concluir. Tente novamente.";

function Pages<T extends {id:string}>({items,render,empty}:{items:T[];render:(row:T)=>ReactNode;empty:string}){
 const [index,setIndex]=useState(0);
 if(!items.length)return <p>{empty}</p>;
 const pages=Math.ceil(items.length/3);
 const page=Math.min(index,pages-1);
 return <>
  {items.slice(page*3,page*3+3).map(item=><article className="cg-item" key={item.id}>{render(item)}</article>)}
  {pages>1&&<div className="cg-line">
   <button type="button" disabled={!page} onClick={()=>setIndex(page-1)}>Anterior</button>
   <span aria-live="polite">{page+1} de {pages}</span>
   <button type="button" disabled={page===pages-1} onClick={()=>setIndex(page+1)}>Próxima</button>
  </div>}
 </>;
}

export function CupChurch({onChange}:{onChange:()=>void}){
 const [token,setToken]=useState(pendingInvite);
 const [invite,setInvite]=useState<Invitation>();
 const [home,setHome]=useState<Home>();
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [revision,setRevision]=useState(0);
 const [tab,setTab]=useState("church");
 const [search,setSearch]=useState("");
 const [results,setResults]=useState<ChurchResult[]>();
 const [label,setLabel]=useState("");
 const [city,setCity]=useState("");
 const [state,setState]=useState("PR");
 const [neighborhood,setNeighborhood]=useState("");
 const [pastorName,setPastorName]=useState("");
 const [address,setAddress]=useState("");
 const [names,setNames]=useState("");
 const [filter,setFilter]=useState("");
 const [share,setShare]=useState<Share>();
 const pending=useRef(false);
 useEffect(()=>{
  let live=true;
  setError("");
  if(token){
   void cup<Invitation>("church_preview",{token}).then(data=>{if(live)setInvite(data)}).catch(e=>{if(live)setError(explain(e))});
  }else{
   void cup<Home>("church_home").then(data=>{if(live)setHome(data)}).catch(e=>{if(live)setError(explain(e))});
  }
  return ()=>{live=false};
 },[revision,token]);
 function clearInvite(){
  try{sessionStorage.removeItem(inviteKey)}catch{/* Private mode. */}
  if(new URLSearchParams(window.location.hash.slice(1)).has("convite")){
   try{history.replaceState(null,"",window.location.pathname+window.location.search)}catch{/* Private mode. */}
  }
  setInvite(undefined);setToken("");
 }
 async function run(job:()=>Promise<void>){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");setNotice("");
  try{await job()}catch(e){setError(explain(e))}
  finally{pending.current=false;setBusy(false)}
 }
 function apply(action:string,data:Record<string,unknown>,message:string,confirmText?:string){
  if(confirmText&&!window.confirm(confirmText))return;
  void run(async()=>{
   await cup("church_"+action,data);
   if(action==="accept")clearInvite();
   if(action==="create"){setNames("");setTab("groups")}
   if(action==="leave"){setTab("church");setResults(undefined)}
   setShare(undefined);setNotice(message);setFilter("");setHome(undefined);setRevision(n=>n+1);onChange();
  });
 }
 const message=<>{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}</>;
 if(token)return <section className="cg-pane">
  <h2>Convite para o GC</h2>{message}
  {invite?<><h3>{invite.name}</h3><p>{invite.church}</p>
   <p>Ao entrar, você concorda em participar deste grupo. O líder verá seu vínculo. A inscrição na igreja e a participação no ranking são separadas.</p>
   <button type="button" className="cup-primary" disabled={busy} onClick={()=>apply("accept",{token},"Você entrou no GC.")}>Entrar neste GC</button>
  </>:!error&&<p role="status">Conferindo o convite…</p>}
  <button disabled={busy} type="button" onClick={clearInvite}>Descartar convite</button>
 </section>;
 if(!home)return error?<>{message}<button type="button" onClick={()=>setRevision(n=>n+1)}>Tentar novamente</button></>:<p role="status">Abrindo sua comunidade…</p>;
 const pastor=home.role==="pastor";
 const canCreate=home.role==="pastor"||home.role==="leader";
 const members=home.members??[];
 const groups=home.groups??[];
 const requests=home.requests??[];
 const applications=home.applications??[];
 const nominations=home.nominations??[];
 const links=home.links??[];
 const queue=[...applications,...nominations,...requests,...links];
 const normalized=filter.toLocaleLowerCase("pt-BR");
 const matches=(value:string)=>value.toLocaleLowerCase("pt-BR").includes(normalized);
 const url=share?window.location.origin+"/?tab=ranking#convite="+share.token:"";
 function inviteGroup(g:Group){
  void run(async()=>{
   const info=await cup<{token:string;expires:string}>("church_invite",{group:g.id});
   setShare({...info,group:g.id,name:g.name});
  });
 }
 function assign(g:Group,kind:"leader"|"coord"){
  const options=kind==="coord"?members.filter(m=>m.role==="coordinator"):members.filter(m=>m.available);
  if(!options.length&&!(kind==="coord"&&g.coordinator))return null;
  return <label>{kind==="coord"?"Coordenador":"Transferir liderança"}
   <select value="" onChange={event=>{
    const id=event.target.value;
    if(!id)return;
    const person=options.find(m=>m.id===id);
    apply(kind,{group:g.id,target:person?.id??null},"Responsabilidade atualizada.",kind==="leader"?
     "Transferir a propriedade de "+g.name+" para "+person?.label+"? Você sairá deste GC. Os convites anteriores serão cancelados.":
     "Alterar a coordenação de "+g.name+" para "+(person?.label??"sem coordenador")+"?");
   }}><option value="">Selecionar</option>
    {kind==="coord"&&<option value="none">Sem coordenador</option>}
    {options.map(m=><option key={m.id} value={m.id}>{m.label} · {m.id.slice(0,12)}</option>)}
   </select>
  </label>;
 }
 function groupCard(g:Group){
  return <><strong>{g.name}</strong>
   <p>{g.count} {g.count===1?"participante":"participantes"} · {g.league?"Na liga":"Fora da liga"}</p>
   {g.pending&&<p>Protocolo do pedido de vínculo · {g.protocol}</p>}
   {g.linked&&<p>Líder {g.owner??"não informado"} · {g.coordinator?"Coordenação de "+g.coordinator:"Sem coordenador"}</p>}
   <details><summary>Gerenciar GC</summary>
    {g.mine&&<>
     <button type="button" onClick={()=>{
      if(!window.confirm(g.league?"Retirar este GC dos campeonatos coletivos?":"Inscrever este GC nas ligas? O nome e as estatísticas coletivas ficarão visíveis nos campeonatos."))return;
      void run(async()=>{await setGCCompetition(g.id,!g.league);setRevision(n=>n+1);onChange();setNotice("Participação atualizada.")});
     }}>{g.league?"Sair da liga":"Inscrever GC na liga"}</button>
     <button type="button" className="cup-primary" onClick={()=>inviteGroup(g)}>Gerar novo link de convite</button>
     <small>Válido por 7 dias. Substitui o link anterior deste GC.</small>
     {share?.group===g.id&&<>
      <a target="_blank" rel="noreferrer noopener" href={"https://wa.me/?text="+encodeURIComponent("Vamos ler a Bíblia juntos? Participe do GC "+share.name+" no LABGAME!\n"+url)}>Compartilhar no WhatsApp</a>
      <button type="button" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(url);setNotice("Link copiado.")})}>Copiar link</button>
      <input readOnly aria-label="Link de convite" value={url} onFocus={e=>e.target.select()}/>
      <small>Válido até {new Date(share.expires).toLocaleString("pt-BR")}.</small>
     </>}
     <button type="button" onClick={()=>apply("revoke",{group:g.id},"Link cancelado.","Cancelar o link de WhatsApp atual?")}>Cancelar link</button>
     {home?.church&&!g.linked&&!g.pending&&<button type="button" onClick={()=>apply("link",{group:g.id},pastor?"GC vinculado.":"Pedido enviado ao gestor.","Vincular "+g.name+" à igreja "+home.church+"?")}>Vincular à igreja</button>}
    </>}
    {g.linked&&pastor&&assign(g,"coord")}
    {g.linked&&pastor&&g.mine&&assign(g,"leader")}
    {(g.mine||pastor)&&(g.linked||g.pending)&&<button type="button" onClick={()=>apply("unlink",{group:g.id},"Vínculo removido.","Remover o vínculo ou pedido? O grupo continuará existindo.")}>{g.pending?"Cancelar pedido":"Desvincular da igreja"}</button>}
    {!g.mine&&!pastor&&<p>Use o painel de liderança para acompanhar os resultados.</p>}
   </details></>;
 }
 function requestCard(row:Item){
  const link=links.includes(row),admin=applications.includes(row),nomination=nominations.includes(row);
  const submit=(approve:boolean)=>apply(link?"link_review":nomination?"pastor_review":"review",{target:row.id,approve},approve?"Pedido aprovado.":"Pedido recusado.",
   approve&&nomination?"Você confirmou a indicação de "+row.label+" como pastor de "+row.name+" por um canal conhecido?":approve&&admin?"Você verificou a identidade e a autorização de "+row.label+" para representar "+row.name+"?":(approve?"Aprovar ":"Recusar ")+row.label+"?");
  if(nomination&&!home?.admin)return <><small>Indicação de pastor</small><strong>{row.label} · {row.id.slice(0,12)}</strong><p>Aguardando análise do administrador master.</p></>;
  return <><small>{admin?"Nova igreja":nomination?"Indicação de pastor":link?"Pedido de vínculo de GC":"Pedido de ingresso"}</small>
   <strong>{row.name} {row.label} · {row.id.slice(0,12)}</strong>
   {row.location&&<p>{row.location}</p>}
   <p>Confira a identidade, a autorização e este protocolo com o solicitante por um canal conhecido antes de aprovar.</p>
   <div className="cg-line"><button type="button" onClick={()=>submit(false)}>Recusar</button><button type="button" className="cup-primary" onClick={()=>submit(true)}>Aprovar</button></div></>;
 }
 function memberCard(m:Member){
  return <><strong>{m.label} · {m.id.slice(0,12)}</strong><p>{roles[m.role]}</p>
   {m.role!=="pastor"&&<label>Alterar função<select value="" onChange={e=>{
    const next=e.target.value;
    if(next)apply(next==="nominate_pastor"?"nominate_pastor":"role",next==="nominate_pastor"?{target:m.id}:{target:m.id,role:next},next==="nominate_pastor"?"Indicação enviada ao administrador master.":"Função atualizada.","Confirmar "+e.target.selectedOptions[0].text+" para "+m.label+"?");
   }}>
    <option value="">Selecione</option>{m.available&&<option value="leader">Nomear líder de GC</option>}{m.available&&<option value="coordinator">Nomear coordenador</option>}
    {m.role==="coordinator"&&<option value="member">Retirar coordenação</option>}{m.available&&<option value="nominate_pastor">Indicar pastor ao administrador master</option>}
    <option value="remove">Remover da igreja</option>
   </select></label>}</>;
 }
 function request(target?:string){
  const identity=target?{}:{city,state,neighborhood,pastor:pastorName,address};
  apply("request",{target,name:search,label,...identity},"Pedido enviado para verificação.",
   target?"Você autoriza registrar seu vínculo religioso e compartilhar seu nome de apresentação com a gestão desta igreja?":
   "Você representa esta igreja e autoriza a verificação de seu nome e vínculo religioso pela administração e sua exibição à gestão após aprovação?");
 }
 const navigation=<label>Organizar comunidade
  <select value={tab} onChange={e=>{setTab(e.target.value);setFilter("");setError("");setNotice("")}}>
   <option value="church">Minha igreja</option>
   <option value="groups">GCs que administro ({groups.length})</option>
   {canCreate&&<option value="create">Criar GC</option>}
   {pastor&&<option value="members">Membros e funções ({members.length})</option>}
   {(pastor||home.admin)&&<option value="requests">Pedidos ({queue.length})</option>}
  </select>
 </label>;
 return <section className="cg-pane">
  <fieldset disabled={busy}>
   {navigation}{message}
   {tab==="church"&&(home.church&&home.role?<><h2>{home.church}</h2><p>{roles[home.role]} · {home.personal}</p>
    <details><summary>Disponibilidade para liderança</summary>
     <p>Autorize o gestor a atribuir uma função de liderança, coordenação ou gestão. A autorização vale para uma atribuição, inclusive a transferência da propriedade de um GC.</p>
     <button type="button" onClick={()=>apply("available",{available:!home.available},"Disponibilidade atualizada.")}>{home.available?"Cancelar autorização":"Aceito receber uma função"}</button>
    </details>
    {queue.length>0&&<button className="cup-primary" type="button" onClick={()=>setTab("requests")}>Ver pedidos ({queue.length})</button>}
    {pastor&&<p>Peça ao membro que aceite receber uma função em Minha igreja. Confira o código pessoal com ele por um canal conhecido. Em Membros e funções, nomeie coordenadores e indique pastores à aprovação do administrador master. Em GCs que administro, atribua os grupos e transfira a liderança para membros aprovados.</p>}
    <button type="button" onClick={()=>apply("leave",{},"Você saiu da igreja.","Sair desta igreja? Os vínculos de GC são separados.")}>Sair da igreja</button></>:
    home.pending?<><p>Aguardando aprovação de {home.pending}.</p><p>Informe o protocolo <strong>{home.protocol}</strong> ao gestor ou à administração do LABGAME por um canal conhecido.</p><button type="button" onClick={()=>apply("cancel",{},"Pedido cancelado.")}>Cancelar solicitação</button></>:
    <>
     <p>Você pode jogar individualmente, participar de um GC ou solicitar vínculo com sua igreja.</p>
     <label>Nome de apresentação<input maxLength={60} value={label} onChange={e=>setLabel(e.target.value)}/></label>
     <label>Igreja e cidade<input maxLength={100} value={search} placeholder="Ex. CIA Maringá" onChange={e=>{setSearch(e.target.value);setResults(undefined)}}/></label>
     <button type="button" className="cup-primary" disabled={search.trim().length<2} onClick={()=>void run(async()=>setResults(await cup<ChurchResult[]>("church_find",{name:search})))}>Localizar igreja</button>
     {results&&<>
      {label.trim().length<2&&<p>Preencha seu nome para solicitar o vínculo.</p>}
      <Pages items={results} empty="Nenhuma igreja encontrada. Tente parte do nome." render={c=><><strong>{c.name}</strong><small>{[c.city,c.neighborhood,c.pastor&&"Pr. "+c.pastor].filter(Boolean).join(" · ")}</small>
       <button type="button" disabled={label.trim().length<2} onClick={()=>request(c.id)}>Solicitar ingresso</button></>}/>
      <details><summary>Sou pastor ou gestor</summary><p>O cadastro será analisado pelo administrador master. Diferencie congregações pelo bairro e pelo pastor responsável.</p>
       <label>Cidade<input maxLength={80} required value={city} onChange={e=>setCity(e.target.value)}/></label>
       <label>Estado<input maxLength={2} required value={state} onChange={e=>setState(e.target.value.toUpperCase())}/></label>
       <label>Bairro<input maxLength={80} required value={neighborhood} onChange={e=>setNeighborhood(e.target.value)}/></label>
       <label>Pastor responsável<input maxLength={80} required value={pastorName} onChange={e=>setPastorName(e.target.value)}/></label>
       <label>Endereço da congregação (opcional)<input maxLength={160} value={address} onChange={e=>setAddress(e.target.value)}/></label>
       <button type="button" disabled={label.trim().length<2||city.trim().length<2||neighborhood.trim().length<2||pastorName.trim().length<2} onClick={()=>request()}>Solicitar cadastro de {search}</button></details>
     </>}
    </>)}
   {tab==="create"&&canCreate&&<>
    <label>{pastor?"Nomes dos GCs, um por linha (até 250)":"Nome do GC"}
     <textarea rows={pastor?5:2} maxLength={pastor?25250:100} value={names} onChange={e=>setNames(e.target.value)} placeholder="GC O Caminho"/>
    </label>
    <p>{pastor?"Criados em sua igreja. Depois transfira a liderança em GCs que administro.":"Seu GC será vinculado à sua igreja. Depois, envie o convite por WhatsApp."}</p>
    <button className="cup-primary" type="button" disabled={!names.trim()} onClick={()=>apply("create",{names:names.split(/\r?\n/).map(n=>n.trim()).filter(Boolean)},"Cadastro concluído.")}>Criar {pastor?"grupos":"grupo"}</button>
   </>}
   {(tab==="groups"||tab==="members")&&<label>Buscar por nome<input type="search" value={filter} onChange={e=>setFilter(e.target.value)}/></label>}
   {tab==="groups"&&<Pages key={"g"+filter} items={groups.filter(g=>matches(g.name))} render={groupCard} empty="Nenhum GC encontrado. Selecione Criar GC para começar."/>}
   {tab==="members"&&<Pages key={"m"+filter} items={members.filter(m=>matches(m.label))} render={memberCard} empty="Nenhum outro membro encontrado."/>}
   {tab==="requests"&&<Pages items={queue} render={requestCard} empty="Nenhum pedido pendente."/>}
  </fieldset>
  <p className="cg-support">Alterações de perfil, igreja ou GC: <a href="https://wa.me/5544998186163" target="_blank" rel="noreferrer noopener">suporte LABGAME · (44) 99818-6163</a>.</p>
 </section>;
}
