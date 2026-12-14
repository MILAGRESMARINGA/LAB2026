import {useEffect,useRef,useState} from "react";
import {ChevronLeft,Flame,MessageCircle,ShieldOff} from "lucide-react";
import {supabase} from "../lib/supabase";
import "./player-social.css";

type Preferences={show_activity:boolean;show_community:boolean;allow_chat:boolean};
type Contact={player:string;alias:string};
type ThreadRef={id:string;status:"pending"|"accepted";incoming:boolean};
type Conversation=ThreadRef&Contact;
type Profile={
 alias:string;self:boolean;can_invite:boolean;can_block:boolean;conversation?:ThreadRef|null;
 streak?:number;best?:number;prizes?:number;studies?:number;videos?:number;
 church?:string;role?:string;group?:string;pastor?:string;leader?:string;
 week?:{day:string;complete:boolean}[];
};
type Inbox={conversations:Conversation[];blocked:Contact[]};
type Message={id:string;mine:boolean;body:string;at:string};

const roles:Record<string,string>={pastor:"Pastor",coordinator:"Coordenação",leader:"Líder de grupo",member:"Participante"};
const weekLabels=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"];
const dateLabel=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"});
const emptyInbox:Inbox={conversations:[],blocked:[]};

async function social<T>(p_action:string,p_data:Record<string,unknown>={}){
 if(!supabase)throw new Error("A conexão com o LABGAME está indisponível.");
 const {data,error}=await supabase.rpc("lab_reader_social",{p_action,p_data});
 if(error)throw new Error(error.code==="P0001"?error.message:"Não foi possível abrir o perfil ou a conversa.");
 return data as T;
}

function ReaderActivity({profile}:{profile:Profile}){
 if(profile.best===undefined)return <p>Este leitor ainda não compartilha os totais de atividade.</p>;
 return <>
  <div className="reader-streak">
   <Flame size={28} aria-hidden="true"/>
   <div><strong>{profile.streak??0} {(profile.streak??0)===1?"dia seguido":"dias seguidos"}</strong>
    <small>Recorde: {profile.best} {profile.best===1?"dia":"dias"}</small></div>
  </div>
  {!!profile.week?.length&&<ol className="reader-week" aria-label="Leituras concluídas nesta semana">
   {profile.week.map(({day,complete},index)=><li key={day}>
    <span>{weekLabels[index]}</span>
    <time dateTime={day} data-complete={complete} aria-label={day.slice(8)+"/"+day.slice(5,7)+" · "+(complete?"leitura concluída":"sem leitura concluída")}>
     {complete?<Flame size={15} aria-hidden="true"/>:day.slice(8)}
    </time>
   </li>)}
  </ol>}
  <dl className="reader-metrics">
   <div><dt>Recompensas resgatadas</dt><dd>{profile.prizes??0}</dd></div>
   <div><dt>Estudos realizados</dt><dd>{profile.studies??0}</dd></div>
   <div><dt>Vídeos concluídos</dt><dd>{profile.videos??0}</dd></div>
  </dl>
 </>;
}

function ReaderPreferences({value,busy,save}:{value:Preferences;busy:boolean;save:(value:Preferences,adult:boolean)=>void}){
 const [draft,edit]=useState(value);
 const [adult,confirmAdult]=useState(value.allow_chat);
 return <form className="reader-preferences" onSubmit={event=>{event.preventDefault();save(draft,adult)}}>
  <h3>O que posso compartilhar?</h3>
  <label><input type="checkbox" checked={draft.show_activity} onChange={event=>edit({...draft,show_activity:event.target.checked})}/>
   Mostrar minha sequência, estudos, vídeos e recompensas aos leitores inscritos.</label>
  <label><input type="checkbox" checked={draft.show_community} onChange={event=>edit({...draft,show_community:event.target.checked})}/>
   Mostrar minha igreja, função, grupo e apelido da liderança quando compartilhados por ela.</label>
  <label><input type="checkbox" checked={draft.allow_chat} onChange={event=>edit({...draft,allow_chat:event.target.checked})}/>
   Permitir convites para conversar (18 anos ou mais).</label>
  {draft.allow_chat&&<label><input type="checkbox" checked={adult} onChange={event=>confirmAdult(event.target.checked)}/>
   Confirmo ter 18 anos ou mais. Só conversarei quando nós dois aceitarmos.</label>}
  {value.allow_chat&&!draft.allow_chat&&<p>Ao salvar, os convites pendentes e as conversas serão encerrados.</p>}
  <button className="cup-primary" disabled={busy||draft.allow_chat&&!adult}>Salvar preferências</button>
 </form>;
}

