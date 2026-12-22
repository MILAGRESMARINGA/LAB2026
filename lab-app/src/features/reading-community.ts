import {supabase} from "../lib/supabase";
import type {GroupHierarchy} from "./group-dashboard";

export type CommunityGroup={id:string;name:string;church:string|null;role:"Líder"|"Colíder"|"Gestão"|"Participante";can_invite:boolean;can_manage:boolean;is_member:boolean;
 official?:boolean;hierarchy?:GroupHierarchy;participants?:string[]};
export type GroupKind="family"|"independent"|"church";
export type WorkspaceGroup=CommunityGroup&{kind:GroupKind;member_count:number;formed:boolean;week:number|null};
export type GroupsHome={groups:WorkspaceGroup[];church:string|null};
export type GroupRosterPerson={id:string;name:string;role:"Líder"|"Colíder"|"Participante";read_today:boolean;days:number;mine:boolean;lives:number;xp:number};
export type GroupResult={id:string;name:string;church:string|null;kind:GroupKind;leader:string;status:"member"|"pending"|"declined"|null};
export type GroupRequest={reader:string;name:string};
export type GroupPoints={points:number;days:number};
export type ChurchStanding=GroupPoints&{name:string;place:number;mine:boolean};
export type ChurchStandings={church:string|null;total:number;entries:ChurchStanding[];mine?:ChurchStanding|null;my_group_id?:string|null};
export type GroupReader={reader:string;name:string;mine:boolean;leader:boolean;points:number|null;days:number|null;place:number|null;can_view:boolean};
export type GroupStandings={name:string;total:number;entries:GroupReader[];can_hide:boolean;hidden:boolean};
export type PerformancePeriod="week"|"month"|"all";
export type ReaderPerformance={name:string;group:string|null;mine:boolean;score:number;days:number;xp:number;
 studies:number;videos:number;duels:number;wins:number;losses:number;best:number;lives:number|null;
 bibles:number;galardoes:number;legacy_awards_missing?:boolean;achievements:number;awards:string[]};
export type LeadershipOverview={id:string;name:string;members:number;readers:number};
export type PendingGroupInvite={name?:string;church?:string|null;joined?:boolean;dismissed?:boolean;request_state?:"pending"|"declined"};

export async function readingCommunity<T>(action:string,data:Record<string,unknown>={}):Promise<T>{
 if(!supabase)throw Error("Conecte-se para abrir seus grupos.");
 const {data:result,error}=await supabase.rpc("lab_reading_community",{p_action:action,p_data:data});
 if(error)throw Error(error.code==="P0001"?error.message:"Não foi possível abrir os grupos. Tente novamente.");
 return result as T;
}
