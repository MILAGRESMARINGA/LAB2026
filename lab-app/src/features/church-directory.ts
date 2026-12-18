import {cup} from "./cup";

export type VerifiedChurch={id:string;name:string;city:string;neighborhood:string;pastor:string;state?:string};

const cityKey=(value:string)=>value.normalize("NFD").replace(/\p{M}/gu,"").trim().replace(/\s+/g," ").toLowerCase();

export function churchSearchLocation(cityInput:string,stateInput:string){
 const city=cityInput.trim().replace(/\s+/g," ");
 const state=stateInput.trim().toUpperCase();
 if(city.length<2||city.length>97||!/^\p{L}[\p{L}\p{M} .'-]*$/u.test(city)||!(/^[A-Z]{2}$/).test(state))return null;
 return {city,state};
}

export async function findChurchesInCity(city:string,state:string):Promise<VerifiedChurch[]>{
 const location=churchSearchLocation(city,state);
 if(!location)throw Error("Informe a cidade e a UF para buscar igrejas.");
 const matches=await cup<VerifiedChurch[]>("church_find",{name:`${location.city} ${location.state}`});
 return matches.filter(church=>cityKey(church.city)===cityKey(location.city)&&church.state?.trim().toUpperCase()===location.state);
}

export function churchMapsSearchUrl(city:string,state:string){
 const location=churchSearchLocation(city,state);
 if(!location)return null;
 const url=new URL("https://www.google.com/maps/search/");
 url.searchParams.set("api","1");
 url.searchParams.set("query",`Igrejas em ${location.city}, ${location.state}, Brasil`);
 return url.toString();
}
