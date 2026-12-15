import {lazy,Suspense} from "react";
import {Trophy} from "lucide-react";
import "./cup.css";
import "./demo-reference.css";

const RankingSimulation=lazy(()=>import("./RankingDemo").then(({RankingDemo})=>({default:RankingDemo})));

export function PublicRanking(){
 return <div className="cup cup-ranking">
  <h1><Trophy aria-hidden="true"/> Simulação do ranking</h1>
  <Suspense fallback={<p role="status">Carregando simulação…</p>}><RankingSimulation area="individual"/></Suspense>
  <a className="secondary-cta" href="/?tab=ranking">Voltar ao ranking oficial</a>
 </div>;
}
