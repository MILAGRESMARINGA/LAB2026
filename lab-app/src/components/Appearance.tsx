import {useState} from "react";
import {Moon,Sun} from "lucide-react";

type Theme="day"|"night";
const key="labgame.theme.v1";

export function useAppearance(){
 const [theme,setTheme]=useState<Theme>(()=>{
  try{return localStorage.getItem(key)==="day"?"day":"night"}
  catch{return "night"}
 });
 const day=theme==="day";
 const label=day?"Noite":"Dia";
 function toggle(){
  const next=day?"night":"day";
  setTheme(next);
  try{localStorage.setItem(key,next)}catch{/* A escolha continua válida nesta tela. */}
 }
 const control=<button className="theme-switch" type="button" onClick={toggle}
  aria-label={"Ativar modo "+label} title={"Ativar modo "+label}>
  {day?<Moon aria-hidden="true" size={19}/>:<Sun aria-hidden="true" size={19}/>}
  {label}
 </button>;
 return {theme,control};
}
