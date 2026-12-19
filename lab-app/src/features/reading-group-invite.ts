export function readingGroupInviteLinks(origin:string,token:string,groupName:string) {
 const invite=new URL("/?tab=ranking",origin);
 invite.hash=new URLSearchParams({convite:token}).toString();
 const url=invite.href;
 const message=`Vamos ler a Bíblia juntos? Participe do grupo ${groupName} no LABGAME!`;
 return {
  url,
  whatsapp:`https://wa.me/?text=${encodeURIComponent(message+"\n"+url)}`,
  telegram:`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message)}`,
 };
}
