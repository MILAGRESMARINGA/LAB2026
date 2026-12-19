export function createContactMailer(apiKey:string|undefined,from:string|undefined){
 if(!apiKey||!from)return null;
 return async function sendContactCode(email:string,code:string,purpose:"signup"|"recovery"):Promise<void>{
  const recovery=purpose==="recovery";
  const response=await fetch("https://api.resend.com/emails",{
   method:"POST",
   headers:{authorization:`Bearer ${apiKey}`,"content-type":"application/json"},
   body:JSON.stringify({
    from,to:[email],subject:recovery?"Redefina sua senha do LABGAME":"Confirme seu e-mail no LABGAME",
    text:`Seu código de ${recovery?"recuperação":"verificação"} no LABGAME é ${code}. Ele expira em 60 segundos.\n\nSe você não solicitou este código, ignore a mensagem.`,
   }),
   signal:AbortSignal.timeout(10000),
  });
  await response.body?.cancel();
  if(!response.ok)throw Error("Falha ao enviar o código de confirmação.");
 };
}
