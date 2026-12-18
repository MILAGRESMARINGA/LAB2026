import {useEffect,useRef,useState} from "react";
import {Heart} from "lucide-react";
import type {ReadingLifeOffer} from "../domain/journey-rescue";
import "./journey-rescue.css";

export function JourneyRescue({offer,busy,onDecide}:{offer:ReadingLifeOffer;busy?:boolean;onDecide:(offer:ReadingLifeOffer,useLife:boolean)=>void|Promise<void>}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(true);
 const [abandon,setAbandon]=useState(false);
 const [working,setWorking]=useState(false);
 const [error,setError]=useState("");
 const disabled=busy||working;
 useEffect(()=>{
  const element=dialog.current;
  if(!open||!element)return;
  const previous=document.activeElement;
  element.showModal();
  return ()=>{if(element.open)element.close();if(previous instanceof HTMLElement)previous.focus()};
 },[open]);
 async function decide(useLife:boolean){
  if(disabled)return;
  setWorking(true);setError("");
  try{await onDecide(offer,useLife)}
  catch(reason){setError(reason instanceof Error?reason.message:"Não foi possível atualizar a Jornada. Tente novamente.")}
  finally{setWorking(false)}
 }
 return <>
  <button type="button" className="secondary-cta" aria-haspopup="dialog" onClick={()=>{setAbandon(false);setOpen(true)}}>
   <Heart size={18} aria-hidden="true"/> Resgatar etapa {offer.stage}
  </button>
  {open&&<dialog ref={dialog} className="journey-rescue-dialog" aria-labelledby="journey-rescue-title"
     onCancel={event=>{event.preventDefault();if(!disabled)setOpen(false)}}>
   <Heart size={30} aria-hidden="true"/>
   <h2 id="journey-rescue-title">{abandon?"Encerrar esta tentativa?":"Tempo expirado"}</h2>
   {abandon?<>
    <p>Se você encerrar, a próxima tentativa começa em Gênesis com zero pontos. Seu recorde e suas conquistas ficam no histórico.</p>
    <button type="button" className="secondary-cta" disabled={disabled} onClick={()=>setAbandon(false)}>Manter minha tentativa</button>
    <button type="button" className="secondary-cta" disabled={disabled} onClick={()=>void decide(false)}>Confirmar encerramento</button>
   </>:<>
    <p>Você pode usar uma vida para ter mais 24 horas e continuar na etapa {offer.stage}, com os capítulos já confirmados.</p>
    <p><strong>{offer.remaining_lives} {offer.remaining_lives===1?"vida disponível":"vidas disponíveis"}</strong></p>
    <button type="button" className="primary-cta" disabled={disabled} onClick={()=>void decide(true)}>Jesus, me salva</button>
    <button type="button" className="secondary-cta" disabled={disabled} onClick={()=>setOpen(false)}>Decidir depois</button>
    <button type="button" className="secondary-cta" disabled={disabled} onClick={()=>setAbandon(true)}>Encerrar tentativa</button>
   </>}
   {error&&<p role="alert">{error}</p>}
  </dialog>}
 </>;
}
