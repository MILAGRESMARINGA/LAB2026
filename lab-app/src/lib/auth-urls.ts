/** Keep the verified recovery session on the origin where the code was entered. */
export const recoveryAfterOtpPath=()=>"/auth/reset-password";
export type AuthRoute="callback"|"reset"|"none";
export function authRouteFromPath(pathname:string):AuthRoute{
 if(pathname==="/auth/callback"||pathname==="/auth/callback/")return "callback";
 if(pathname===recoveryAfterOtpPath()||pathname===recoveryAfterOtpPath()+"/")return "reset";
 return "none";
}
/** Supabase may return a description through either query or fragment. */
export function authRedirectError(search:string,hash:string):string|null{
 const query=new URLSearchParams(search.startsWith("?")?search.slice(1):search);
 const fragment=new URLSearchParams(hash.startsWith("#")?hash.slice(1):hash);
 const code=query.get("error_code")||fragment.get("error_code");
 const raw=query.get("error_description")||fragment.get("error_description")||
  query.get("error")||fragment.get("error");
 if(!raw&&!code)return null;
 const detail=[code,raw].filter(Boolean).join(" ").toLowerCase();
 if(/expired|otp_expired|invalid|token.*invalid|access.denied/i.test(detail))
  return "O link expirou, já foi utilizado ou é inválido. Solicite um novo e-mail de confirmação ou recuperação.";
 if(/rate.limit|too.many/i.test(detail))
  return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e solicite outro link.";
 return "Não foi possível validar o link enviado por e-mail. Solicite um novo link.";
}

const destinationKey="labgame.auth.destination";
export function rememberAccessDestination(tab:string){
 try{sessionStorage.setItem(destinationKey,tab)}catch{/* Access still opens the default screen. */}
}
export function accessAfterVerification(){
 let tab="";
 try{
  tab=sessionStorage.getItem(destinationKey)||"";
 }catch{/* The link may have opened in another browser. */}
 const query=new URLSearchParams({auth:"confirmed"});
 if(/^(journey|ranking|studies|bible|groups|profile|help|support|admin)$/.test(tab))query.set("tab",tab);
 return "/?"+query;
}
