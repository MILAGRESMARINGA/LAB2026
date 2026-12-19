import {useEffect,useRef,useState} from "react";
import type {ReactNode} from "react";
import {setGCCompetition} from "../features/lab-game";
import {cup} from "../features/cup";
import {readingGroupInviteLinks} from "../features/reading-group-invite";
import type {VerifiedChurch as ChurchResult} from "../features/church-directory";
import {loadMemberCity} from "../features/profile-settings";
import {ChurchCitySearch} from "./ChurchCitySearch";
import "./cup-church.css";

const roles={pastor:"Pastor ou gestor",coordinator:"Coordenador",leader:"Líder de grupo",member:"Participante"};
type Role=keyof typeof roles;
type Member={id:string;label:string;role:Role;available:boolean};
type Item={id:string;label:string;name?:string;location?:string};
type JoinedGroup={id:string;name:string;church:string|null;role:string};
type Group={church_name?:string;coleader?:string;co_candidates?:string[];id:string;name:string;mine:boolean;count:number;linked:boolean;pending:boolean;protocol:string|null;owner:string|null;coordinator:string|null;league:boolean;owner_approved:boolean;can_edit:boolean;can_manage:boolean;can_transfer:boolean;location:string;archive_request:string|null};
type Archive={id:string;name:string;count:number;at:string};
type Home={church_groups?:{id:string;name:string}[];direct_registration?:boolean;pending_registration?:boolean;responsible?:boolean;reading_groups_enabled?:boolean;joined_groups?:JoinedGroup[];archives?:Archive[];available:boolean;protocol:string|null;personal:string|null;church:string|null;pending:string|null;role:Role|null;groups:Group[]|null;admin:boolean;members:Member[]|null;requests:Item[]|null;links:Item[]|null;applications:Item[]|null;nominations:Item[]|null};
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

function GroupChange({title,field,initial="",reason=true,action,confirmLabel="Salvar"}:{
 title:string;field?:string;initial?:string;reason?:boolean;
 action:(value:string,why:string)=>void;confirmLabel?:string;
}){
 const [value,setValue]=useState(initial);
 const [why,setWhy]=useState("");
 return <details><summary>{title}</summary>
  {field&&<label>{field}<input value={value} maxLength={title==="Editar nome"?100:120} onChange={e=>setValue(e.target.value)}/></label>}
  {reason&&<label>Motivo<input value={why} maxLength={300} onChange={e=>setWhy(e.target.value)}/></label>}
  <button type="button" disabled={(reason&&why.trim().length<3)||(title==="Editar nome"&&value.trim().length<2)}
   onClick={()=>action(value.trim(),why.trim())}>{confirmLabel}</button>
 </details>;
}

function GroupReassign({action,searchChurch,forChurch=false}:{action:(church:string,code:string,reason:string)=>void;searchChurch:(value:string)=>Promise<ChurchResult[]>;forChurch?:boolean}){
 const [term,setTerm]=useState("");
 const [results,setResults]=useState<ChurchResult[]>([]);
 const [church,setChurch]=useState("");
 const [code,setCode]=useState("");
 const [reason,setReason]=useState("");
 const [loading,setLoading]=useState(false);
 const [message,setMessage]=useState("");
 async function find(){
  setChurch("");setResults([]);setMessage("");setLoading(true);
  try{const matches=await searchChurch(term.trim());setResults(matches);if(!matches.length)setMessage("Nenhuma igreja verificada encontrada.")}
  catch(error){setMessage(explain(error))}
  finally{setLoading(false)}
 }
 return <details><summary>{forChurch?"Transferir a administração de uma igreja":"Regularizar liderança ou igreja"}</summary>
  <p>Use o código pessoal de um integrante da igreja de destino que aceitou receber uma função.</p>
  <label>Nome da igreja<input maxLength={100} value={term} onChange={e=>setTerm(e.target.value)}/></label>
  <button type="button" disabled={loading||term.trim().length<2} onClick={()=>void find()}>Buscar igreja verificada</button>
  {message&&<p role="status">{message}</p>}
  {results.length>0&&<label>Igreja de destino<select value={church} onChange={e=>setChurch(e.target.value)}>
   <option value="">Escolher igreja</option>
   {results.map(row=><option key={row.id} value={row.id}>{[row.name,row.city,row.neighborhood].filter(Boolean).join(" · ")}</option>)}
  </select></label>}
  <label>{forChurch?"Código pessoal do novo administrador":"Código pessoal do líder"}<input value={code} maxLength={12} onChange={e=>setCode(e.target.value)}/></label>
  <label>Motivo<input value={reason} maxLength={300} onChange={e=>setReason(e.target.value)}/></label>
  <button type="button" disabled={!church||!(/^[a-f0-9]{8}-[a-f0-9]{3}$/i.test(code.trim()))||reason.trim().length<3}
   onClick={()=>action(church,code.trim(),reason.trim())}>Confirmar regularização</button>
 </details>;
}

