import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {downloadMyAccountData} from "../features/account-export";
import {
 AlertTriangle,Bell,BookOpen,ChevronRight,GraduationCap,HelpCircle,LockKeyhole,LogOut,
 MapPin,MessageCircle,ShieldAlert,Trash2,UserCircle,Users,X
} from "lucide-react";
import {
 DEFAULT_NOTICES,EMPTY_MEMBER_PROFILE,loadMemberSettings,clearReligiousDetails,
 saveMemberProfile,saveNoticePreferences,resetAllJourneyData,deleteMyAccount,
 type MemberProfile,type MemberProfileSection,type NoticePreferences
} from "../features/profile-settings";
import {ProfileDisclosure} from "./ProfilePage";
import {ChangeEmailPanel} from "./EmailChange";

type DangerousAction="reset"|"delete"|null;
type Props={
 accountEmail:string;
 identity:ReactNode;
 onSignOut:()=>void;
 onEmailChanged:(email:string)=>void;
 signOutPending:boolean;
 onHelp:()=>void;
 onSupport:()=>void;
 onReset:()=>Promise<void>;
 onDeleted:()=>void;
};
type ProfileField=Exclude<keyof MemberProfile,"religious_data_consent_at">;
type FormSection=MemberProfileSection|"notifications";

const civilOptions=[
 ["","Prefiro não informar"],["solteiro","Solteiro(a)"],["casado","Casado(a)"],
 ["uniao_estavel","União estável"],["divorciado","Divorciado(a)"],
 ["viuvo","Viúvo(a)"],["outro","Outro"]
] as const;
const educationOptions=[
 ["","Prefiro não informar"],
 ["fundamental_incompleto","Ensino fundamental incompleto"],["fundamental_completo","Ensino fundamental completo"],
 ["medio_incompleto","Ensino médio incompleto"],["medio_completo","Ensino médio completo"],
 ["tecnico","Ensino técnico"],["superior_incompleto","Ensino superior incompleto"],
 ["superior_completo","Ensino superior completo"],["especializacao","Pós-graduação / especialização"],
 ["mestrado","Mestrado"],["doutorado","Doutorado"],["outro","Outro"]
] as const;
const roleOptions=[
 "Membro / ovelha","Participante de GC","Líder de GC",
 "Auxiliar","Diácono(a)","Presbítero(a)","Pastor(a)","Missionário(a)","Outro"
];
const noticeOptions=[
 ["Leitura diária","reading_popup","reading_email"],
 ["Ritmo e prazo da jornada","stage_popup","stage_email"],
 ["Avisos do Grupo de Crescimento","gc_popup","gc_email"],
 ["Talentos, medalhas e coroas","achievement_popup","achievement_email"],
 ["Novos estudos e discipulados","study_popup","study_email"]
] as const;

