export function readingGroupInviteLinks(origin:string,token:string,groupName:string,context?:string,target?:{groupId:string;cohortId:string}) {
 const invite=new URL("/?tab=groups",origin);
 invite.hash=new URLSearchParams({convite:token,...(target?{grupo:target.groupId,turma:target.cohortId}:{})}).toString();
 const url=invite.href;
 const message=context
  ?`Olá! Você foi convidado(a) para o grupo *${groupName}* e para a turma de leitura *${context}* no LABGAME. Entre pelo link e, após a aprovação no grupo, solicite sua inscrição na turma: ${url}`
  :`Olá! Você foi convidado(a) para participar do grupo *${groupName}* no LABGAME (Leitura Anual da Bíblia). Entre pelo link: ${url}`;
 const telegramMessage=`Vamos ler a Bíblia juntos? Participe do grupo ${groupName} no LABGAME!`;
 return {
  url,
  whatsapp:`https://wa.me/?text=${encodeURIComponent(message)}`,
  telegram:`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(telegramMessage)}`,
 };
}
