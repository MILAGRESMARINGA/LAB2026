import {ArrowRight, BookOpen} from "lucide-react";
import type {GameDay} from "../domain/game-plan";
import {FIRST_WEEK_GUIDES, FIRST_WEEK_STUDIES} from "../domain/first-week-studies";
import {StudyReadingScreen} from "./StudyReadingScreen";
import "./editorial-studies.css";

export function FirstWeekStudies({plan, selectedDay, onSelect}: {
 plan: readonly GameDay[];
 selectedDay: number | null;
 onSelect: (day: number | null) => void;
}) {
 const active = selectedDay === null ? undefined : FIRST_WEEK_STUDIES[selectedDay - 1];
 const chapters = selectedDay === null ? [] : plan[selectedDay - 1]?.chapters ?? [];
 return <section className="study-generator study-library" aria-labelledby="first-week-studies">
  <div className="study-generator-heading"><h2 id="first-week-studies">Estudos da primeira semana</h2></div>
  <ol className="study-library-choices first-week-study-list">
   {FIRST_WEEK_STUDIES.map((study, index) => <li key={study.title}>
    <button type="button" className="study-library-card study-library-guide" onClick={() => onSelect(index + 1)}>
     <span className="lab-icon-face" aria-hidden="true"><BookOpen/></span>
     <span className="study-library-copy"><small>Dia {index + 1}</small><strong>{study.title}</strong></span>
     <ArrowRight className="study-guide-arrow" aria-hidden="true"/>
    </button>
   </li>)}
  </ol>
  {active && <StudyReadingScreen title={active.title} open onClose={() => onSelect(null)}>
   <article className="study-detail editorial-study">
    <span className="eyebrow">DIA {selectedDay} · PRIMEIRA SEMANA</span>
    <p>{active.focus}</p>
    <section>
     <h3>Observe as leituras</h3>
     <dl>{chapters.map(chapter => {
      const guide = FIRST_WEEK_GUIDES[chapter.id];
      return guide && <div key={chapter.id}><dt>{guide.reference}</dt><dd>{guide.observation}</dd></div>;
     })}</dl>
    </section>
    <section><h3>Entenda o tema</h3><p>{active.interpretation}</p></section>
    <section><h3>Pratique hoje</h3><p>{active.practice}</p></section>
    <section><h3>Reflita</h3><ol>{active.questions.map(question => <li key={question}>{question}</li>)}</ol></section>
    <section><h3>Ore</h3><p>{active.prayer}</p></section>
   </article>
  </StudyReadingScreen>}
 </section>;
}
