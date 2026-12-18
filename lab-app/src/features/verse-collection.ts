type SavedVerse={chapterId:string;edition:string;number:number};
const key=(userId:string)=>"lab.reader.verse-collection."+userId;

export function loadVerseCollection(userId:string|undefined):SavedVerse[]{
 if(!userId)return [];
 try{
  const parsed:unknown=JSON.parse(localStorage.getItem(key(userId))??"[]");
  if(!Array.isArray(parsed))return [];
  return parsed.filter(item=>item&&typeof item.chapterId==="string"&&typeof item.edition==="string"&&Number.isSafeInteger(item.number));
 }catch{return []}
}

export function toggleSavedVerses(userId:string|undefined,chapterId:string,edition:string,numbers:readonly number[]){
 if(!userId||!numbers.length)throw Error("Seleção indisponível.");
 const collection=loadVerseCollection(userId);
 const saved=new Set(collection.filter(item=>item.chapterId===chapterId&&item.edition===edition).map(item=>item.number));
 const removed=numbers.every(number=>saved.has(number));
 const updated=removed?collection.filter(item=>!(item.chapterId===chapterId&&item.edition===edition&&numbers.includes(item.number))):
  [...collection,...numbers.filter(number=>!saved.has(number)).map(number=>({chapterId,edition,number}))];
 localStorage.setItem(key(userId),JSON.stringify(updated));
 return removed;
}
