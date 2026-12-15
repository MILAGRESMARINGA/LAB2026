import type {SupabaseClient,User} from "@supabase/supabase-js";

export type VerifiedUser={id:string;email:string;phone?:string;agentAdmin:boolean};
type AuthClient=Pick<SupabaseClient["auth"],"onAuthStateChange"|"getUser">;
type AuthObserver={
 pending:(candidateId:string)=>void;
 verified:(user:VerifiedUser|null)=>void;
 recovery:(active:boolean)=>void;
};

/** Auth events are notifications, not proof of identity. Verify the exact JWT
 * with Auth before rendering any account-specific UI. Defer calls outside
 * the SDK callback, which runs while its internal auth lock may be held.
 */
export function watchVerifiedAuth(auth:AuthClient,observer:AuthObserver):()=>void{
 let stopped=false;
 let revision=0;
 let timer:ReturnType<typeof setTimeout>|undefined;
 let verifiedToken:string|undefined;
 const {data:{subscription}}=auth.onAuthStateChange((event,session)=>{
  if(stopped)return;
  if(event==="PASSWORD_RECOVERY")observer.recovery(true);
  if(!session||event==="SIGNED_OUT"){
   ++revision;
   clearTimeout(timer);
   verifiedToken=undefined;
   observer.recovery(false);
   observer.verified(null);
   return;
  }
  const {access_token:token,user:{id}}=session;
  if(token===verifiedToken&&event!=="USER_UPDATED"&&event!=="PASSWORD_RECOVERY")return;
  const current=++revision;
  clearTimeout(timer);
  observer.pending(id);
  timer=setTimeout(()=>{
   void (async()=>{
    let user:User|null=null;
    try{
     const result=await auth.getUser(token);
     if(!result.error&&result.data.user?.id===id)user=result.data.user;
    }catch{/* Fail closed if Auth cannot verify the session. */}
    if(stopped||current!==revision)return;
    verifiedToken=user?token:undefined;
    if(!user)observer.recovery(false);
    observer.verified(user?{id:user.id,email:user.email??"",...(user.phone_confirmed_at&&user.phone?{phone:user.phone}:{}),agentAdmin:user.app_metadata?.labgame_orchestrator_admin===true}:null);
   })();
  },0);
 });
 return()=>{stopped=true;++revision;clearTimeout(timer);subscription.unsubscribe()};
}
