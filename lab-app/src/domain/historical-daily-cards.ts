import cardEntries from "./historical-daily-cards-2027.json";

export type HistoricalCardRelation="historical"|"thematic"|"literary"|"single";
export type HistoricalDailyCard={
 readonly day:number;
 readonly section:string;
 readonly chapterIds:readonly string[];
 readonly relation:HistoricalCardRelation;
 readonly context:string;
 readonly connection:string;
};

// Plan-versioned editorial data. A historical link is a connection inside
// the OT sequence; other columns can still be independent or thematic.
const isRelation=(value:string):value is HistoricalCardRelation=>
 value==="historical"||value==="thematic"||value==="literary"||value==="single";

export const historicalDailyCards:readonly HistoricalDailyCard[]=Object.freeze(cardEntries.map(entry=>{
 if(!isRelation(entry.relation))throw new Error("Vínculo editorial inválido no dia "+entry.day);
 return Object.freeze({...entry,relation:entry.relation,chapterIds:Object.freeze(entry.chapterIds)});
}));

export function historicalCardForDay(day:number):HistoricalDailyCard|undefined{
 if(!Number.isInteger(day)||day<1||day>historicalDailyCards.length)return undefined;
 const card=historicalDailyCards[day-1];
 return card.day===day?card:undefined;
}
