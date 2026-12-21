import {CHAPTERS, type Chapter} from "./canon";
export type ParallelDay={day:number;old:Chapter[];psalms:Chapter[];newTestament:Chapter[]};
const size=(d:ParallelDay)=>d.old.length+d.psalms.length+d.newTestament.length;
const leap=(year:number)=>year%4===0&&(year%100!==0||year%400===0);
const row=(day:number,old:Chapter[],psalms:Chapter[],newTestament:Chapter[]):ParallelDay=>({day,old,psalms,newTestament});

// Distributes the three streams in order; the total, not each stream in
// isolation, sets the daily load. Advance slices by integer prefix counts.
function spread(start:number,days:number,old:Chapter[],psalms:Chapter[],nt:Chapter[]):ParallelDay[]{
 const total=old.length+psalms.length+nt.length;
 const nonPsalm=old.length+nt.length;
 const prefix=(i:number)=>{
  const p=Math.floor(i*psalms.length/days);
  const rest=Math.floor(i*total/days)-p;
  const o=Math.floor(rest*old.length/nonPsalm);
  return {p,o,n:rest-o};
 };
 return Array.from({length:days},(_,i)=>{
  const a=prefix(i), b=prefix(i+1);
  return row(start+i,old.slice(a.o,b.o),psalms.slice(a.p,b.p),nt.slice(a.n,b.n));
 });
}

export function createParallelPlan(year:number):ParallelDay[]{
 if(!Number.isInteger(year)||year<1||year>9999)throw Error("Ano inválido");
 const days=leap(year)?366:365;
 const psalmDay=leap(year)?120:119; // 29 de abril.
 const psalms=CHAPTERS.filter(c=>c.book==="Salmos");
 const old=CHAPTERS.filter(c=>c.testament==="AT"&&c.book!=="Salmos");
 const allNt=CHAPTERS.filter(c=>c.testament==="NT");
 const nt=[...allNt.filter(c=>c.book==="João"),...allNt.filter(c=>c.book!=="João")];
 const oldBody=old.slice(1,-1), ntBody=nt.slice(1,-2);
 const beforePsalm=psalms.slice(1,118), afterPsalm=psalms.slice(119);
 const beforeDays=psalmDay-2, afterDays=days-psalmDay-1;
 const bodyTotal=oldBody.length+ntBody.length+beforePsalm.length+afterPsalm.length;
 const earlyNonPsalm=Math.round(bodyTotal*beforeDays/(beforeDays+afterDays))-beforePsalm.length;
 const earlyOld=Math.round(earlyNonPsalm*oldBody.length/(oldBody.length+ntBody.length));
 const earlyNt=earlyNonPsalm-earlyOld;
 return [
  row(1,old.slice(0,1),psalms.slice(0,1),nt.slice(0,1)),
  ...spread(2,beforeDays,oldBody.slice(0,earlyOld),beforePsalm,ntBody.slice(0,earlyNt)),
  row(psalmDay,[],psalms.slice(118,119),[]),
  ...spread(psalmDay+1,afterDays,oldBody.slice(earlyOld),afterPsalm,ntBody.slice(earlyNt)),
  row(days,old.slice(-1),[],nt.slice(-2)),
 ];
}

export function verifyParallelPlan(plan:ParallelDay[]):boolean{
 if(![365,366].includes(plan.length)||plan.some((d,i)=>d.day!==i+1||size(d)<1||size(d)>4))return false;
 const chapters=(d:ParallelDay)=>[...d.old,...d.psalms,...d.newTestament];
 const references=(d:ParallelDay)=>chapters(d).map(c=>c.book+" "+c.chapter).join("|");
 const psalmIndex=plan.length===366?119:118;
 if(references(plan[0])!=="Gênesis 1|Salmos 1|João 1"||references(plan[psalmIndex])!=="Salmos 119"
  ||references(plan[plan.length-1])!=="Malaquias 4|Apocalipse 21|Apocalipse 22")return false;
 const ids=plan.flatMap(d=>chapters(d).map(c=>c.id));
 const unique=new Set(ids);
 return ids.length===CHAPTERS.length&&unique.size===CHAPTERS.length&&CHAPTERS.every(c=>unique.has(c.id));
}
