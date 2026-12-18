import {useState} from "react";
import {MapPin,Search} from "lucide-react";
import {churchMapsSearchUrl,findChurchesInCity,type VerifiedChurch} from "../features/church-directory";
import "./church-city-search.css";

type Props={city:string;state:string;onSelect:(church:VerifiedChurch)=>void;selectLabel:string;selectionDisabled?:boolean};

export function ChurchCitySearch(props:Props){
 // A changed city starts a fresh search and cannot display the previous city's results.
 return <CitySearch key={JSON.stringify([props.city,props.state])} {...props}/>;
}

function CitySearch({city,state,onSelect,selectLabel,selectionDisabled=false}:Props){
 const [results,setResults]=useState<VerifiedChurch[]|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const mapsUrl=churchMapsSearchUrl(city,state);

 async function search(){
  if(!mapsUrl||loading)return;
  setLoading(true);setResults(null);setError("");
  try{setResults(await findChurchesInCity(city,state))}
  catch(e){setError(e instanceof Error?e.message:"Não foi possível buscar igrejas.")}
  finally{setLoading(false)}
 }

 return <div className="church-city-search">
  <div className="church-city-actions">
   <button type="button" className="secondary-cta" disabled={!mapsUrl||loading} onClick={()=>void search()}>
    <Search size={16} aria-hidden="true"/> {loading?"Buscando igrejas…":"Buscar igrejas da cidade"}
   </button>
   {mapsUrl&&<a href={mapsUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden="true"/> Ver no Google Maps</a>}
  </div>
  {error&&<p role="alert">{error}</p>}
  {results?.length===0&&<p role="status">Nenhuma igreja cadastrada no LABGAME para {city.trim()} – {state.trim().toUpperCase()}.</p>}
  {results&&results.length>0&&<ul className="church-city-results" aria-label="Igrejas cadastradas na cidade">
   {results.map(church=><li key={church.id}>
    <div><strong>{church.name}</strong><small>{[church.city,church.state,church.neighborhood].filter(Boolean).join(" · ")}</small></div>
    <button type="button" className="secondary-cta" disabled={selectionDisabled} onClick={()=>onSelect(church)}>{selectLabel}</button>
   </li>)}
  </ul>}
 </div>;
}