export function ProfileSettings({accountEmail,identity,onSignOut,onEmailChanged,signOutPending,onHelp,onSupport,onReset,onDeleted}:Props){
 const prefix=useId();
 const firstFocus=useRef<HTMLInputElement>(null);
 const [ready,setReady]=useState(false),[loading,setLoading]=useState(true);
 const [profile,setProfile]=useState<MemberProfile>({...EMPTY_MEMBER_PROFILE});
 const [prefs,setPrefs]=useState<NoticePreferences>({...DEFAULT_NOTICES});
 const [consent,setConsent]=useState(false);
 const [open,setOpen]=useState<DangerousAction>(null);
 const [phrase,setPhrase]=useState(""),[confirmEmail,setConfirmEmail]=useState("");
 const [password,setPassword]=useState(""),[ack,setAck]=useState(false);
 const [saving,setSaving]=useState(false),[message,setMessage]=useState("");
 const [formMessage,setFormMessage]=useState<{section:FormSection;message:string}|null>(null);
 const [preview,setPreview]=useState(false);
 useEffect(()=>{
  let active=true;
  setLoading(true);
  void loadMemberSettings().then(result=>{
   if(!active)return;
   setProfile(result.profile);setPrefs(result.notifications);
   setConsent(Boolean(result.profile.religious_data_consent_at));
   setReady(true);setMessage("");
  }).catch(e=>{if(active){setReady(false);setMessage(
   e instanceof Error?e.message:"Configurações ainda indisponíveis.")}})
  .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false};
 },[accountEmail]);
 useEffect(()=>{
  if(open){firstFocus.current?.focus()}
 },[open]);
 const change=(key:ProfileField,value:string)=>setProfile(prev=>({...prev,[key]:value}));
 const changeNotice=(key:keyof NoticePreferences,value:boolean)=>
  setPrefs(prev=>({...prev,[key]:value}));

 const persistProfile=async(section:MemberProfileSection)=>{
  setSaving(true);setFormMessage(null);
  try{
   const consentAt=await saveMemberProfile(section,profile,consent);
   if(section==="community"){
    setProfile(current=>consent?{...current,religious_data_consent_at:consentAt}:clearReligiousDetails(current));
   }
   setFormMessage({section,message:"Alterações salvas."});
  }catch(e){setFormMessage({section,message:e instanceof Error?e.message:"Não foi possível salvar o cadastro."})}
  finally{setSaving(false)}
 };
 const persistPrefs=async()=>{
  setSaving(true);setFormMessage(null);
  try{
   await saveNoticePreferences(prefs);
   if(!prefs.enabled)setPrefs({...DEFAULT_NOTICES});
   setFormMessage({section:"notifications",message:"Preferências salvas."});
  }catch(e){setFormMessage({section:"notifications",message:e instanceof Error?e.message:"Não foi possível salvar as preferências."})}
  finally{setSaving(false)}
 };
 const requestAction=(action:DangerousAction)=>{
  setOpen(action);setPhrase("");setConfirmEmail("");setPassword("");setAck(false);setMessage("");
 };
 const executeAction=async()=>{
  if(!open||!ack||!password)return;
  const action=open;
  setSaving(true);setMessage("");
  try{
   if(action==="reset"){
    await resetAllJourneyData(password,phrase);
    await onReset();
    requestAction(null);
    setMessage("Jornada zerada. Seu cadastro e vínculos com GCs foram preservados.");
   }else{
    await deleteMyAccount(password,phrase,confirmEmail);
    onDeleted();
   }
  }catch(e){setMessage(e instanceof Error?e.message:"A operação não foi concluída.")}
  finally{setSaving(false)}
 };
 const exportData=async()=>{
  setSaving(true);setMessage("");
  try{
   await downloadMyAccountData();
   setMessage("Exportação iniciada no seu dispositivo.");
  }catch(e){setMessage(e instanceof Error?e.message:"Não foi possível exportar.")}
  finally{setSaving(false)}
 };
 const accountDeletionReady=import.meta.env.VITE_ACCOUNT_DELETION_READY==="true";
 const canConfirm=ready&&(open!=="delete"||accountDeletionReady)&&ack&&password.length>0&&
  (open==="reset"?phrase==="ZERAR JORNADA":
   open==="delete"?phrase==="EXCLUIR CONTA"&&confirmEmail.trim().toLowerCase()===accountEmail.toLowerCase():false);

 const field=(key:ProfileField,label:string,opts?:{type?:string;placeholder?:string;maxLength?:number;autoComplete?:string;inputMode?:"numeric"})=>
  <label className="ps-field" htmlFor={prefix+key}><span>{label}</span>
   <input id={prefix+key} type={opts?.type??"text"} value={profile[key]}
    maxLength={opts?.maxLength} placeholder={opts?.placeholder} autoComplete={opts?.autoComplete} inputMode={opts?.inputMode}
    onChange={e=>change(key,e.target.value)}/>
  </label>;
 const select=(key:ProfileField,label:string,options:readonly (readonly [string,string])[])=>
  <label className="ps-field" htmlFor={prefix+key}><span>{label}</span>
   <select id={prefix+key} value={profile[key]} onChange={e=>change(key,e.target.value)}>
    {options.map(([value,option])=><option key={value} value={value}>{option}</option>)}
   </select>
  </label>;
 const feedback=(section:FormSection)=>formMessage?.section===section&&
  <p role="status" className="feedback-message ps-feedback">{formMessage.message}</p>;
 const profileForm=(section:MemberProfileSection,fields:ReactNode)=>
  <form onSubmit={e=>{e.preventDefault();void persistProfile(section)}}>
   <fieldset disabled={!ready||saving} className="ps-fieldset">
    {fields}
    <button type="submit" className="secondary-cta ps-save">Salvar</button>
    {feedback(section)}
   </fieldset>
  </form>;

 return <section className="profile-settings" aria-label="Configurações da conta">
  {identity}
  {loading&&<p role="status" className="muted">Carregando dados da conta…</p>}
  <ProfileDisclosure title="Dados civis e contatos" icon={<UserCircle size={19} aria-hidden="true"/>}>
   {profileForm("civil",<div className="ps-field-grid">
    {field("full_name","Nome completo",{maxLength:120,autoComplete:"name"})}
    {field("date_of_birth","Data de nascimento",{type:"date",autoComplete:"bday"})}
    {select("marital_status","Estado civil",civilOptions)}
    {field("phone","Celular / WhatsApp",{type:"tel",maxLength:30,autoComplete:"tel"})}
    <label className="ps-field profile-full-field" htmlFor={prefix+"email"}><span>E-mail da conta</span>
     <input id={prefix+"email"} type="email" value={accountEmail} readOnly/>
    </label>
   </div>)}
  </ProfileDisclosure>
  <ProfileDisclosure title="Escolaridade e qualificações" icon={<GraduationCap size={19} aria-hidden="true"/>}>
   {profileForm("education",<div className="ps-field-grid">
    {select("education_level","Nível de escolaridade",educationOptions)}
    {field("profession","Formação / profissão",{maxLength:100})}
    <label className="ps-field profile-full-field" htmlFor={prefix+"qualifications"}><span>Qualificações</span>
     <textarea id={prefix+"qualifications"} value={profile.qualifications} rows={3} maxLength={500}
      onChange={e=>change("qualifications",e.target.value)}/>
    </label>
   </div>)}
  </ProfileDisclosure>
  <ProfileDisclosure title="Endereço" icon={<MapPin size={19} aria-hidden="true"/>}>
   {profileForm("address",<div className="ps-field-grid">
    {field("postal_code","CEP",{maxLength:12,placeholder:"00000-000",autoComplete:"postal-code",inputMode:"numeric"})}
    {field("street_address","Rua",{maxLength:160,autoComplete:"address-line1"})}
    {field("address_number","Número",{maxLength:20})}
    {field("address_extra","Complemento",{maxLength:100,autoComplete:"address-line2"})}
    {field("district","Bairro",{maxLength:100})}
    {field("city","Cidade",{maxLength:100,autoComplete:"address-level2"})}
    {field("state_code","UF",{maxLength:2,placeholder:"PR",autoComplete:"address-level1"})}
   </div>)}
  </ProfileDisclosure>
  <ProfileDisclosure title="Igreja e grupos" icon={<Users size={19} aria-hidden="true"/>}>
   {profileForm("community",<>
    <div className="ps-field-grid">
     {field("church_name","Igreja que participa",{maxLength:130})}
     {field("gc_name","Grupo da igreja que participa",{maxLength:130})}
     <label className="ps-field profile-full-field" htmlFor={prefix+"independent_groups"}><span>Grupos independentes</span>
      <textarea id={prefix+"independent_groups"} value={profile.independent_groups} rows={3} maxLength={350}
       placeholder="Um grupo por linha" onChange={e=>change("independent_groups",e.target.value)}/>
     </label>
     {field("pastor_name","Pastor(a) de referência",{maxLength:120})}
     <label className="ps-field" htmlFor={prefix+"ministry_role"}><span>Participação no ministério</span>
      <select id={prefix+"ministry_role"} value={roleOptions.includes(profile.ministry_role)?profile.ministry_role:(profile.ministry_role?"Outro":"")}
       onChange={e=>change("ministry_role",e.target.value)}>
       <option value="">Prefiro não informar</option>
       {roleOptions.map(value=><option key={value} value={value}>{value}</option>)}
      </select>
     </label>
    </div>
    <p className="small-caption">Para participar oficialmente de um grupo, use a aba GCs.</p>
    <label className="ps-check">
     <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
     <span>Autorizo guardar estes dados de igreja e grupos no meu perfil privado. Para removê-los, desmarque e salve.</span>
    </label>
   </>)}
  </ProfileDisclosure>
  <section className="profile-preferences" aria-label="Preferências">
   <h2>Preferências</h2>
   <ProfileDisclosure title="Notificações" icon={<Bell size={19} aria-hidden="true"/>}>
    <form onSubmit={e=>{e.preventDefault();void persistPrefs()}}>
     <fieldset disabled={!ready||saving} className="ps-fieldset">
      <label className="ps-check ps-master">
       <input type="checkbox" checked={prefs.enabled} onChange={e=>changeNotice("enabled",e.target.checked)}/>
       <span><strong>Quero receber notificações</strong><small>Esta opção controla os lembretes do LABGAME.</small></span>
      </label>
      <p className="small-caption">E-mails automáticos ainda não estão disponíveis.</p>
      <div className="ps-notice-matrix" role="group" aria-label="Canais por tipo de notificação">
       {noticeOptions.map(([label,popup,email])=><div className="ps-notice-row" key={popup}>
        <strong>{label}</strong>
        <label className="ps-check"><input type="checkbox" disabled={!prefs.enabled} checked={prefs[popup]} onChange={e=>changeNotice(popup,e.target.checked)}/> Pop-up</label>
        <label className="ps-check"><input type="checkbox" disabled={!prefs.enabled} checked={prefs[email]} onChange={e=>changeNotice(email,e.target.checked)}/> E-mail</label>
       </div>)}
      </div>
      <div className="ps-actions">
       <button className="secondary-cta" type="submit">Salvar notificações</button>
       <button type="button" className="subtle-button" disabled={!prefs.enabled||!Object.entries(prefs).some(([key,value])=>key.endsWith("_popup")&&value)}
        onClick={()=>setPreview(value=>!value)}>Testar pop-up</button>
      </div>
      {feedback("notifications")}
     </fieldset>
    </form>
    {preview&&<div role="status" className="ps-popup-preview"><Bell size={20} aria-hidden="true"/><div><strong>Lembrete LABGAME</strong><p>Seu próximo capítulo está esperando.</p></div><button type="button" aria-label="Fechar notificação de exemplo" onClick={()=>setPreview(false)}><X size={18}/></button></div>}
   </ProfileDisclosure>
  </section>
  <section className="account-security">
   <h2><LockKeyhole size={20} aria-hidden="true"/> Segurança da conta</h2>
   <p className="muted">CPF de acesso vinculado à sua conta.</p>
   <ChangeEmailPanel onChanged={onEmailChanged}/>
   <button className="logout-cta" type="button" disabled={signOutPending} onClick={onSignOut}>
    <LogOut size={18} aria-hidden="true"/> {signOutPending?"Saindo…":"Sair da conta"}
   </button>
  </section>
  <section className="profile-support" aria-label="Atendimento">
   <h2>Atendimento</h2>
   <div className="profile-service-menu">
    <button type="button" onClick={onHelp}><HelpCircle size={22} aria-hidden="true"/><span><strong>Ajuda</strong><small>Como jogar e regras da jornada</small></span><ChevronRight size={19} aria-hidden="true"/></button>
    <button type="button" onClick={onSupport}><MessageCircle size={22} aria-hidden="true"/><span><strong>Suporte</strong><small>Envie sua pergunta e acompanhe a conversa</small></span><ChevronRight size={19} aria-hidden="true"/></button>
   </div>
  </section>
  <ProfileDisclosure title="Privacidade e controle de dados" icon={<ShieldAlert size={19} aria-hidden="true"/>}>
   <div className="profile-data-actions">
    <div className="ps-document-note">
     <ShieldAlert size={22} aria-hidden="true"/>
     <div><strong>Exportar meus dados</strong><p>Baixe seus dados pessoais, preferências e registros do LABGAME.</p>
      <button className="secondary-cta" type="button" disabled={saving||!ready} onClick={()=>void exportData()}>Exportar meus dados (JSON)</button>
     </div>
    </div>
    <div className="ps-danger-card">
     <div><BookOpen size={21} aria-hidden="true"/><strong>Zerar toda a minha jornada</strong><p>Apaga XP, sequências, leituras, vídeos pontuados e medalhas. Seu cadastro e seus GCs são preservados.</p></div>
     <button type="button" disabled={saving} onClick={()=>requestAction("reset")}>Zerar jornada</button>
    </div>
    <div className="ps-danger-card delete">
     <div><Trash2 size={21} aria-hidden="true"/><strong>Excluir minha conta definitivamente</strong><p>Exclui seus dados do LABGAME e revoga o acesso de forma permanente.</p></div>
     <button type="button" disabled={saving} onClick={()=>requestAction("delete")}>Solicitar exclusão</button>
    </div>
   </div>
  </ProfileDisclosure>
  {message&&!open&&<p role="status" className="feedback-message ps-feedback">{message}</p>}
  {open&&<div className="ps-modal-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)requestAction(null)}}>
   <div role="alertdialog" aria-modal="true" aria-labelledby={prefix+"destructive-title"} aria-describedby={prefix+"destructive-description"} className="ps-modal"
    onKeyDown={e=>{if(e.key==="Escape"&&!saving)requestAction(null)}}>
    <div className="ps-modal-top"><span><AlertTriangle size={24}/>{open==="reset"?"Recomeçar do zero?":"Excluir a conta?"}</span><button type="button" aria-label="Cancelar e fechar" disabled={saving} onClick={()=>requestAction(null)}><X size={19}/></button></div>
    <h2 id={prefix+"destructive-title"}>{open==="reset"?"Você perderá todos os pontos da Jornada":"Esta ação é definitiva"}</h2>
    <p id={prefix+"destructive-description"}>{open==="reset"?
     "O histórico de capítulos, XP, sequências, Talentos, medalhas e coroas será apagado. Você começará a etapa 1 com zero XP. Seus dados pessoais e GC permanecerão.":
     "Seu perfil e histórico serão removidos. Caso seja responsável por um GC com outros participantes, a exclusão será bloqueada até resolver a liderança. Não será possível restaurar sua conta por este formulário."}</p>
    <label className="ps-field" htmlFor={prefix+"phrase"}><span>Digite <strong>{open==="reset"?"ZERAR JORNADA":"EXCLUIR CONTA"}</strong> para confirmar</span>
     <input ref={firstFocus} id={prefix+"phrase"} value={phrase} onChange={e=>setPhrase(e.target.value)} autoComplete="off" spellCheck={false}/></label>
    {open==="delete"&&<label className="ps-field" htmlFor={prefix+"confirmEmail"}><span>Digite seu e-mail da conta</span>
      <input id={prefix+"confirmEmail"} type="email" value={confirmEmail} onChange={e=>setConfirmEmail(e.target.value)} autoComplete="off"/></label>}
    <label className="ps-field" htmlFor={prefix+"password"}><span>Senha atual (confirmação de identidade)</span>
      <input id={prefix+"password"} type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/></label>
    <label className="ps-check"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/><span>Li e compreendi que esta operação remove informações permanentemente.</span></label>
    {message&&<p role="alert" className="feedback-message">{message}</p>}
    <div className="ps-modal-actions">
     <button type="button" className="secondary-cta" disabled={saving} onClick={()=>requestAction(null)}>CANCELAR</button>
     <button type="button" className="ps-confirm-danger" disabled={!canConfirm||saving} onClick={()=>void executeAction()}>
      {saving?"PROCESSANDO...":open==="reset"?"CONFIRMAR REINÍCIO":"EXCLUIR DEFINITIVAMENTE"}
     </button>
    </div>
    {!ready&&<p className="ps-unavailable">Operação não disponível até a homologação da migração de segurança.</p>}
    {open==="delete"&&!accountDeletionReady&&<p className="ps-unavailable">A exclusão ainda está bloqueada enquanto a função de exclusão não for implantada e homologada no Supabase. Não envie senha para outro canal.</p>}
   </div>
  </div>}
 </section>;
}