export function CupChurch({onChange,initialTab="church",initialGroup}:{onChange:()=>void;initialTab?:string;initialGroup?:string}){
 const [token,setToken]=useState(pendingInvite);
 const [invite,setInvite]=useState<Invitation>();
 const [home,setHome]=useState<Home>();
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [revision,setRevision]=useState(0);
 const [tab,setTab]=useState(initialTab);
 const [focusedGroup,setFocusedGroup]=useState(initialGroup);
 const [linked,setLinked]=useState(false);
 const [search,setSearch]=useState("");
 const [searchCity,setSearchCity]=useState("");
 const [searchState,setSearchState]=useState("");
 const [churchName,setChurchName]=useState("");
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
 const canFindChurch=Boolean(tab==="church"&&home&&!home.church&&!home.pending);
 useEffect(()=>{
  if(!canFindChurch)return;
  let active=true;
  void loadMemberCity().then(location=>{
   if(!active)return;
   setSearchCity(current=>current||location.city);
   setSearchState(current=>current||location.state);
  }).catch(()=>{}); // Manual city search remains available.
  return()=>{active=false};
 },[canFindChurch]);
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
   if(action==="create"||action==="create_reading_group"){setNames("");setTab("groups")}
   if(action==="leave"){setTab("church");setResults(undefined)}
   setShare(undefined);setNotice(message);setFilter("");setHome(undefined);setRevision(n=>n+1);onChange();
  });
 }
 const message=<>{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}</>;
 if(token)return <section className="cg-pane">
  <h2>Convite para o grupo de leitura</h2>{message}
  {invite?<><h3>{invite.name}</h3>
   <p>{invite.church?"Este grupo pertence à igreja "+invite.church+". Para ingressar na igreja, envie um pedido em Minha igreja.":"Este é um grupo de leitura independente."} A liderança verá seu vínculo após você aceitar.</p>
   <p>Você pode entrar com a leitura em andamento. Continue da sua própria etapa. Para pontuar pela equipe, inscreva-se no ranking. Se o elenco da temporada já fechou, você passa a contar no próximo ciclo.</p>
   <button type="button" className="cup-primary" disabled={busy} onClick={()=>apply("accept",{token},"Você entrou no grupo.")}>Entrar neste grupo</button>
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
    const reason=kind==="leader"?window.prompt("Motivo da troca de liderança (3 a 300 caracteres)")?.trim():undefined;
    if(kind==="leader"&&(!reason||reason.length<3||reason.length>300))return;
    apply(kind,{group:g.id,target:person?.id??null,reason},"Responsabilidade atualizada.",kind==="leader"?
     "Transferir a liderança de "+g.name+" para "+person?.label+"? O líder anterior deixará o grupo e os convites serão cancelados.":
     "Alterar a coordenação de "+g.name+" para "+(person?.label??"sem coordenador")+"?");
   }}><option value="">Selecionar</option>
    {kind==="coord"&&<option value="none">Sem coordenador</option>}
    {options.map(m=><option key={m.id} value={m.id}>{m.label} · {m.id.slice(0,12)}</option>)}
   </select>
  </label>;
 }
 const ownUnlinkedGroups=groups.filter(g=>g.mine&&!g.linked&&!g.pending);
 function linkGroup(g:Group){
  return <GroupChange title={pastor?"Vincular à minha igreja":"Solicitar vínculo com minha igreja"}
   confirmLabel={pastor?"Vincular grupo":"Enviar pedido"}
   action={(_,reason)=>apply("link",{group:g.id,reason},pastor?"Grupo vinculado.":"Pedido enviado à gestão da igreja.",
    "Vincular "+g.name+" à igreja "+home?.church+"?")}/>;
 }
 function groupCard(g:Group){
  const activeShare=share?.group===g.id?share:undefined;
  const inviteLinks=activeShare&&readingGroupInviteLinks(window.location.origin,activeShare.token,activeShare.name);
  return <><strong>{g.name}</strong>
   <p>{g.linked?g.church_name??home?.church??"Grupo da igreja":"Grupo independente"}</p>
   <p>{g.count} {g.count===1?"participante":"participantes"} · {g.league?"Na liga":"Fora da liga"}</p>
   {g.pending&&<p>Aguardando aprovação da igreja · Protocolo {g.protocol}</p>}
   {g.mine&&!g.linked&&!g.pending&&(home?.church?linkGroup(g):<button type="button" onClick={()=>setTab("church")}>Encontrar igreja para vincular</button>)}
   {g.linked&&<p>Líder {g.owner??"não informado"} · {g.coordinator?"Coordenação de "+g.coordinator:"Sem coordenador"}</p>}
   <details open={focusedGroup===g.id||undefined}><summary>Gerenciar grupo de leitura</summary>
    {g.can_edit&&<GroupChange title="Editar nome" field="Nome do grupo" initial={g.name} reason={false}
      action={value=>apply("group_rename",{group:g.id,value},"Nome atualizado.")}/>}
    {g.location&&<p>Localização · {g.location}</p>}
    {g.can_manage&&<GroupChange title="Alterar localização" field="Cidade e bairro" initial={g.location}
      action={(value,reason)=>apply("group_location",{group:g.id,value,reason},"Localização atualizada.")}/>}
    {g.mine&&!g.owner_approved&&!g.can_manage&&<p>Este grupo precisa ter a liderança regularizada pela gestão para liberar a edição e os convites.</p>}
    {g.archive_request&&<p>Encerramento solicitado · {g.archive_request}</p>}
    {g.owner_approved&&!g.can_manage&&!g.archive_request&&<GroupChange title="Solicitar encerramento" confirmLabel="Enviar para a gestão"
      action={(_,reason)=>apply("group_archive_request",{group:g.id,reason},"Pedido de encerramento enviado.")}/>}
    {g.can_manage&&<GroupChange title="Arquivar grupo" confirmLabel="Arquivar grupo"
      action={(_,reason)=>apply("group_archive",{group:g.id,reason},"Grupo arquivado. Convites cancelados e pontuações individuais preservadas.",
       "Arquivar "+g.name+"? Os participantes deixarão o grupo, que sairá da classificação. As pontuações individuais serão preservadas.")}/>}
    {home?.admin&&<GroupReassign searchChurch={name=>cup<ChurchResult[]>("church_find",{name})}
      action={(church,code,reason)=>apply("group_reassign",{group:g.id,church,code,reason},"Vínculo e liderança atualizados.",
       "Confirmar a regularização deste grupo? Os convites anteriores serão cancelados.")}/>}
    {g.owner_approved&&<>
     <button type="button" onClick={()=>{
      if(!window.confirm(g.league?"Retirar este grupo dos campeonatos coletivos?":"Inscrever este grupo nas ligas? O nome e as estatísticas coletivas ficarão visíveis nos campeonatos."))return;
      void run(async()=>{await setGCCompetition(g.id,!g.league);setRevision(n=>n+1);onChange();setNotice("Participação atualizada.")});
     }}>{g.league?"Sair da liga":"Inscrever grupo na liga"}</button>
     <button type="button" className="cup-primary" onClick={()=>inviteGroup(g)}>Gerar novo link de convite</button>
     <small>Válido por 7 dias. Substitui o link anterior deste grupo.</small>
     {activeShare&&inviteLinks&&<>
      <a target="_blank" rel="noreferrer noopener" href={inviteLinks.whatsapp}>Compartilhar no WhatsApp</a>
      <a target="_blank" rel="noreferrer noopener" href={inviteLinks.telegram}>Compartilhar no Telegram</a>
      <button type="button" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(inviteLinks.url);setNotice("Link copiado.")})}>Copiar link</button>
      <input readOnly aria-label="Link de convite" value={inviteLinks.url} onFocus={e=>e.target.select()}/>
      <small>Válido até {new Date(activeShare.expires).toLocaleString("pt-BR")}.</small>
     </>}
     <button type="button" onClick={()=>apply("revoke",{group:g.id},"Link cancelado.","Cancelar o link de convite atual?")}>Cancelar link</button>
    </>}
    {g.linked&&g.coleader&&<p>Co-líder: {g.coleader}</p>}
    {g.linked&&pastor&&Boolean(g.co_candidates?.length||g.coleader)&&<label>Co-liderança
     <select value="" onChange={event=>{
      const value=event.target.value;
      if(value)apply("coleader",{group:g.id,target:value==="remove"?null:value},"Co-liderança atualizada.");
     }}><option value="">Escolher participante autorizado</option>
      {g.coleader&&<option value="remove">Retirar co-liderança</option>}
      {members.filter(m=>g.co_candidates?.includes(m.id)).map(m=><option value={m.id} key={m.id}>{m.label}</option>)}
     </select>
    </label>}
    {g.linked&&pastor&&assign(g,"coord")}
    {g.linked&&pastor&&g.can_transfer&&assign(g,"leader")}
    {((g.linked&&g.can_transfer)||(g.pending&&(g.mine||pastor)))&&<GroupChange
      title={g.pending&&!g.linked?"Cancelar pedido":"Desvincular da igreja"} confirmLabel="Confirmar"
      action={(_,reason)=>apply("unlink",{group:g.id,reason},"Vínculo removido.","Remover o vínculo ou pedido? O grupo continuará existindo.")}/>}
    {!g.mine&&!pastor&&<p>Use o painel de liderança para acompanhar os resultados.</p>}
   </details></>;
 }
 function requestCard(row:Item){
  const link=links.includes(row),admin=applications.includes(row),nomination=nominations.includes(row);
  const submit=(approve:boolean,reason?:string)=>apply(link?"link_review":nomination?"pastor_review":"review",{target:row.id,approve,reason},approve?"Pedido aprovado.":"Pedido recusado.",
   approve&&nomination?"Você confirmou a indicação de "+row.label+" como pastor de "+row.name+" por um canal conhecido?":approve&&admin?"Você verificou a identidade e a autorização de "+row.label+" para representar "+row.name+"?":(approve?"Aprovar ":"Recusar ")+row.label+"?");
  if(nomination&&!home?.admin)return <><small>Indicação de pastor</small><strong>{row.label} · {row.id.slice(0,12)}</strong><p>Aguardando análise do administrador master.</p></>;
  return <><small>{admin?"Nova igreja":nomination?"Indicação de pastor":link?"Pedido de vínculo de grupo":"Pedido de ingresso"}</small>
   <strong>{row.name} {row.label} · {row.id.slice(0,12)}</strong>
   {row.location&&<p>{row.location}</p>}
   <p>Confira a identidade, a autorização e este protocolo com o solicitante por um canal conhecido antes de aprovar.</p>
   <div className="cg-line"><button type="button" onClick={()=>submit(false)}>Recusar</button>
    {link?<GroupChange title="Aprovar vínculo" confirmLabel="Aprovar" action={(_,reason)=>submit(true,reason)}/>:
      <button type="button" className="cup-primary" onClick={()=>submit(true)}>Aprovar</button>}</div></>;
 }
 function memberCard(m:Member){
  return <><strong>{m.label} · {m.id.slice(0,12)}</strong><p>{roles[m.role]}</p>
   {m.role!=="pastor"&&<label>Alterar função<select value="" onChange={e=>{
    const next=e.target.value;
    if(next)apply(next==="nominate_pastor"?"nominate_pastor":"role",next==="nominate_pastor"?{target:m.id}:{target:m.id,role:next},next==="nominate_pastor"?"Indicação enviada ao administrador master.":"Função atualizada.","Confirmar "+e.target.selectedOptions[0].text+" para "+m.label+"?");
   }}>
    <option value="">Selecione</option>{m.available&&<option value="leader">Nomear líder de grupo</option>}{m.available&&<option value="coordinator">Nomear coordenador</option>}
    {m.role==="coordinator"&&<option value="member">Retirar coordenação</option>}{m.available&&<option value="nominate_pastor">Indicar pastor ao administrador master</option>}
    <option value="remove">Remover da igreja</option>
   </select></label>}</>;
 }
 function request(target:string){
  apply("request",{target,label},"Pedido de ingresso enviado à igreja.",
   "Você autoriza registrar seu vínculo religioso e compartilhar seu nome de apresentação com a gestão desta igreja?");
 }
 const ownerConsent="Você tem autorização para cadastrar e administrar esta igreja no LABGAME? O cadastro aparecerá na busca de igrejas.";
 const registration=<details><summary>{home.pending_registration?"Preencher dados do cadastro":"Cadastrar uma igreja"}</summary>
  <p>Quem cadastra a igreja assume a administração no LABGAME. Se a igreja já estiver na busca, solicite ingresso ou fale com o suporte.</p>
  <label>Seu nome de apresentação<input maxLength={60} value={label} onChange={e=>setLabel(e.target.value)}/></label>
  <label>Nome oficial da igreja<input maxLength={100} value={churchName} onChange={e=>setChurchName(e.target.value)}/></label>
  <label>Cidade<input maxLength={80} value={city} onChange={e=>setCity(e.target.value)}/></label>
  <label>UF<input maxLength={2} value={state} onChange={e=>setState(e.target.value.toUpperCase())}/></label>
  <label>Bairro<input maxLength={80} value={neighborhood} onChange={e=>setNeighborhood(e.target.value)}/></label>
  <label>Pastor responsável<input maxLength={80} value={pastorName} onChange={e=>setPastorName(e.target.value)}/></label>
  <label>Endereço da congregação (opcional)<input maxLength={160} value={address} onChange={e=>setAddress(e.target.value)}/></label>
  <button type="button" className="cup-primary" disabled={label.trim().length<2||churchName.trim().length<2||city.trim().length<2||state.trim().length!==2||neighborhood.trim().length<2||pastorName.trim().length<2}
   onClick={()=>apply("register",{name:churchName,label,city,state,neighborhood,pastor:pastorName,address,consent:true},"Igreja cadastrada. Você é o administrador no LABGAME.",ownerConsent)}>Cadastrar igreja</button>
 </details>;
 const navigation=<label>Igreja e grupos de leitura
  <select value={tab} onChange={e=>{setTab(e.target.value);setFocusedGroup(undefined);setFilter("");setError("");setNotice("")}}>
   <option value="church">Minha igreja</option>
   <option value="groups">Grupos que administro ({groups.length})</option>
   {home.admin&&home.direct_registration&&<option value="church_admin">Transferir administração</option>}
   {home.admin&&<option value="archives">Grupos arquivados</option>}
   {(home.reading_groups_enabled||canCreate)&&<option value="create">Criar grupo de leitura</option>}
   {pastor&&<option value="members">Membros e funções ({members.length})</option>}
   {(pastor||home.admin)&&<option value="requests">Pedidos ({queue.length})</option>}
  </select>
 </label>;
 return <section className="cg-pane">
  <fieldset disabled={busy}>
   {navigation}{message}
   {tab==="church_admin"&&home.admin&&<GroupReassign forChurch searchChurch={name=>cup<ChurchResult[]>("church_find",{name})}
    action={(church,code,reason)=>apply("admin_transfer",{church,code,reason,verified:true},"Administração transferida.","Você conferiu os documentos e confirmou a autorização do novo responsável?")}/>}
   {tab==="groups"&&home.joined_groups&&<><h2>Grupos em que participo</h2><Pages items={home.joined_groups} empty="Você ainda não participa de um grupo." render={g=><><strong>{g.name}</strong><p>{g.role} · {g.church??"Grupo independente"}</p></>}/><h2>Grupos que administro</h2></>}
   {tab==="church"&&(home.church&&home.role?<><h2>{home.church}</h2><p>{home.responsible?"Administrador da igreja":roles[home.role]} · {home.personal}</p>
    <section aria-label="Grupos da igreja">
     <h3>Grupos da igreja</h3>
     <Pages items={home.church_groups??[]} render={g=><strong>{g.name}</strong>} empty="Nenhum grupo da igreja sob sua gestão."/>
     <details><summary>Vincular grupo existente</summary>
      <p>Escolha um grupo que você administra. O vínculo mantém o grupo e seus participantes.</p>
      <Pages items={ownUnlinkedGroups} render={g=><><strong>{g.name}</strong>{linkGroup(g)}</>}
       empty="Você não tem grupos independentes disponíveis para vincular."/>
      {pastor&&links.length>0&&<button type="button" onClick={()=>setTab("requests")}>Revisar pedidos de vínculo ({links.length})</button>}
     </details>
    </section>
    <details><summary>Disponibilidade para liderança</summary>
     <p>Autorize o gestor a atribuir uma função de liderança, coordenação ou gestão. A autorização vale para uma atribuição, inclusive a transferência da propriedade de um grupo de leitura.</p>
     <button type="button" onClick={()=>apply("available",{available:!home.available},"Disponibilidade atualizada.")}>{home.available?"Cancelar autorização":"Aceito receber uma função"}</button>
    </details>
    {queue.length>0&&<button className="cup-primary" type="button" onClick={()=>setTab("requests")}>Ver pedidos ({queue.length})</button>}
    {pastor&&<p>Peça ao membro que aceite receber uma função em Minha igreja. Confira o código pessoal com ele por um canal conhecido. Em Membros e funções, nomeie coordenadores e indique pastores à aprovação do administrador master. Em Grupos que administro, atribua os grupos e transfira a liderança para membros aprovados.</p>}
    {home.responsible?<p>Para trocar o administrador, fale com o <a href="https://wa.me/5544998186163" target="_blank" rel="noreferrer noopener">suporte LABGAME</a>.</p>:<button type="button" onClick={()=>apply("leave",{},"Você saiu da igreja.","Sair desta igreja? Os vínculos de grupos são separados.")}>Sair da igreja</button>}</>:
    home.pending&&home.pending_registration?<><h2>{home.pending}</h2>
     <p>Você já enviou os dados desta igreja. Confirme o cadastro para torná-la visível na busca e assumir a administração.</p>
     <button type="button" className="cup-primary" onClick={()=>apply("register_pending",{consent:true},"Igreja cadastrada. Você é o administrador no LABGAME.",ownerConsent)}>Concluir cadastro da igreja</button>
     {registration}
     <button type="button" onClick={()=>apply("cancel",{},"Cadastro pendente cancelado.")}>Cancelar cadastro pendente</button>
    </>:
    home.pending?<><p>Aguardando aprovação de {home.pending}.</p><p>Informe o protocolo <strong>{home.protocol}</strong> ao gestor ou à administração do LABGAME por um canal conhecido.</p><button type="button" onClick={()=>apply("cancel",{},"Pedido cancelado.")}>Cancelar solicitação</button></>:
    <>
     <p>Encontre a sua igreja pelo nome ou pela cidade. A gestão da igreja aprova seu ingresso.</p>
     <label>Nome de apresentação<input maxLength={60} value={label} onChange={e=>setLabel(e.target.value)}/></label>
     <label>Nome da igreja ou cidade<input maxLength={100} value={search} placeholder="Ex. CIA Maringá" onChange={e=>{setSearch(e.target.value);setResults(undefined)}}/></label>
     <button type="button" className="cup-primary" disabled={search.trim().length<2} onClick={()=>void run(async()=>setResults(await cup<ChurchResult[]>("church_find",{name:search})))}>Localizar igreja</button>
     {results&&<>
      {label.trim().length<2&&<p>Preencha seu nome para solicitar o vínculo.</p>}
      <Pages items={results} empty="Nenhuma igreja encontrada. Tente parte do nome." render={c=><><strong>{c.name}</strong><small>{[c.city,c.state,c.neighborhood,c.pastor&&"Pr. "+c.pastor].filter(Boolean).join(" · ")}</small>
       <button type="button" disabled={label.trim().length<2} onClick={()=>request(c.id)}>Solicitar ingresso</button></>}/>
     </>}
     <details className="cg-city-search"><summary>Buscar por cidade e UF</summary>
      <div className="cg-city-fields">
       <label>Cidade<input maxLength={100} value={searchCity} onChange={e=>setSearchCity(e.target.value)}/></label>
       <label>UF<input maxLength={2} value={searchState} onChange={e=>setSearchState(e.target.value.toUpperCase())}/></label>
      </div>
      <ChurchCitySearch city={searchCity} state={searchState} selectLabel="Solicitar ingresso"
       selectionDisabled={label.trim().length<2} onSelect={church=>request(church.id)}/>
     </details>
     {home.direct_registration&&registration}
    </>)}
   {tab==="create"&&home.reading_groups_enabled&&<>
    <h2>Criar grupo de leitura</h2>
    <fieldset><legend>Tipo de grupo</legend>
     <label><input type="radio" name="reading-group-type" checked={!linked} onChange={()=>setLinked(false)}/>Grupo independente</label>
     <p>Para amigos, família ou um ministério, como o Connect. Você pode criar vários.</p>
     <label><input type="radio" name="reading-group-type" checked={linked} onChange={()=>setLinked(true)}/>Grupo da igreja</label>
     <p>{canCreate&&home.church?"O grupo ficará vinculado a "+home.church+".":"Solicite vínculo com sua igreja e peça à gestão para aprovar sua liderança."} Cada pessoa pode participar de um grupo vinculado à igreja.</p>
    </fieldset>
    {linked&&!canCreate&&<button type="button" onClick={()=>setTab("church")}>Abrir Minha igreja</button>}
    <label>Nome do grupo<input value={names} onChange={event=>setNames(event.target.value)} maxLength={100} placeholder={linked?"O Caminho":"Connect"}/></label>
    <button className="cup-primary" type="button" disabled={names.trim().length<2||(linked&&!canCreate)} onClick={()=>apply("create_reading_group",{name:names,linked},"Grupo criado. Abra Gerenciar grupo de leitura para enviar o convite.")}>Criar grupo</button>
   </>}
   {tab==="create"&&!home.reading_groups_enabled&&!canCreate&&<p>O cadastro de grupos estará disponível após a atualização da comunidade.</p>}
   {tab==="create"&&!home.reading_groups_enabled&&canCreate&&<>
    <label>{pastor?"Nomes dos grupos, um por linha (até 250)":"Nome do grupo"}
     <textarea rows={pastor?5:2} maxLength={pastor?25250:100} value={names} onChange={e=>setNames(e.target.value)} placeholder="GC O Caminho"/>
    </label>
    <p>{pastor?"Criados em sua igreja. Depois transfira a liderança em Grupos que administro.":"Seu grupo será vinculado à sua igreja. Depois, compartilhe o convite pelo WhatsApp ou Telegram."}</p>
    <button className="cup-primary" type="button" disabled={!names.trim()} onClick={()=>apply("create",{names:names.split(/\r?\n/).map(n=>n.trim()).filter(Boolean)},"Cadastro concluído.")}>Criar {pastor?"grupos":"grupo"}</button>
   </>}
   {(tab==="groups"||tab==="members")&&<label>Buscar por nome<input type="search" value={filter} onChange={e=>{setFocusedGroup(undefined);setFilter(e.target.value)}}/></label>}
   {tab==="groups"&&<>
    {focusedGroup&&<button type="button" onClick={()=>setFocusedGroup(undefined)}>Ver todos os grupos que administro</button>}
    <Pages key={"g"+filter+focusedGroup} items={groups.filter(g=>matches(g.name)&&(!focusedGroup||g.id===focusedGroup))}
     render={groupCard} empty="Nenhum grupo de leitura encontrado."/>
   </>}
   {tab==="archives"&&home.admin&&<Pages items={home.archives??[]} empty="Nenhum grupo arquivado."
    render={row=><><strong>{row.name}</strong><p>{row.count} participantes no encerramento</p>
     <time dateTime={row.at}>{new Date(row.at).toLocaleDateString("pt-BR")}</time></>}/>}
   {tab==="members"&&<Pages key={"m"+filter} items={members.filter(m=>matches(m.label))} render={memberCard} empty="Nenhum outro membro encontrado."/>}
   {tab==="requests"&&<Pages items={queue} render={requestCard} empty="Nenhum pedido pendente."/>}
  </fieldset>
  <p className="cg-support">Alterações de perfil, igreja ou grupo: <a href="https://wa.me/5544998186163" target="_blank" rel="noreferrer noopener">suporte LABGAME · (44) 99818-6163</a>.</p>
 </section>;
}
