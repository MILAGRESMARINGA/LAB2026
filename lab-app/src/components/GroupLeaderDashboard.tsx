import {DiscoverySettings,PeopleSearch} from "./GroupDiscovery";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {BadgeCheck,BarChart3,ChevronLeft,ClipboardList,Download,Settings,Share2,TrendingUp,Users} from "lucide-react";
import {readingCommunity,type GroupRosterPerson,type WorkspaceGroup} from "../features/reading-community";
import {
 filledGroupHierarchy,groupDate,groupHierarchyFields,groupStatus,groupTrend,percentage,renderGroupShareCard,
 type GroupDashboard,type GroupHierarchy,type GroupIdentity as GroupIdentityInfo,type GroupTrendPeriod,
} from "../features/group-dashboard";
import {GroupPushControl,GroupReaders,ReaderReminder} from "./GroupReaders";
import {GroupRequests} from "./GroupRequests";
import {GroupInviteActions} from "./GroupInviteActions";
import {GroupCohorts} from "./GroupCohorts";
import "./group-leader-dashboard.css";

const describe=(error:unknown)=>error instanceof Error?error.message:"Tente novamente.";

export function GroupHierarchyFields({value,onChange}:{value:GroupHierarchy;onChange:(fields:GroupHierarchy)=>void}){
 return <div className="leader-hierarchy-fields">
  {groupHierarchyFields.map(([key,label])=><label key={key}>{label}
   <input value={value[key]??""} maxLength={120} onChange={e=>onChange({...value,[key]:e.target.value})}/>
  </label>)}
 </div>;
}

export function GroupStatus({official,formed=false}:{official:boolean;formed?:boolean}){
 return <span className="leader-status" data-official={official}>
  {official&&<BadgeCheck size={18} aria-hidden="true"/>}{groupStatus(official,formed)}
 </span>;
}

export function GroupIdentity({group}:{group:Pick<GroupIdentityInfo,"hierarchy"|"participants">}){
 const hierarchy=filledGroupHierarchy(group.hierarchy);
 return <>
  {!!hierarchy.length&&<dl className="leader-hierarchy">
   {hierarchy.map(({key,label,name})=><div key={key}><dt>{label}</dt><dd>{name}</dd></div>)}
  </dl>}
  {!!group.participants.length&&<details className="leader-participants">
   <summary>Participantes ativos ({group.participants.length})</summary>
   <ul>{group.participants.map((name,i)=><li key={i}>{name}</li>)}</ul>
  </details>}
 </>;
}

function GroupTrend({report,period,onChange}:{report:GroupDashboard;period:GroupTrendPeriod;onChange:(period:GroupTrendPeriod)=>void}){
 const trend=groupTrend(report,period);
 const value=period==="week"?report.week:report.month;
 const previous=period==="week"?report.previous_week:report.previous_month;
 const days=period==="week"?7:30;
 const delta=value-previous;
 return <section className="leader-section">
  <h2><TrendingUp size={21} aria-hidden="true"/> Evolu√ß√£o da leitura</h2>
  <div className="community-actions" role="group" aria-label="Per√≠odo do gr√°fico">
   <button type="button" aria-pressed={period==="week"} onClick={()=>onChange("week")}>7 dias</button>
   <button type="button" aria-pressed={period==="month"} onClick={()=>onChange("month")}>30 dias</button>
  </div>
  <p><strong>{percentage(value)}</strong> nos √∫ltimos {days} dias ¬∑ <strong>{percentage(previous)}</strong> nos {days} anteriores.</p>
  <p>{delta>0?"+":""}{delta.toLocaleString("pt-BR",{maximumFractionDigits:1})} {Math.abs(delta)===1?"ponto percentual":"pontos percentuais"}</p>
  <figure className="leader-chart">
   <ol aria-label={`Percentual de leitura por dia nos √∫ltimos ${days} dias`}>
    {trend.map(point=><li key={point.date} aria-label={`${groupDate(point.date)} ¬∑ ${percentage(point.percent)}`}
     title={`${groupDate(point.date)} ¬∑ ${percentage(point.percent)}`}>
     <span style={{height:point.percent+"%"}}/>
    </li>)}
   </ol>
   {!!trend.length&&<figcaption><span>{groupDate(trend[0].date)}</span><span>{groupDate(trend[trend.length-1].date)}</span></figcaption>}
  </figure>
 </section>;
}

