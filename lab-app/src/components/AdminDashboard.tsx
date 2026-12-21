import {useEffect,useState,type ReactNode} from "react";
import {ShieldCheck} from "lucide-react";
import {type AdminCountKey,fetchAdminDashboard,type AdminDashboardResult} from "../features/admin-dashboard";
import {SupportEmail} from "./SupportEmail";
import "./admin-dashboard.css";

const labels:readonly [AdminCountKey,string][]=[
 ["auth_total","Contas cadastradas"],["non_admin_users","Contas não administrativas"],
 ["churches","Igrejas"],["active_gcs","GCs ativos"],["archived_gcs","GCs arquivados"],
 ["reading_runs_v1","Tentativas de leitura clássicas"],["reading_runs_v2","Tentativas de leitura V2"],
 ["cohorts","Turmas históricas"],
];
function useAdminDashboard(action:"access"|"overview",refresh=0){
 const [result,setResult]=useState<AdminDashboardResult|null>(null);
 useEffect(()=>{
  let current=true;
  setResult(null);
  void fetchAdminDashboard(action).then(value=>{if(current)setResult(value);});
  return ()=>{current=false;};
 },[action,refresh]);
 return result;
}
export function AdminDashboardLink(){
 const result=useAdminDashboard("access");
 return result?.status==="allowed"?<p><a className="secondary-cta" href="/admin"><ShieldCheck size={17}/> Abrir painel administrativo</a></p>:null;
}
export function AdminDashboard({theme,themeControl}:{theme:"day"|"night";themeControl:ReactNode}){
 const [revision,setRevision]=useState(0);
 const result=useAdminDashboard("overview",revision);
 return <main className="launch-site lab-system-admin" data-theme={theme}>
  <header className="launch-header"><a href="/?tab=profile">Voltar ao Perfil</a>{themeControl}</header>
  <section className="launch-panel" aria-labelledby="lab-admin-title">
   <p className="launch-eyebrow"><ShieldCheck size={17} aria-hidden="true"/> ÁREA RESTRITA</p>
   <h1 id="lab-admin-title">Administração do LABGAME</h1>
   {result===null?<p role="status">Verificando acesso administrativo…</p>:
    result.status==="denied"?<p role="alert">Sua conta não tem acesso administrativo.</p>:
    result.status==="unavailable"?<><p role="status">O painel administrativo está indisponível no momento.</p><button className="secondary-cta" type="button" onClick={()=>setRevision(n=>n+1)}>Tentar novamente</button></>:
    <>
     <p>Visão geral da operação, sem exibir CPF, telefone ou e-mail de jogadores.</p>
     <button className="secondary-cta" type="button" onClick={()=>setRevision(n=>n+1)}>Atualizar diagnóstico</button>
     <dl className="lab-admin-counts">{labels.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{result.counts[key]?.toLocaleString("pt-BR")??"Indisponível"}</dd></div>)}</dl>
     <h2>Manutenção</h2><p>O painel é só para consulta. Exclusão em massa e alteração de permissões não estão disponíveis aqui.</p>
     <h2>Suporte</h2><SupportEmail/>
    </>}
  </section>
 </main>;
}
