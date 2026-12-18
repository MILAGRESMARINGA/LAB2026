import type {BibleProjectResource} from "../domain/bibleproject";
import type {GameDay} from "../domain/game-plan";
import type {LabGameState} from "../features/lab-game";
import type {ReadingLifeOffer} from "../domain/journey-rescue";
import {JourneyRescue} from "./JourneyRescue";
import {JourneyHome} from "./JourneyHome";
import {parseJourneyTime,useJourneyNow,useRefreshAtJourneyTime,type JourneyTiming} from "./JourneyTimer";
type Props={plan:ReadonlyArray<GameDay>;game:LabGameState|null;totalXP:number;preview?:boolean;onVideo?:(resource:BibleProjectResource,book:string)=>void;onStart:()=>void;onStudyUnlocked?:(day:number)=>void;onUpgrade?:()=>void;onRestart?:()=>void;onExploreBible?:()=>void;onStageBoundary?:()=>Promise<void>;onLifeDecision?:(offer:ReadingLifeOffer,useLife:boolean)=>Promise<void>;busy?:boolean};
export function ChallengeJourney({plan,game,preview=false,onStart,onUpgrade,onRestart,onVideo,onStageBoundary,onStudyUnlocked,onLifeDecision,busy}:Props){
 const current=Math.max(1,Math.min(plan.length,game?.day??1)),day=plan[current-1];
 const failed=game?.status==="failed";
 const offer=game?.rescue;
 const done=Boolean(game&&(game.finished||game.completed_days>=current||day?.chapters.every(ch=>game.checked.includes(ch.id))));
 const now=useJourneyNow(game?.server_at);
 const deadline=game?.finished||failed||offer?null:parseJourneyTime(game?.day_ends_at);
 const remaining=now!==null&&deadline!==null?deadline-now:null;
 const expired=remaining!==null&&remaining<=0;
 useRefreshAtJourneyTime(deadline,now,onStageBoundary);
 const timing:JourneyTiming|null=remaining!==null&&remaining>0
  ?{kind:done?"wait":"reading",remainingMs:remaining}:null;
 if(!day)return <section className="journey-clean"><p role="status">O plano de leitura ainda não está disponível.</p></section>;
 const notice=failed?"Tentativa encerrada.":offer?"Tempo expirado. Use uma vida para continuar a etapa.":game?.finished?"Parabéns! Você concluiu a Bíblia.":expired
  ?"Atualize a jornada para carregar a etapa disponível."
  :timing?.kind==="wait"?"Etapa concluída.":"Concluído. Próxima etapa amanhã.";
 return <section className="journey-clean journey-viewport" aria-label="Jornada de leitura">
  <JourneyHome preview={preview} timedRules={Boolean(game?.status)} onStudyUnlocked={onStudyUnlocked} onVideo={onVideo} stage={current} completedStages={game?.completed_days??0} chapters={[]} plan={plan} onRead={onStart} readingAvailable={!done&&!expired&&!failed&&!offer} completedMessage={notice} timing={timing}/>

  {offer&&onLifeDecision&&<JourneyRescue key={offer.expired_at} offer={offer} onDecide={onLifeDecision} busy={busy}/>}
  {failed&&onRestart&&<div className="v2-start">
   <h2>Sua tentativa foi encerrada</h2>
   <p>Você pode recomeçar em Gênesis, com zero pontos. Seu recorde e suas conquistas ficam no histórico.</p>
   <button type="button" className="primary-cta" disabled={busy} onClick={onRestart}>Recomeçar em Gênesis 1</button>
  </div>}
  {expired&&onStageBoundary&&<button type="button" className="secondary-cta" onClick={()=>void onStageBoundary()}>Atualizar jornada</button>}
  {game?.finished&&onRestart&&<button className="secondary-cta" onClick={onRestart}>INICIAR NOVO CICLO</button>}
 </section>;
}
