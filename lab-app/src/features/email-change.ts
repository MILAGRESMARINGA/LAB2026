import {supabase} from "../lib/supabase";

export type ReviewRequest={
 id:string;status:"pendente_troca_email"|"autorizada"|"concluida";submitted_name:string;registered_name:string|null;
 new_email:string;cpf_last_two:string;mobile_last_four:string;requested_at:string;waiting_mail:boolean;
};
type Reply={id?:string;expiresIn?:number;status?:string;changed?:boolean;notificationPending?:boolean;requests?:ReviewRequest[]};

export class EmailChangeError extends Error{
 constructor(message:string,readonly reason?:string){super(message)}
}
async function call(action:string,fields:Record<string,string|boolean>={}):Promise<Reply>{
 if(!supabase)throw new EmailChangeError("Serviço indisponível.");
 const {data,error}=await supabase.functions.invoke<Reply>("labgame-email-change",{body:{action,...fields}});
 if(error){
  const response=error.context instanceof Response?error.context:null;
  const reply=await response?.clone().json().catch(()=>null) as {reason?:string;message?:string}|null|undefined;
  throw new EmailChangeError(reply?.message||"Não foi possível concluir a solicitação. Tente novamente.",reply?.reason);
 }
 if(!data)throw new EmailChangeError("Resposta de acesso inválida.");
 return data;
}

export async function startEmailChange(email:string,password:string){
 const {id,expiresIn}=await call("start",{email,password});
 if(!id||expiresIn!==60)throw new EmailChangeError("Não foi possível enviar o código.");
 return {id,expiresIn};
}
export async function confirmEmailChange(id:string,code:string){
 const result=await call("confirm",{id,code});
 if(!result.changed)throw new EmailChangeError("Não foi possível confirmar a alteração.");
 return result;
}
export async function submitLostEmail(fields:{cpf:string;phone:string;name:string;email:string}){
 const result=await call("lost",fields);
 if(result.status!=="pendente_troca_email")throw new EmailChangeError("Não foi possível registrar o pedido.");
}
export async function listEmailReviews(){
 return (await call("review_list")).requests??[];
}
export async function approveEmailReview(id:string){
 const result=await call("approve",{id,reviewed:true});
 if(!result.changed)throw new EmailChangeError("Não foi possível concluir a aprovação.");
 return result;
}
export const retryEmailNotice=(id:string)=>call("notify",{id});
