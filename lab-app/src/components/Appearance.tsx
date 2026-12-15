import {useLayoutEffect,useState} from "react";
import {Moon,Sun} from "lucide-react";

type Theme="day"|"night";
const key="labgame.theme.v1";

function savedTheme():Theme{
  try{return localStorage.getItem(key)==="day"?"day":"night"}
  catch{return "night"}
}
function paint(theme:Theme){
 document.documentElement.dataset.theme=theme;
 document.querySelector('meta[name="theme-color"]')?.setAttribute("content",theme==="day"?"#eff5f3":"#12232b");
}
export function initializeAppearance(){paint(savedTheme())}

export function useAppearance(){
 const [theme,setTheme]=useState<Theme>(savedTheme);
 useLayoutEffect(()=>paint(theme),[theme]);
 useLayoutEffect(()=>{
  const update=(e:StorageEvent)=>{if(e.key===key||e.key===null)setTheme(savedTheme())};
  window.addEventListener("storage",update);
  return()=>window.removeEventListener("storage",update);
 },[]);
 const day=theme==="day";
 const current=day?"Dia":"Noite";
 const nextLabel=day?"Noite":"Dia";
 function toggle(){
  const next=day?"night":"day";
  setTheme(next);
  try{localStorage.setItem(key,next)}catch{/* A escolha continua válida nesta tela. */}
 }
 const control=<button className="theme-switch" type="button" onClick={toggle}
  aria-label={"Modo "+current+" ativo. Ativar modo "+nextLabel} title={`Modo ${current} ativo. Toque para mudar.`}>
  {day?<Sun aria-hidden="true" size={19}/>:<Moon aria-hidden="true" size={19}/>}
  {current}
 </button>;
 return {theme,control};
}