export function PlayerSocial({player,onClose}:{player?:string;onClose:()=>void}){
 const [profile,setProfile]=useState<Profile>();
 const [settings,setSettings]=useState<Preferences>();
 const [inbox,setInbox]=useState<Inbox>(emptyInbox);
 const [active,open]=useState<Conversation>();
 const [messages,setMessages]=useState<Message[]>([]);
 const [draft,edit]=useState("");
 const [feedback,tell]=useState("");
 const [failure,fail]=useState("");
 const [loading,load]=useState(true);
 const [busy,lock]=useState(false);
 const [revision,refresh]=useState(0);
 const lastSend=useRef<{body:string;id:string}|null>(null);

 useEffect(()=>{
  let current=true;
  load(true);fail("");
  const pending=player?social<Profile>("profile",{player}).then(value=>{if(current)setProfile(value)}):
    Promise.all([social<Preferences>("settings"),social<Inbox>("inbox")]).then(([prefs,box])=>{
     if(current){setSettings(prefs);setInbox(box)}
    });
  void pending.catch(error=>{if(current)fail(error.message)}).finally(()=>{if(current)load(false)});
  return ()=>{current=false};
 },[player,revision]);

 useEffect(()=>{
  if(!active)return;
  let current=true;
  const update=()=>{
   void social<{messages:Message[]}>("thread",{id:active.id}).then(result=>{
    if(current)setMessages(result.messages);
   }).catch(error=>{
    if(current){fail(error.message);open(undefined);setMessages([])}
   });
  };
  update();
  const interval=window.setInterval(()=>{if(!document.hidden)update()},8000);
  return ()=>{current=false;window.clearInterval(interval)};
 },[active,revision]);

 function handle(action:string,data:Record<string,unknown>,success:string,onSuccess?:()=>void){
  if(busy)return;
  lock(true);fail("");tell("");
  void social(action,data).then(()=>{
   onSuccess?.();tell(success);refresh(value=>value+1);
  }).catch(error=>fail(error.message)).finally(()=>lock(false));
 }

 function viewThread(thread:ThreadRef,contact:Contact){
  fail("");tell("");edit("");setMessages([]);lastSend.current=null;
  open({...thread,...contact});
 }

 function block(target:Contact){
  if(!window.confirm("Bloquear "+target.alias+" e encerrar o contato entre vocês?"))return;
  handle("block",{player:target.player},"Leitor bloqueado.",()=>{open(undefined);setMessages([])});
 }

 function send(){
  const body=draft.trim();
  if(!active||!body||body.length>1000)return;
  if(lastSend.current?.body!==body)lastSend.current={body,id:crypto.randomUUID()};
  handle("send",{id:active.id,body,request_id:lastSend.current.id},"Mensagem enviada.",()=>{
   edit("");lastSend.current=null;
  });
 }

 const heading=active?.alias??profile?.alias??"Conversas e privacidade";
 return <section className="player-social" aria-labelledby="player-social-title">
  <div className="player-social-head">
   <button type="button" onClick={active?()=>{open(undefined);setMessages([]);tell("");fail("")}:onClose}>
    <ChevronLeft size={18} aria-hidden="true"/> {active?"Voltar":"Voltar ao ranking"}
   </button>
   <h2 id="player-social-title">{heading}</h2>
  </div>
  {failure&&<p role="alert">{failure}</p>}
  {feedback&&<p role="status">{feedback}</p>}
  {loading&&!profile&&!settings&&<p role="status">Carregando…</p>}
  {active?<div className="reader-chat">
   <p>Conversa privada com seu consentimento. Evite enviar dados pessoais.</p>
   <ol className="reader-chat-messages" aria-label="Últimas mensagens" aria-live="polite">
    {messages.map(msg=><li key={msg.id} data-mine={msg.mine}>
     <strong>{msg.mine?"Você":active.alias}</strong>
     <span>{msg.body}</span>
     <time dateTime={msg.at}>{dateLabel.format(new Date(msg.at))}</time>
    </li>)}
   </ol>
   <form onSubmit={event=>{event.preventDefault();send()}}>
    <label>Mensagem <textarea value={draft} maxLength={1000} rows={3} disabled={busy} onChange={event=>edit(event.target.value)}/></label>
    <button className="cup-primary" disabled={busy||!draft.trim()}>Enviar mensagem</button>
   </form>
   <div className="reader-social-actions">
    <button type="button" disabled={busy} onClick={()=>{if(window.confirm("Encerrar esta conversa?"))handle("close",{id:active.id},"Conversa encerrada.",()=>{open(undefined);setMessages([])})}}>Encerrar conversa</button>
    <button type="button" disabled={busy} onClick={()=>block(active)}><ShieldOff size={17} aria-hidden="true"/>Bloquear leitor</button>
   </div>
  </div>:player&&profile?<>
   <p>Leitor inscrito no ranking. A inscrição não confirma a identidade civil.</p>
   <ReaderActivity profile={profile}/>
   {(profile.church||profile.group)&&<dl className="reader-community">
    {profile.church&&<div><dt>Igreja</dt><dd>{profile.church}</dd></div>}
    {profile.role&&roles[profile.role]&&<div><dt>Função na igreja</dt><dd>{roles[profile.role]}</dd></div>}
    {profile.pastor&&<div><dt>Pastor da igreja</dt><dd>{profile.pastor}</dd></div>}
    {profile.group&&<div><dt>Grupo</dt><dd>{profile.group}</dd></div>}
    {profile.leader&&<div><dt>Líder do grupo</dt><dd>{profile.leader}</dd></div>}
   </dl>}
   <div className="reader-social-actions">
    {profile.can_invite&&<button type="button" className="cup-primary" disabled={busy} onClick={()=>handle("invite",{player},"Convite enviado. A conversa começa quando o leitor aceitar.")}>
     <MessageCircle size={18} aria-hidden="true"/>Convidar para conversar</button>}
    {profile.conversation?.status==="accepted"&&<button type="button" className="cup-primary" onClick={()=>viewThread(profile.conversation!,{player,alias:profile.alias})}>
     <MessageCircle size={18} aria-hidden="true"/>Conversar</button>}
    {profile.conversation?.status==="pending"&&(profile.conversation.incoming?
     <><button type="button" className="cup-primary" disabled={busy} onClick={()=>handle("accept",{id:profile.conversation!.id},"Convite aceito.")}>Aceitar conversa</button>
       <button type="button" disabled={busy} onClick={()=>handle("decline",{id:profile.conversation!.id},"Convite recusado.")}>Recusar</button></>:
     <span>Convite aguardando resposta</span>)}
    {profile.can_block&&<button type="button" disabled={busy} onClick={()=>block({player,alias:profile.alias})}>
     <ShieldOff size={17} aria-hidden="true"/>Bloquear leitor</button>}
   </div>
   {!profile.self&&!profile.can_invite&&!profile.conversation&&<p>As conversas ficam disponíveis quando os dois leitores autorizam convites.</p>}
  </>:!player&&settings?<>
   <ReaderPreferences key={JSON.stringify(settings)} value={settings} busy={busy} save={(value,adult)=>handle(
    "save_settings",{...value,adult_confirmed:adult},"Preferências salvas."
   )}/>
   <div className="reader-inbox">
    <h3>Meus convites e conversas</h3>
    <button type="button" disabled={busy} onClick={()=>refresh(value=>value+1)}>Atualizar conversas</button>
    {inbox.conversations.length===0?<p>Nenhum convite ou conversa aberta.</p>:
     <ul>{inbox.conversations.map(thread=><li key={thread.id}>
      <strong>{thread.alias}</strong>
      {thread.status==="accepted"?<button type="button" onClick={()=>viewThread(thread,thread)}>Conversar</button>:
       thread.incoming?<div className="reader-social-actions">
        <button type="button" disabled={busy} onClick={()=>handle("accept",{id:thread.id},"Convite aceito.")}>Aceitar</button>
        <button type="button" disabled={busy} onClick={()=>handle("decline",{id:thread.id},"Convite recusado.")}>Recusar</button>
       </div>:<span>Convite enviado</span>}
     </li>)}</ul>}
    {!!inbox.blocked.length&&<><h3>Leitores bloqueados</h3><ul>{inbox.blocked.map(contact=><li key={contact.player}>
     <strong>{contact.alias}</strong><button type="button" disabled={busy} onClick={()=>handle("unblock",{player:contact.player},"Bloqueio removido.")}>Desbloquear</button>
    </li>)}</ul></>}
   </div>
  </>:null}
 </section>;
}