function ShareGroupCard({report,period}:{report:GroupDashboard;period:GroupTrendPeriod}){
 const [image,setImage]=useState<{file:File;url:string}>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const url=useRef<string>();
 const request=useRef(0);
 useEffect(()=>{
  setImage(undefined);setBusy(false);setError("");
  return ()=>{
   request.current++;
   if(url.current){URL.revokeObjectURL(url.current);url.current=undefined}
  };
 },[report,period]);

 async function generate(){
  const generation=++request.current;
  setBusy(true);setError("");
  try{
   const file=await renderGroupShareCard(report,period);
   if(generation!==request.current)return;
   if(url.current)URL.revokeObjectURL(url.current);
   const nextUrl=URL.createObjectURL(file);
   url.current=nextUrl;setImage({file,url:nextUrl});
  }catch(e){if(generation===request.current)setError(describe(e))}
  finally{if(generation===request.current)setBusy(false)}
 }
 async function share(){
  if(!image)return;
  try{await navigator.share({files:[image.file],title:report.name})}
  catch(e){if(!(e instanceof DOMException&&e.name==="AbortError"))setError("Use Baixar imagem para enviar pelo WhatsApp.")}
 }
 const canShare=Boolean(image&&typeof navigator.share==="function"&&navigator.canShare?.({files:[image.file]}));
 return <section className="leader-section leader-share">
  <h2><Share2 size={20} aria-hidden="true"/> Compartilhar com o grupo</h2>
  <button type="button" className="cup-primary" onClick={()=>void generate()} disabled={busy}>
   {busy?"Gerando imagem‚Ä¶":"Gerar imagem para WhatsApp"}
  </button>
  {error&&<p role="alert">{error}</p>}
  {image&&<div className="leader-share-result">
   <img src={image.url} alt={`Card de ${report.name} com os percentuais e o gr√°fico de leitura`}/>
   <div className="community-actions">
    {canShare&&<button type="button" onClick={()=>void share()}><Share2 size={18} aria-hidden="true"/>Compartilhar imagem</button>}
    <a className="leader-download" download={image.file.name} href={image.url}><Download size={18} aria-hidden="true"/>Baixar imagem</a>
   </div>
  </div>}
 </section>;
}

type Area="dashboard"|"participants"|"settings"|"cohorts";

