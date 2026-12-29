// An invitation target is navigation metadata, never authorization to join a group or cohort.
export type CohortTarget={groupId:string;cohortId:string};
const uuid=(value:unknown):value is string=>typeof value==="string"&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
const inviteKey=(token:string)=>"labgame.cohort-invite."+token;
const accountKey=(id:string)=>"labgame.cohort-target."+id;
export function parseCohortTarget(raw:unknown):CohortTarget|undefined{
 if(!raw||typeof raw!=="object")return;
 const {groupId,cohortId}=raw as Partial<CohortTarget>;
 if(uuid(groupId)&&uuid(cohortId))return {groupId,cohortId};
}
export function rememberInviteTarget(token:string,hash:URLSearchParams){
 if(!uuid(token))return;
 const target=parseCohortTarget({groupId:hash.get("grupo"),cohortId:hash.get("turma")});
 try{if(target)localStorage.setItem(inviteKey(token),JSON.stringify(target));else localStorage.removeItem(inviteKey(token))}catch{/* Optional navigation metadata only. */}
}
export function inviteTarget(token:string){
 if(!uuid(token))return;
 const hash=new URLSearchParams(window.location.hash.slice(1));
 if(hash.get("convite")===token)return parseCohortTarget({groupId:hash.get("grupo"),cohortId:hash.get("turma")});
 try{return parseCohortTarget(JSON.parse(localStorage.getItem(inviteKey(token))??"null"))}catch{return undefined}
}
export function forgetInviteTarget(token:string){
 if(uuid(token))try{localStorage.removeItem(inviteKey(token))}catch{/* No mutation of server data. */}
}
export function savedCohortTarget(userId:string){
 try{return parseCohortTarget(JSON.parse(localStorage.getItem(accountKey(userId))??"null"))}catch{return undefined}
}
export function saveCohortTarget(userId:string,target?:CohortTarget){
 try{if(target)localStorage.setItem(accountKey(userId),JSON.stringify(target));else localStorage.removeItem(accountKey(userId))}catch{/* Current-session state remains available. */}
}
