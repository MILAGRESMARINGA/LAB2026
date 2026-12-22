import {CheckCircle2,GraduationCap,HeartHandshake,Layers,LockKeyhole,Sparkles} from "lucide-react";
import {studyLayerViews,type StudyLayerNumber} from "../domain/study-layers";

type Props={completedDays:number;selectedLayer?:StudyLayerNumber;onOpenDiscipleship:()=>void};
const icons={1:HeartHandshake,2:GraduationCap,3:Layers} as const;

export function StudyLayerRoadmap({completedDays,selectedLayer,onOpenDiscipleship}:Props){
 const views=studyLayerViews(completedDays);
 return <section className="study-roadmap" aria-label="Progressão das três camadas de estudo">
  <div className="study-roadmap-heading">
   <div><span className="eyebrow">CAMINHO DE FORMAÇÃO</span><h2>Aprenda no seu ritmo</h2></div>
   <Sparkles size={22} aria-hidden="true"/>
  </div>
  <p className="study-roadmap-intro">Acompanhe sua constância na leitura. Os encontros publicados de Discipulado já podem ser abertos abaixo. As outras camadas mostram os próximos marcos do percurso.</p>
  <div className="study-layer-list">
   {views.map(view=>{
    const Icon=icons[view.layer];
    const active=selectedLayer===view.layer;
    return <article key={view.layer} className={"study-layer-card "+(view.unlocked?"unlocked":"locked")+(active?" selected":"")} aria-label={`Camada ${view.layer}: ${view.title}`}>
     <div className="study-layer-icon" aria-hidden="true">{view.unlocked?<Icon size={24}/>:<LockKeyhole size={22}/>}</div>
     <div className="study-layer-copy">
      <span className="study-layer-kicker">CAMADA {view.layer} · {view.layer===1?"ESTUDOS DISPONÍVEIS":view.unlocked?"MARCO ATINGIDO":"PRÓXIMO MARCO"}</span>
      <h3>{view.title}</h3>
      <strong>{view.audience}</strong>
      <p>{view.description}</p>
      {view.layer===1?<button className="secondary-cta" type="button" onClick={onOpenDiscipleship}>Ver os 6 encontros de Discipulado</button>:!view.unlocked?<><span className="study-layer-unlock">Faltam {view.remainingDays} {view.remainingDays===1?"dia":"dias"} de leitura para este marco</span><div className="study-layer-progress" role="progressbar" aria-label={`Progresso até a camada ${view.layer}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={view.progressPercent}><span style={{width:view.progressPercent+"%"}}/></div></>:<span className="study-layer-ready"><CheckCircle2 size={15}/> Marco de leitura atingido</span>}
     </div>
    </article>;
   })}
  </div>
  <small className="study-roadmap-note">O estudo fortalece a prática da Palavra. Nenhuma camada, medalha ou ponto substitui comunhão, discipulado e acompanhamento pastoral.</small>
 </section>;
}