export function GroupLeaderDashboard({group,revision,onBack,onChanged,initialArea}:{
 group:WorkspaceGroup;revision:number;onBack:()=>void;onChanged:()=>void;initialArea?:Area;
}){
 const [area,setArea]=useState<Area>(initialArea??"participants");
 const [report,setReport]=useState<GroupDashboard>();
 const [period,setPeriod]=useState<GroupTrendPeriod>("week");
 const [name,setName]=useState(group.name);
 const [hierarchy,setHierarchy]=useState<GroupHierarchy>({});
 const [recipient,setRecipient]=useState("");
 const [coleader,setColeaderChoice]=useState("");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [revisionLocal,reload]=useState(0);
 const pending=useRef(false);
 const heading=useRef<HTMLHeadingElement>(null);

 useEffect(()=>{heading.current?.focus()},[]);
 useEffect(()=>{
  let live=true;
  void readingCommunity<GroupDashboard>("group_report",{group:group.id}).then(data=>{
   if(live)setReport(data);
  }).catch(e=>{if(live){setReport(undefined);setError(describe(e))}});
  return ()=>{live=false};
 },[group.id,revision,revisionLocal]);

 function select(next:Area){
  setArea(next);setNotice("");setError("");
  if(next==="settings"){
   setName(report?.name??group.name);setHierarchy(report?.hierarchy??{});setRecipient("");
   setColeaderChoice(report?.members.find(reader=>reader.role==="Col√≠der")?.id??"");
  }
 }

 async function update(action:string,data:Record<string,unknown>,feedback:string,close=false){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");setNotice("");
  try{
   await readingCommunity(action,{group:group.id,...data});
   onChanged();
   if(close){onBack();return}
   setNotice(feedback);
  }catch(e){setError(describe(e))}
  finally{pending.current=false;setBusy(false)}
 }

 function remove(reader:GroupRosterPerson){
  if(!window.confirm(`Remover ${reader.name} do grupo? A leitura e o XP pessoais ser√£o preservados.`))return;
  void update("remove_group_reader",{reader:reader.id},"Participante removido.");
 }

 function rename(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  void update("group_rename",{name},"Nome atualizado.");
 }

 function saveHierarchy(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  void update("save_group_hierarchy",{hierarchy},"Hierarquia atualizada.");
 }

 function transfer(){
  const next=report?.members.find(reader=>reader.id===recipient);
  if(next&&window.confirm(`Transferir a lideran√ßa para ${next.name}? Voc√™ continuar√° como participante.`))
   void update("group_transfer",{reader:recipient},"",true);
 }

 function deleteGroup(){
  if(window.confirm(`Excluir ${report?.name??group.name}? O grupo sair√° da lista de todos. A leitura e o XP de cada pessoa ser√£o preservados.`))
   void update("group_delete",{},"",true);
 }

 const leader=group.role==="L√≠der";
 return <section className="cup reading-community leader-dashboard groups-workspace" aria-label="Painel do L√≠der">
  <div className="group-detail-top">
   <button type="button" className="community-back" onClick={onBack}><ChevronLeft aria-hidden="true"/>Voltar aos grupos</button>
   <button type="button" className="group-icon-button" aria-pressed={area==="settings"} aria-label="Configura√ß√µes"#nuÓ⁄$z{-ÆÈ‹j◊ùô•πïê§ÌÕï—9Ω—•çî†àà§ÌÕï—……Ω»†àà§ÌÕï—Mï±ïç—ïê°π’±∞§ÌÕï—…ïÖ—•πú°ôÖ±Õî§Ì…ï≈’ïÕ—QΩ≠ï∏πç’……ïπ–ıπ’±∞Ï(ÄÅŸΩ•êÅ…ïô…ïÕ††§Ì…ï—’…∏†§Ù˘ÌÕï≈’ïπçîπç’……ïπ–¨≠ÙÏ(ÅÙ±m…ïô…ïÕ°t§Ï(ÅÖÕÂπåÅô’πç—•Ω∏Å¡ï…ôΩ…¥°Öç—•Ω∏Ë†§Ù˘A…Ωµ•ÕîÒÕ—…•πú¯•Ï(ÄÅ•ò°¡ïπë•πúπç’……ïπ—ÒÒ±ΩÖë•πú•…ï—’…∏Ï(ÄÅ¡ïπë•πúπç’……ïπ–ı—…’îÌÕï—	’Õ‰°—…’î§ÌÕï—……Ω»†àà§ÌÕï—9Ω—•çî†àà§Ï(ÄÅ—…ÂÏ(ÄÄÅÕï—9Ω—•çî°Ö›Ö•–ÅÖç—•Ω∏†§§ÌÖ›Ö•–Å…ïô…ïÕ††§Ï(ÄÅıçÖ—ç†°î•Ï(ÄÄÅÕï—……Ω»°ôÖ•±’…î°î§§ÌÖ›Ö•–Å…ïô…ïÕ††§Ï(ÄÅıô•πÖ±±ÂÌ¡ïπë•πúπç’……ïπ–ıôÖ±ÕîÌÕï—	’Õ‰°ôÖ±Õî•Ù(ÅÙ(Åô’πç—•Ω∏Åç…ïÖ—î°îÈΩ…µŸïπ–Ò!Q51Ω…µ±ïµïπ–¯•Ï(ÄÅîπ¡…ïŸïπ—ïôÖ’±–†§Ï(ÄÅçΩπÕ–Åç±ïÖ∏ı—•—±îπ—…•¥†§Ï(ÄÅ•ò†Ö±ïÖëï…ÒÒç±ïÖ∏π±ïπù—†…ÒÒç±ïÖ∏π±ïπù—†¯ƒ¿¡ÒÖÕ—Ö…—ÕÒÒâ’Õ‰•…ï—’…∏Ï(ÄÅçΩπÕ–ÅÕ•ùπÖ—’…îı)M=8πÕ—…•πù•ô‰°mç±ïÖ∏±Õ—Ö…—Õt§Ï(ÄÅ•ò†Ö…ï≈’ïÕ—QΩ≠ï∏πç’……ïπ—ÒÒ…ï≈’ïÕ—QΩ≠ï∏πç’……ïπ–πÕ•ùπÖ—’…îÑÙıÕ•ùπÖ—’…î•…ï≈’ïÕ—QΩ≠ï∏πç’……ïπ–ıÌÕ•ùπÖ—’…î±•êÈç…Â¡—ºπ…ÖπëΩµUU%†•ÙÏ(ÄÅçΩπÕ–Å—Ω≠ï∏ı…ï≈’ïÕ—QΩ≠ï∏πç’……ïπ–π•êÏ(ÄÅŸΩ•êÅ¡ï…ôΩ…¥°ÖÕÂπå†§Ù˘Ï(ÄÄÅçΩπÕ–Åç…ïÖ—ïêıÖ›Ö•–Åç…ïÖ—ï5ÖπÖùïëΩ°Ω…–°ù…Ω’¡%ê±ç±ïÖ∏±Õ—Ö…—Ã±—Ω≠ï∏§Ï(ÄÄÅÕï—Mï±ïç—ïê°ç…ïÖ—ïêπ•ê§ÌÕï—…ïÖ—•πú°ôÖ±Õî§ÌÕï—Q•—±î†àà§ÌÕï—M—Ö…—Ã†àà§Ì…ï≈’ïÕ—QΩ≠ï∏πç’……ïπ–ıπ’±∞Ï(ÄÄÅ…ï—’…∏ÄâQ’…µÑÅç…•ÖëÑÅîÅ…ïù•Õ—…ÖëÑ∏àÏ(ÄÅÙ§Ï(ÅÙ(ÅçΩπÕ–ÅçΩ°Ω…—Ãı…ïÕ’±–¸π≠•πêÙÙÙâÖŸÖ•±Öâ±îà˝…ïÕ’±–πçΩ°Ω…—ÃÈmtÏ(ÅçΩπÕ–Å…ïÖë‰ı…ïÕ’±–¸π≠•πêÙÙÙâÖŸÖ•±Öâ±îàòòÖ±ΩÖë•πúÏ(ÅçΩπÕ–ÅÖç—•ŸîıçΩ°Ω…—Ãπô•πê°åÙ˘åπ•êÙÙıÕï±ïç—ïê§Ï(Åô’πç—•Ω∏ÅçÖ…ê°åÈ5ÖπÖùïëΩ°Ω…–•Ï(ÄÅ…ï—’…∏ÄÒÖ…—•ç±îÅ≠ï‰ıÌåπ•ëÙÅç±ÖÕÕ9ÖµîÙâù…Ω’¿µçΩ°Ω…–µ…ïçΩ…êÅµÖπÖùïêµçΩ°Ω…–µçÖ…êàÅÖ…•Ñµ±Öâï∞ıÌåπ—•—±ïÙ¯(ÄÄÄÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅç±ÖÕÕ9ÖµîÙâµÖπÖùïêµçΩ°Ω…–µΩ¡ï∏àÅÖ…•Ñµï·¡ÖπëïêıÌÖç—•Ÿî¸π•êÙÙıåπ•ëÙÅΩπ±•ç¨ıÏ†§Ù˘ÌÕï—Mï±ïç—ïê°Öç—•Ÿî¸π•êÙÙıåπ•ê˝π’±∞Èåπ•ê§ÌÕï—±ΩÕ•πú°π’±∞•ıÙ¯(ÄÄÄÄÒÕ¡Ö∏¯ÒÕ—…Ωπú˘Ìåπ—•—±ïÙΩÕ—…Ωπú¯ÒÕµÖ±∞˘ÌÕ—Ö—’Õ1Öâï±ÕmåπÕ—Ö—’ÕuÙÉ
‹Å%ªµç•ºÅÌôΩ…µÖ—Ö—î°åπÕ—Ö…—Õ}Ω∏•ÙΩÕµÖ±∞¯ΩÕ¡Ö∏¯(ÄÄÄÄÒÕ¡Ö∏¯ÒUÕï…ÃÅÕ•ÈîıÏƒ›ÙÅÖ…•Ñµ°•ëëï∏Ùâ—…’îàº¯ÅÌôΩ…µÖ–°åπ—Ω—Ö±ÃπÖ¡¡…ΩŸïê•ÙÄÒÕ¡Ö∏Åç±ÖÕÕ9ÖµîÙâµÖπÖùïêµçΩ°Ω…–µçΩ’π–µ±Öâï∞à˘•πÕç…•—ΩÃΩÕ¡Ö∏¯ΩÕ¡Ö∏¯(ÄÄÄΩâ’——Ω∏¯(ÄÄÅÌÖç—•Ÿî¸π•êÙÙıåπ•êòò¯(ÄÄÄÄÒë∞Åç±ÖÕÕ9ÖµîÙâ±ïÖëï»µµï—…•çÃÅù…Ω’¿µçΩ°Ω…–µµï—…•çÃà¯(ÄÄÄÄÄÒë•ÿ¯Òë–˘%πÕç…•—ΩÃΩë–¯Òëê˘ÌôΩ…µÖ–°åπ—Ω—Ö±ÃπÖ¡¡…ΩŸïê•ÙΩëê¯Ωë•ÿ¯(ÄÄÄÄÄÒë•ÿ¯Òë–˘ù’Ö…ëÖπëºÅÖ¡…ΩŸáüçºΩë–¯Òëê˘ÌôΩ…µÖ–°åπ—Ω—Ö±Ãπ¡ïπë•πú•ÙΩëê¯Ωë•ÿ¯(ÄÄÄÄΩë∞¯(ÄÄÄÅÌåπµ•πî¸Ò¿¯ÒÕ—…Ωπú˘M’ÑÅ•πÕç…ßüçºËΩÕ—…Ωπú¯ÅÌµÖπÖùïµïπ—M—Ö—’Õ1Öâï±Õmåπµ•πîπÕ—Ö—’ÕuÙΩ¿¯ÈåπÕ—Ö—’ÃÑÙÙâç±ΩÕïêàòò(ÄÄÄÄÄÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅç±ÖÕÕ9ÖµîÙâç’¿µ¡…•µÖ…‰àÅë•ÕÖâ±ïêıÏÖ…ïÖëÂÒÒâ’ÕÂÙÅΩπ±•ç¨ıÏ†§Ù˘ŸΩ•êÅ¡ï…ôΩ…¥°ÖÕÂπå†§Ù˘Ï(ÄÄÄÄÄÅçΩπÕ–Å…ï≈’ïÕ–ıÖ›Ö•–Å…ï≈’ïÕ—5ÖπÖùïëΩ°Ω…–°åπ•ê§Ï(ÄÄÄÄÄÅ…ï—’…∏ÅµÖπÖùïµïπ—M—Ö—’Õ1Öâï±Õm…ï≈’ïÕ–πÕ—Ö—’Õt¨à∏àÏ(ÄÄÄÄÅÙ•Ù˘MΩ±•ç•—Ö»Å•πÕç…ßüçºÅπÑÅ—’…µÑΩâ’——Ω∏˘Ù(ÄÄÄÅÌ±ïÖëï»òôåπ…ï≈’ïÕ—ÃòòÒÕïç—•Ω∏ÅÖ…•Ñµ±Öâï∞ÙâAïë•ëΩÃÅëîÅ•πÕç…ßüçºà¯(ÄÄÄÄÄÒ†Ã˘AÖ…—•ç•¡Öπ—ïÃÅëÑÅ—’…µÑΩ†Ã¯(ÄÄÄÄÅÌåπ…ï≈’ïÕ—Ãπ±ïπù—†ÙÙÙ¿¸Ò¿˘9ïπ°’¥Å¡ïë•ëºÅ…ïçïâ•ëºÅÖ•πëÑ∏Ω¿¯ËÒ’∞Åç±ÖÕÕ9ÖµîÙâµÖπÖùïêµçΩ°Ω…–µ…ΩÕ—ï»à¯(ÄÄÄÄÄÅÌåπ…ï≈’ïÕ—ÃπµÖ¿°»Ù¯Ò±§Å≠ï‰ıÌ»π…ïÖëï…}•ëÙ¯ÒÕ—…Ωπú˘Ì»ππÖµïÙΩÕ—…Ωπú¯ÒÕµÖ±∞˘ÌµÖπÖùïµïπ—M—Ö—’Õ1Öâï±Õm»πÕ—Ö—’ÕuÙΩÕµÖ±∞¯(ÄÄÄÄÄÄÅÌ»πÕ—Ö—’ÃÙÙÙâ¡ïπë•πúàòôåπÕ—Ö—’ÃÑÙÙâç±ΩÕïêàòòÒë•ÿÅç±ÖÕÕ9ÖµîÙâçΩµµ’π•—‰µÖç—•ΩπÃà¯(ÄÄÄÄÄÄÄÄÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅë•ÕÖâ±ïêıÏÖ…ïÖëÂÒÒâ’ÕÂÙÅΩπ±•ç¨ıÏ†§Ù˘ŸΩ•êÅ¡ï…ôΩ…¥°ÖÕÂπå†§Ù˘ÌÖ›Ö•–Åëïç•ëï5ÖπÖùïëΩ°Ω…–°åπ•ê±»π…ïÖëï…}•ê±—…’î§Ì…ï—’…∏Äâ%πÕç…ßüçºÅÖ¡…ΩŸÖëÑ∏âÙ•Ù¯Ò°ïç¨ÅÕ•ÈîıÏƒŸÙÅÖ…•Ñµ°•ëëï∏Ùâ—…’îàº¯Å¡…ΩŸÖ»Ωâ’——Ω∏¯(ÄÄÄÄÄÄÄÄÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅë•ÕÖâ±ïêıÏÖ…ïÖëÂÒÒâ’ÕÂÙÅΩπ±•ç¨ıÏ†§Ù˘ŸΩ•êÅ¡ï…ôΩ…¥°ÖÕÂπå†§Ù˘ÌÖ›Ö•–Åëïç•ëï5ÖπÖùïëΩ°Ω…–°åπ•ê±»π…ïÖëï…}•ê±ôÖ±Õî§Ì…ï—’…∏ÄâAïë•ëºÅ…ïç’ÕÖëº∏âÙ•Ù˘Iïç’ÕÖ»Ωâ’——Ω∏¯(ÄÄÄÄÄÄÄΩë•ÿ˘Ù(ÄÄÄÄÄÄΩ±§¯•Ù(ÄÄÄÄÄΩ’∞˘Ù(ÄÄÄÄΩÕïç—•Ω∏˘Ù(ÄÄÄÅÌåπÕ—Ö—’ÃÙÙÙâç±ΩÕïêàòôåπç±ΩÕïë}Ö–òòÒ¿˘πçï……ÖëÑÅï¥ÅÌπï‹ÅÖ—î°åπç±ΩÕïë}Ö–§π—Ω1ΩçÖ±ïÖ—ïM—…•πú†â¡–µ	Hà±Ì—•µïiΩπîËâµï…•çÑΩMÖΩ}AÖ’±ºâÙ•Ù∏Ω¿˘Ù(ÄÄÄÅÌ±ïÖëï»òôåπÕ—Ö—’ÃÑÙÙâç±ΩÕïêàòò°ç±ΩÕ•πúÙÙıåπ•ê¸Òë•ÿÅç±ÖÕÕ9ÖµîÙâµÖπÖùïêµçΩ°Ω…–µçΩπô•…¥à¯(ÄÄÄÄÄÒ¿˘πçï……Ö»Å•µ¡ïëîÅπΩŸΩÃÅ¡ïë•ëΩÃÅîÅëïç•œ’ïÃ∏Å<Åù…’¡º∞ÅÖÃÅ•πÕç…ßü’ïÃÅ…ïù•Õ—…ÖëÖÃÅîÅºÅa@Å¡ïÕÕΩÖ∞Å¡ï…µÖπïçï¥Å¡…ïÕï…ŸÖëΩÃ∏Ω¿¯(ÄÄÄÄÄÒë•ÿÅç±ÖÕÕ9ÖµîÙâçΩµµ’π•—‰µÖç—•ΩπÃà¯(ÄÄÄÄÄÄÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅë•ÕÖâ±ïêıÏÖ…ïÖëÂÒÒâ’ÕÂÙÅΩπ±•ç¨ıÏ†§Ù˘ŸΩ•êÅ¡ï…ôΩ…¥°ÖÕÂπå†§Ù˘ÌÖ›Ö•–Åç±ΩÕï5ÖπÖùïëΩ°Ω…–°åπ•ê±ù…Ω’¡%ê§ÌÕï—±ΩÕ•πú°π’±∞§Ì…ï—’…∏ÄâQ’…µÑÅïπçï……ÖëÑ∏âÙ•Ù˘Ωπô•…µÖ»Åïπçï……Öµïπ—ºΩâ’——Ω∏¯(ÄÄÄÄÄÄÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅë•ÕÖâ±ïêıÌâ’ÕÂÙÅΩπ±•ç¨ıÏ†§Ù˘Õï—±ΩÕ•πú°π’±∞•Ù˘Öπçï±Ö»Ωâ’——Ω∏¯(ÄÄÄÄÄΩë•ÿ¯(ÄÄÄÄΩë•ÿ¯ËÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅë•ÕÖâ±ïêıÏÖ…ïÖëÂÒÒâ’ÕÂÙÅç±ÖÕÕ9ÖµîÙâçΩµµ’π•—‰µâÖç¨àÅΩπ±•ç¨ıÏ†§Ù˘Õï—±ΩÕ•πú°åπ•ê•Ù˘πçï……Ö»Å—’…µÑΩâ’——Ω∏¯•Ù(ÄÄÄº˘Ù(ÄÄΩÖ…—•ç±î¯Ï(ÅÙ(Å…ï—’…∏ÄÒë•ÿÅç±ÖÕÕ9ÖµîÙâµÖπÖùïêµçΩ°Ω…—Ãà¯(ÄÅÌ…ïÕ’±–¸π≠•πêÙÙÙâÖŸÖ•±Öâ±îàòô±ïÖëï»òòÖç…ïÖ—•πúòòÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅç±ÖÕÕ9ÖµîÙâç’¿µ¡…•µÖ…‰ÅµÖπÖùïêµçΩ°Ω…–µç…ïÖ—îàÅë•ÕÖâ±ïêıÌâ’ÕÂÒÒ±ΩÖë•πùÙÅΩπ±•ç¨ıÏ†§Ù˘ÌÕï—…ïÖ—•πú°—…’î§ÌÕï—9Ω—•çî†àà§ÌÕï—……Ω»†àà•ıÙ¯ÒA±’ÃÅÕ•ÈîıÏƒÂÙÅÖ…•Ñµ°•ëëï∏Ùâ—…’îàº¯Å…•Ö»Å—’…µÑÅëîÅ±ï•—’…ÑΩâ’——Ω∏˘Ù(ÄÅÌç…ïÖ—•πúòô±ïÖëï»òòÒôΩ…¥Åç±ÖÕÕ9ÖµîÙâµÖπÖùïêµçΩ°Ω…–µôΩ…¥àÅΩπM’âµ•–ıÌç…ïÖ—ïÙ¯(ÄÄÄÒ±Öâï∞Å°—µ±Ω»ıÌ—•—±ï%ëÙ˘9ΩµîÅëÑÅ—’…µÑΩ±Öâï∞¯Ò•π¡’–Å•êıÌ—•—±ï%ëÙÅŸÖ±’îıÌ—•—±ïÙÅΩπ°ÖπùîıÌîÙ˘Õï—Q•—±î°îπ—Ö…ùï–πŸÖ±’î•ÙÅ…ï≈’•…ïêÅµ•π1ïπù—†ıÏ…ÙÅµÖ·1ïπù—†ıÏƒ¿¡ÙÅë•ÕÖâ±ïêıÌâ’ÕÂÙº¯(ÄÄÄÒ±Öâï∞Å°—µ±Ω»ıÌëÖ—ï%ëÙ¯ÒÖ±ïπëÖ…ÖÂÃÅÕ•ÈîıÏƒŸÙÅÖ…•Ñµ°•ëëï∏Ùâ—…’îàº¯ÅÖ—ÑÅëîÅ•ªµç•ºΩ±Öâï∞¯Ò•π¡’–Å•êıÌëÖ—ï%ëÙÅ—Â¡îÙâëÖ—îàÅŸÖ±’îıÌÕ—Ö…—ÕÙÅΩπ°ÖπùîıÌîÙ˘Õï—M—Ö…—Ã°îπ—Ö…ùï–πŸÖ±’î•ÙÅµ•∏ıÌ—ΩëÖ‰†•ÙÅ…ï≈’•…ïêÅë•ÕÖâ±ïêıÌâ’ÕÂÙº¯(ÄÄÄÒ¿˘Å—’…µÑÉ§Å…ïù•Õ—…ÖëÑÅπºÅù…’¡º∏Å=ÃÅ¡Ö…—•ç•¡Öπ—ïÃÅ¡ïëï¥Å•πÕç…ßüçºÅîÅÑÅ±•ëï…ÖªùÑÅÖ¡…ΩŸÑÏÅºÅµΩ—Ω»ÅçΩµ¡ï—•—•ŸºÅªçºÉ§ÅÖ—•ŸÖëºÅ¡Ω»ÅïÕ—ÑÅáüçº∏Ω¿¯(ÄÄÄÒë•ÿÅç±ÖÕÕ9ÖµîÙâçΩµµ’π•—‰µÖç—•ΩπÃà¯Òâ’——Ω∏Å—Â¡îÙâÕ’âµ•–àÅç±ÖÕÕ9ÖµîÙâç’¿µ¡…•µÖ…‰àÅë•ÕÖâ±ïêıÏÖ…ïÖëÂÒÒâ’ÕÂÒÒ—•—±îπ—…•¥†§π±ïπù—†…ÒÖÕ—Ö…—ÕÙ˘…•Ö»Å—’…µÑΩâ’——Ω∏¯Òâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅë•ÕÖâ±ïêıÌâ’ÕÂÙÅΩπ±•ç¨ıÏ†§Ù˘ÌÕï—…ïÖ—•πú°ôÖ±Õî§ÌÕï—……Ω»†àà•ıÙ˘Öπçï±Ö»Ωâ’——Ω∏¯Ωë•ÿ¯(ÄÄΩôΩ…¥˘Ù(ÄÅÌπΩ—•çîòòÒ¿Å…Ω±îÙâÕ—Ö—’ÃàÅç±ÖÕÕ9ÖµîÙâçΩµµ’π•—‰µÕ’ççïÕÃà˘ÌπΩ—•çïÙΩ¿˘Ù(ÄÅÌï……Ω»òòÒ¿Å…Ω±îÙâÖ±ï…–à˘Ìï……Ω…ÙΩ¿˘Ù(ÄÅÌ±ΩÖë•πúòòÒ¿Å…Ω±îÙâÕ—Ö—’Ãà˘Ö……ïùÖπëºÅ—’…µÖœäòΩ¿˘Ù(ÄÅÏÖ±ΩÖë•πúòô…ïÕ’±–¸π≠•πêÙÙÙâ’πÖŸÖ•±Öâ±îàòòÒ¿Å…Ω±îÙâÕ—Ö—’Ãà˘ÅùïÕ”çºÅïôï—•ŸÑÅëîÅ—’…µÖÃÅÖ•πëÑÅªçºÅïÕ”ÑÅ•πÕ—Ö±ÖëÑÅπïÕ—îÅÖµâ•ïπ—î∏Å9ïπ°’µÑÅ—’…µÑÅôΩ§Åç…•ÖëÑ∏Ω¿˘Ù(ÄÅÏÖ±ΩÖë•πúòô…ïÕ’±–¸π≠•πêÙÙÙâôΩ…â•ëëï∏àòòÒ¿Å…Ω±îÙâÖ±ï…–à˘YΩè®ÅªçºÅ—ï¥ÅÖçïÕÕºÉÅÃÅ—’…µÖÃÅëïÕ—îÅù…’¡º∏Ω¿˘Ù(ÄÅÏÖ±ΩÖë•πúòô…ïÕ’±–¸π≠•πêÙÙÙâï……Ω»àòòÒ¿Å…Ω±îÙâÖ±ï…–à˘;çºÅôΩ§Å¡ΩÕœµŸï∞ÅçΩπÕ’±—Ö»ÅÖÃÅ—’…µÖÃ∏Ω¿˘Ù(ÄÅÏÖ±ΩÖë•πúòô…ïÕ’±–¸π≠•πêÙÙÙâÖŸÖ•±Öâ±îàòôçΩ°Ω…—Ãπ±ïπù—†ÙÙÙ¿òòÒ¿˘9ïπ°’µÑÅ—’…µÑÅ…ïù•Õ—…ÖëÑÅπïÕ—îÅù…’¡º∏Ω¿˘Ù(ÄÅÌçΩ°Ω…—Ãπ±ïπù—†¯¿òòÒë•ÿÅç±ÖÕÕ9ÖµîÙâù…Ω’¿µçΩ°Ω…–µ…ïçΩ…ëÃà˘ÌçΩ°Ω…—ÃπµÖ¿°çÖ…ê•ÙΩë•ÿ˘Ù(ÄÄÒâ’——Ω∏Å—Â¡îÙââ’——Ω∏àÅç±ÖÕÕ9ÖµîÙâçΩµµ’π•—‰µâÖç¨ÅµÖπÖùïêµçΩ°Ω…–µ…ïô…ïÕ†àÅë•ÕÖâ±ïêıÌ±ΩÖë•πùÒÒâ’ÕÂÙÅΩπ±•ç¨ıÏ†§Ù˘ÌÕï—……Ω»†àà§ÌŸΩ•êÅ…ïô…ïÕ††•ıÙ¯ÒIïô…ïÕ°‹ÅÕ•ÈîıÏƒŸÙÅÖ…•Ñµ°•ëëï∏Ùâ—…’îàº¯Å—’Ö±•ÈÖ»Å—’…µÖÃΩâ’——Ω∏¯(ÄΩë•ÿ¯Ï)Ù(