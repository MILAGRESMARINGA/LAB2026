import {useState} from "react";
import {cup} from "../features/cup";

export type Region={alias:string;country:string;state:string;city:string};
const periods={day:"Hoje",week:"Esta semana",month:"Este mês",quarter:"Trimestre",year:"Ano",all:"Histórico"};
const message=(e:unknown)=>e instanceof Error?e.message:"Tente novamente.";

export function Enrollment({me,done}:{me:Region|null;done:(active:boolean)=>void}){
 const [person,setPerson]=useState(me??{alias:"",country:"ZZ",state:"",city:""});
 const [agreed,agree]=useState(false);
 const [busy,lock]=useState(false);
 const [error,fail]=useState("");
 const [leave,confirm]=useState(false);
 async function save(active:boolean){
  lock(true);fail("");
  try{await cup(active?"enroll":"withdraw",active?{...person,consent:agreed}:{});done(active)}
  catch(e){fail(message(e))}finally{lock(false)}
 }
 if(leave)return <div className="cup-stack"><h2>Sair das competições?</h2>
  <p>Seu apelido sairá dos placares e os duelos em andamento serão cancelados. Sua leitura, XP e vínculos com o grupo continuam. Para se inscrever novamente, aguarde sete dias. O ranking de leitura do grupo tem permissão separada no Perfil.</p>
  <button onClick={()=>confirm(false)}>Continuar inscrito</button>
  <button disabled={busy} onClick={()=>void save(false)}>Confirmar saída</button>{error&&<p role="alert">{error}</p>}</div>;
 return <form className="cup-stack" onSubmit={e=>{e.preventDefault();void save(true)}}>
  <h2>{me?"Minha inscrição":"Entrar no campeonato"}</h2>
  <p>Escolha como quer aparecer no ranking. Você pode participar com ou sem igreja ou grupo.</p>
  <label>Apelido público único<input value={person.alias} autoComplete="off" required minLength={2} maxLength={32} placeholder="Como quer aparecer?" onChange={e=>setPerson({...person,alias:e.target.value})}/></label>
  <label className="cup-check"><input type="checkbox" required checked={agreed} onChange={e=>agree(e.target.checked)}/>
   Autorizo exibir meu apelido, pontos e dias lidos, incluindo o histórico anterior à inscrição, aos participantes do aplicativo, inclusive nos placares das minhas comunidades. Posso sair quando quiser.</label>
  <p>O apelido não pode se repetir e pode conter letras e números. Use um nome sem dados pessoais.</p>
  {error&&<p role="alert">{error}</p>}
  <button className="cup-primary" disabled={!agreed||busy}>{me?"Salvar inscrição":"Confirmar inscrição"}</button>
  {me&&<button type="button" onClick={()=>confirm(true)}>Sair das competições</button>}
 </form>
}

export function Period({value,change}:{value:string;change:(v:string)=>void}){
 return <select aria-label="Temporada" value={value} onChange={e=>change(e.target.value)}>{Object.entries(periods).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
}
