import {useRef,useState} from "react";
import {confirmV2Study} from "../features/journey-v2";

export function HistoricalStudyReward({runId,studyKey,onRecorded}:{
 runId:string;studyKey:string;onRecorded:()=>void;
}){
 const [consent,setConsent]=useState(false);
 const [state,setState]=useState<"idle"|"busy"|"new"|"already"|"error">("idle");
 const sending=useRef(false);
 async function record(){
  if(!consent||sending.current||state==="new"||state==="already")return;
  sending.current=true;setState("busy");
  try{
   const result=await confirmV2Study(runId,studyKey,true);
   setState(result.awarded?"new":"already");
  }catch{
   setState("error");
   return;
  }finally{
   sending.current=false;
  }
  onRecorded();
 }
 if(state==="new"||state==="already")return <p role="status">{state==="new"?"Estudo confirmado · +15 XP":"XP deste estudo já registrado."}</p>;
 return <div className="v2-study-check" aria-label="Confirmação do estudo da etapa">
  <label className="v2-consent"><input type="checkbox" checked={consent} disabled={state==="busy"} onChange={e=>setConsent(e.target.checked)}/> Examinei as referências e concluí a reflexão deste estudo.</label>
  <button type="button" className="secondary-cta" disabled={!consent||state==="busy"} onClick={()=>void record()}>{state==="busy"?"Confirmando…":"Confirmar estudo · +15 XP"}</button>
  {state==="error"&&<p role="alert">Não foi possível confirmar este estudo. Confira se você concluiu todas as leituras exigidas e tente novamente.</p>}
 </div>;
}
