export function readingGroupInviteLinks(origin:string,token:string,groupName:string) {
 const invite=new URL("/?tab=groups",origin);
 invite.hash=new URLSearchParams({convite:token}).toString();
 const url=invite.href;
 const message=`Olá! Você foi convidado(a) para participar do grupo *${groupName}* no LABGAME (Leitura Anual da Bíblia). Entre pelo link: ${url}`;
 const telegramMessage=`Vamos ler a Bíblia juntos? Participe do grupo ${groupName} no LABGAME!`;
 return {
  url,
  whatsapp:`https://wa.me/?text=${encodeURIComponent(message)}`,
  telegram:`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(telegramMessage)}`,
 };
}
