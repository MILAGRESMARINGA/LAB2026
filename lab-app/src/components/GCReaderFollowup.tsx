import {useEffect,useState} from "react";
import {cup} from "../features/cup";

type Reader={
 name:string;joined:string;done:number;possible:number;month_status:"current"|"next"|"inactive";
};
type Followup={
 members:number;shared:number;competing:number;next_month:number;page:number;readers:Reader[];
};

const labels={current:"Na equipe deste mês",next:"Na próxima temporada mensal",inactive:"Sem elenco mensal ativo"};
const formatDate=(date:string)=>date.split("-").reverse().join("/");

export function GCReaderFollowup({groupId}:{groupId:string}){
 const [page,setPage]=useState(0);
 const [data,setData]=useState<Followup>();
 const [failure,setFailure]=useState(false);
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;
  setData(undefined);setFailure(false);
  void cup<Followup>("dashboard_group_readers",{group:groupId,page})
   .then(value=>{if(active)setData(value)})
   .catch(()=>{if(active)setFailure(true)});
  return()=>{active=false};
 },[groupId,page,retry]);
 if(failure)return <p role="alert">Não foi possível abrir o acompanhamento. <button type="button" onClick={()=>setRetry(value=>value+1)}>Tentar novamente</button></p>;
 if(!data)return <p role="status">Consultando leitores do GC…</p>;
 return <section aria-label="Leitura por participante">
  <h3>Leitura por participante</h3>
  <p>{data.members} integrantes · {data.shared} inscritos no ranking</p>
  <p>{data.competing} na equipe deste mês · {data.next_month} aguardando o próximo elenco</p>
  <p>O acompanhamento mostra quantos dias cada leitor concluiu nos últimos sete dias, a partir da entrada no grupo e da inscrição no ranking.</p>
  {data.readers.length?<ul className="cup-board">{data.readers.map(reader=>
   <li key={reader.name}><strong>{reader.name}</strong><br/>
    {reader.done} de {reader.possible} dias · Entrada em {formatDate(reader.joined)}<br/>
    <small>{labels[reader.month_status]}</small>
   </li>)}</ul>:<p>Os leitores aparecem aqui quando autorizam a participação no ranking.</p>}
  {data.shared>10&&<nav aria-label="Páginas dos participantes">
   <button type="button" disabled={data.page===0} onClick={()=>setPage(data.page-1)}>Anterior</button>
   <span>{data.page+1} de {Math.ceil(data.shared/10)}</span>
   <button type="button" disabled={(data.page+1)*10>=data.shared} onClick={()=>setPage(data.page+1)}>Próxima</button>
  </nav>}
 </section>;
}
